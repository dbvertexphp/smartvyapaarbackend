jest.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
}));

import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Prisma, User } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PrismaService } from '../../../prisma/prisma.service';
import { UserAuthService } from './user-auth.service';
import { UserSignUpDto } from './dto/user-sign-up.dto';
import { UpdateUserInfoDto } from './dto/update-user-info.dto';
import { UserLoginDto } from './dto/user-login.dto';
import { VerifyPhoneDto } from './dto/verify-phone.dto';
import { UserAccessTokenService } from './token/user-access-token.service';

describe('UserAuthService signup', () => {
  let service: UserAuthService;
  const makeUser = (overrides: Partial<User> = {}): User => ({
    id: 'user-id',
    phone: '+919876543210',
    firstName: null,
    lastName: null,
    name: null,
    email: null,
    passwordHash: null,
    refCode: null,
    cmFirebaseToken: null,
    guestId: null,
    isPhoneVerified: false,
    isPersonalInfo: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  });
  const prismaMock = {
    guest: {
      upsert: jest.fn(),
    },
    user: {
      findUnique: jest.fn<Promise<User | null>, [Prisma.UserFindUniqueArgs]>(),
      create: jest.fn<Promise<User>, [{ data: Prisma.UserCreateInput }]>(),
      update: jest.fn<
        Promise<User>,
        [{ where: Prisma.UserWhereUniqueInput; data: Prisma.UserUpdateInput }]
      >(),
    },
    userOtp: {
      findFirst: jest.fn(),
      updateMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  const tokenServiceMock = {
    generateAccessToken: jest.fn<Promise<string>, [{ id: string }]>(
      async () => 'user-access-token',
    ),
  };

  const dto: UserSignUpDto = {
    f_name: 'Amit',
    l_name: 'Kumar',
    phone: '+919876543210',
    email: 'amit@example.com',
    password: 'StrongPass123',
    name: 'Amit Kumar',
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserAuthService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: UserAccessTokenService, useValue: tokenServiceMock },
      ],
    }).compile();

    service = module.get(UserAuthService);
  });

  it('creates a guest for a new token and returns its numeric ID', async () => {
    prismaMock.guest.upsert.mockResolvedValue({ id: 2740 });

    const result = await service.guestRequest({ fcm_token: 'device-token' });
    const repeatedResult = await service.guestRequest({
      fcm_token: 'device-token',
    });

    expect(prismaMock.guest.upsert).toHaveBeenCalledWith({
      where: { fcmToken: 'device-token' },
      create: { fcmToken: 'device-token' },
      update: {},
    });
    expect(result).toEqual({ guest_id: 2740 });
    expect(repeatedResult).toEqual({ guest_id: 2740 });
    expect(prismaMock.guest.upsert).toHaveBeenCalledTimes(2);
  });

  it('creates a user with a hashed password and does not return the hash', async () => {
    let savedData: Prisma.UserCreateInput | undefined;
    prismaMock.user.findUnique.mockResolvedValue(null);
    prismaMock.user.create.mockImplementation(({ data }) => {
      savedData = data;
      return Promise.resolve(
        makeUser({
          firstName: data.firstName ?? null,
          lastName: data.lastName ?? null,
          name: data.name ?? null,
          email: data.email ?? null,
          passwordHash: data.passwordHash ?? null,
          refCode: data.refCode ?? null,
          cmFirebaseToken: data.cmFirebaseToken ?? null,
          guestId: data.guestId ?? null,
          isPersonalInfo: data.isPersonalInfo ?? false,
        }),
      );
    });

    const result = await service.signUp(dto);

    expect(savedData?.passwordHash).toBeDefined();
    expect(
      await bcrypt.compare(dto.password, savedData?.passwordHash ?? ''),
    ).toBe(true);
    expect(savedData?.passwordHash).not.toBe(dto.password);
    expect(result).toEqual({
      message: 'User registered successfully',
      user: {
        id: 'user-id',
        f_name: 'Amit',
        l_name: 'Kumar',
        name: 'Amit Kumar',
        phone: '+919876543210',
        email: 'amit@example.com',
        ref_code: null,
        guest_id: null,
        is_phone_verified: 0,
        is_personal_info: 1,
      },
    });
    expect(result.user).not.toHaveProperty('passwordHash');
  });

  it('completes an existing OTP-created user', async () => {
    const otpUser = makeUser({
      id: 'existing-user',
      passwordHash: null,
      isPhoneVerified: true,
    });
    prismaMock.user.findUnique
      .mockResolvedValueOnce(otpUser)
      .mockResolvedValueOnce(null);
    prismaMock.user.update.mockResolvedValue(
      makeUser({ ...otpUser, firstName: dto.f_name, lastName: dto.l_name }),
    );

    const result = await service.signUp(dto);

    expect(prismaMock.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: otpUser.id } }),
    );
    expect(result.user.is_phone_verified).toBe(1);
  });

  it('rejects duplicate email and already registered phone accounts', async () => {
    const existingUser = makeUser({
      id: 'existing-user',
      phone: dto.phone,
      email: dto.email,
      passwordHash: 'hash',
    });
    prismaMock.user.findUnique
      .mockResolvedValueOnce(existingUser)
      .mockResolvedValueOnce(existingUser);

    await expect(service.signUp(dto)).rejects.toBeInstanceOf(ConflictException);
    expect(prismaMock.user.create).not.toHaveBeenCalled();
  });

  it('updates profile info for an identified, phone-verified user', async () => {
    const existingUser = makeUser({
      id: 'existing-user',
      phone: '+919876543210',
      email: 'amit@example.com',
      isPhoneVerified: true,
    });
    prismaMock.user.findUnique.mockResolvedValue(existingUser);
    prismaMock.user.update.mockResolvedValue(
      makeUser({
        ...existingUser,
        name: 'Db Vertex',
        refCode: 'REF123',
        isPersonalInfo: true,
      }),
    );

    const result = await service.updateInfo(
      {
        login_type: 'otp',
        name: 'Db Vertex',
        ref_code: 'REF123',
        phone: '+911111111111',
        email: 'different@example.com',
      },
      existingUser.id,
    );

    expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
      where: { id: existingUser.id },
    });
    expect(prismaMock.user.update).toHaveBeenCalledWith({
      where: { id: existingUser.id },
      data: { name: 'Db Vertex', refCode: 'REF123', isPersonalInfo: true },
    });
    expect(result.user).toMatchObject({
      name: 'Db Vertex',
      ref_code: 'REF123',
      is_personal_info: 1,
    });
    expect(result.user).not.toHaveProperty('passwordHash');
  });

  it('rejects profile updates when the token user phone is not verified', async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      makeUser({ id: 'unverified-user', isPhoneVerified: false }),
    );

    await expect(
      service.updateInfo(
        { login_type: 'otp', name: 'Db Vertex' },
        'unverified-user',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it('normalizes and validates ten-digit Indian phone numbers for login and verification', async () => {
    const loginDto = plainToInstance(UserLoginDto, {
      phone: '9966338855',
      login_type: 'otp',
    });
    const verifyDto = plainToInstance(VerifyPhoneDto, {
      phone: '9966338855',
      verification_type: 'phone',
      otp: '123456',
      login_type: 'otp',
    });

    expect(loginDto.phone).toBe('+919966338855');
    expect(verifyDto.phone).toBe('+919966338855');
    await expect(validate(loginDto)).resolves.toHaveLength(0);
    await expect(validate(verifyDto)).resolves.toHaveLength(0);
  });

  it('logs in an existing user with email and password', async () => {
    const passwordHash = await bcrypt.hash('StrongPass123', 10);
    const existingUser = makeUser({
      email: 'amit@example.com',
      passwordHash,
      isPhoneVerified: true,
      isPersonalInfo: true,
    });
    prismaMock.user.findUnique.mockResolvedValue(existingUser);

    const result = await service.login({
      login_type: 'password',
      email: 'amit@example.com',
      password: 'StrongPass123',
    });

    expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
      where: { email: 'amit@example.com' },
    });
    expect(result).toEqual({
      message: 'Login successful',
      accessToken: 'user-access-token',
      user: {
        id: existingUser.id,
        name: existingUser.name,
        phone: existingUser.phone,
        email: existingUser.email,
        is_phone_verified: 1,
        is_personal_info: 1,
      },
    });
    expect(result.user).not.toHaveProperty('passwordHash');
    expect(tokenServiceMock.generateAccessToken).toHaveBeenCalledWith(
      existingUser,
    );
  });

  it('logs in an existing user with phone and password', async () => {
    const passwordHash = await bcrypt.hash('StrongPass123', 10);
    const existingUser = makeUser({ passwordHash });
    prismaMock.user.findUnique.mockResolvedValue(existingUser);

    const result = await service.login({
      login_type: 'password',
      phone: existingUser.phone,
      password: 'StrongPass123',
    });

    expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
      where: { phone: existingUser.phone },
    });
    expect(result.message).toBe('Login successful');
    expect(result.accessToken).toBe('user-access-token');
  });

  it('rejects an incorrect password', async () => {
    const existingUser = makeUser({
      email: 'amit@example.com',
      passwordHash: await bcrypt.hash('CorrectPass123', 10),
    });
    prismaMock.user.findUnique.mockResolvedValue(existingUser);

    await expect(
      service.login({
        login_type: 'password',
        email: 'amit@example.com',
        password: 'WrongPass123',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(tokenServiceMock.generateAccessToken).not.toHaveBeenCalled();
  });

  it('creates an unregistered phone account and sends an OTP', async () => {
    const newUser = makeUser({
      phone: '+919966338855',
      guestId: 'guest-1',
    });
    prismaMock.user.findUnique.mockResolvedValue(null);
    prismaMock.user.create.mockResolvedValue(newUser);
    prismaMock.userOtp.updateMany.mockResolvedValue({ count: 0 });
    prismaMock.userOtp.create.mockResolvedValue({
      id: 'otp-id',
      userId: newUser.id,
      otp: '123456',
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      verified: false,
      createdAt: new Date(),
    });

    const result = await service.login({
      phone: '+919966338855',
      login_type: 'otp',
      guest_id: 'guest-1',
    });

    expect(prismaMock.user.create).toHaveBeenCalledWith({
      data: {
        phone: '+919966338855',
        guestId: 'guest-1',
        isPhoneVerified: false,
        isPersonalInfo: false,
      },
    });
    expect(prismaMock.userOtp.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: newUser.id,
          otp: expect.stringMatching(/^\d{6}$/),
          expiresAt: expect.any(Date),
        }),
      }),
    );
    expect(result).toMatchObject({
      message: 'OTP sent successfully',
      is_phone_verified: 0,
      is_personal_info: 0,
    });
  });

  it('issues a token after OTP verification through login', async () => {
    const user = makeUser({ isPhoneVerified: false });
    prismaMock.user.findUnique.mockResolvedValue(user);
    prismaMock.userOtp.findFirst.mockResolvedValue({
      id: 'otp-id',
      userId: user.id,
      otp: '123456',
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      verified: false,
      createdAt: new Date(),
    });

    const result = await service.login({
      phone: user.phone,
      login_type: 'otp',
      otp: '123456',
    });

    expect(prismaMock.$transaction).toHaveBeenCalled();
    expect(tokenServiceMock.generateAccessToken).toHaveBeenCalledWith(user);
    expect(result).toMatchObject({
      message: 'Phone number verified successfully',
      accessToken: 'user-access-token',
      is_phone_verified: 1,
    });
  });

  it('does not verify a phone or issue a token for an invalid OTP in login', async () => {
    const user = makeUser({ isPhoneVerified: false });
    prismaMock.user.findUnique.mockResolvedValue(user);
    prismaMock.userOtp.findFirst.mockResolvedValue({
      id: 'otp-id',
      userId: user.id,
      otp: '654321',
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      verified: false,
      createdAt: new Date(),
    });

    await expect(
      service.login({
        phone: user.phone,
        login_type: 'otp',
        otp: '123456',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(prismaMock.user.update).not.toHaveBeenCalled();
    expect(tokenServiceMock.generateAccessToken).not.toHaveBeenCalled();
  });

  it('issues a token after verification through verify-phone API', async () => {
    const user = makeUser({ isPhoneVerified: false });
    prismaMock.user.findUnique.mockResolvedValue(user);
    prismaMock.userOtp.findFirst.mockResolvedValue({
      id: 'otp-id',
      userId: user.id,
      otp: '123456',
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      verified: false,
      createdAt: new Date(),
    });

    const result = await service.verifyPhone({
      phone: user.phone,
      verification_type: 'phone',
      login_type: 'otp',
      otp: '123456',
    });

    expect(prismaMock.$transaction).toHaveBeenCalled();
    expect(tokenServiceMock.generateAccessToken).toHaveBeenCalledWith(user);
    expect(result).toMatchObject({
      message: 'Phone number verified successfully',
      accessToken: 'user-access-token',
      is_phone_verified: 1,
    });
  });

  it('does not verify a phone or issue a token for an invalid OTP in verify-phone', async () => {
    const user = makeUser({ isPhoneVerified: false });
    prismaMock.user.findUnique.mockResolvedValue(user);
    prismaMock.userOtp.findFirst.mockResolvedValue({
      id: 'otp-id',
      userId: user.id,
      otp: '654321',
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      verified: false,
      createdAt: new Date(),
    });

    await expect(
      service.verifyPhone({
        phone: user.phone,
        verification_type: 'phone',
        login_type: 'otp',
        otp: '123456',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(prismaMock.user.update).not.toHaveBeenCalled();
    expect(tokenServiceMock.generateAccessToken).not.toHaveBeenCalled();
  });
});

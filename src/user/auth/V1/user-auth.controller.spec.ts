jest.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
}));

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { UserAuthController } from './user-auth.controller';
import { UserAuthService } from './user-auth.service';
import { UserAuthGuard } from './user-auth.guard';
import { UserAccessTokenService } from './token/user-access-token.service';

describe('UserAuthController', () => {
  let app: INestApplication;
  const authServiceMock = {
    signUp: jest.fn(),
    updateInfo: jest.fn(),
    login: jest.fn(),
    verifyPhone: jest.fn(),
    guestRequest: jest.fn(),
  };
  const tokenServiceMock = {
    verifyAccessToken: jest.fn(),
  };
  const signupBody = {
    f_name: 'Amit',
    l_name: 'Kumar',
    phone: '+919876543210',
    email: 'amit@example.com',
    password: 'StrongPass123',
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    authServiceMock.signUp.mockResolvedValue({
      message: 'User registered successfully',
    });
    authServiceMock.guestRequest.mockResolvedValue({ guest_id: 2740 });
    authServiceMock.updateInfo.mockResolvedValue({
      message: 'User information updated successfully',
    });
    tokenServiceMock.verifyAccessToken.mockResolvedValue({
      sub: 'verified-user-id',
      role: 'user',
      token_type: 'user_access',
    });

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UserAuthController],
      providers: [
        UserAuthGuard,
        { provide: UserAuthService, useValue: authServiceMock },
        { provide: UserAccessTokenService, useValue: tokenServiceMock },
      ],
    }).compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('allows signup without requiring an access token', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/sign-up')
      .send(signupBody)
      .expect(201);

    expect(authServiceMock.signUp).toHaveBeenCalledWith(
      expect.objectContaining({ phone: signupBody.phone }),
    );
  });

  it('trims and forwards the FCM token for guest requests', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/guest/request')
      .send({ fcm_token: '  device-token  ' })
      .expect(201)
      .expect({ guest_id: 2740 });

    expect(authServiceMock.guestRequest).toHaveBeenCalledWith(
      expect.objectContaining({ fcm_token: 'device-token' }),
    );
  });

  it.each([{}, { fcm_token: '' }, { fcm_token: '   ' }, { fcm_token: 123 }])(
    'rejects invalid guest request bodies: %o',
    async (body) => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/guest/request')
        .send(body)
        .expect(400);

      expect(authServiceMock.guestRequest).not.toHaveBeenCalled();
    },
  );

  it('does not require a valid access token to complete an existing phone account', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/sign-up')
      .set('Authorization', 'Bearer invalid-token')
      .send(signupBody)
      .expect(201);

    expect(authServiceMock.signUp).toHaveBeenCalledTimes(1);
  });

  it('requires a user token for update-info', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/update-info')
      .send({ login_type: 'otp', name: 'Updated Name' })
      .expect(401);

    expect(authServiceMock.updateInfo).not.toHaveBeenCalled();
  });

  it('uses the user token identity for update-info regardless of body identifiers', async () => {
    const body = {
      login_type: 'otp',
      name: 'Updated Name',
      ref_code: 'REF123',
      phone: '+911111111111',
      email: 'different@example.com',
    };

    await request(app.getHttpServer())
      .post('/api/v1/auth/update-info')
      .set('Authorization', 'Bearer verified-user-token')
      .send(body)
      .expect(201);

    expect(tokenServiceMock.verifyAccessToken).toHaveBeenCalledWith(
      'verified-user-token',
    );
    expect(authServiceMock.updateInfo).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Updated Name' }),
      'verified-user-id',
    );
  });
});

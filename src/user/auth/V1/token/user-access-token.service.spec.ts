jest.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
}));

import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { UserAccessTokenService } from './user-access-token.service';

describe('UserAccessTokenService', () => {
  let service: UserAccessTokenService;
  const jwtServiceMock = {
    signAsync: jest.fn<Promise<string>, [object, object]>(),
    verifyAsync: jest.fn<Promise<unknown>, [string, object]>(),
  };
  const originalUserJwtSecret = process.env.USER_JWT_SECRET;
  const originalAdminJwtSecret = process.env.JWT_SECRET;

  beforeEach(async () => {
    jest.clearAllMocks();
    process.env.USER_JWT_SECRET = 'test-user-jwt-secret';
    process.env.JWT_SECRET = 'test-admin-jwt-secret';
    jwtServiceMock.signAsync.mockResolvedValue('signed-user-token');
    jwtServiceMock.verifyAsync.mockResolvedValue({
      sub: 'user-id',
      role: 'user',
      token_type: 'user_access',
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserAccessTokenService,
        { provide: JwtService, useValue: jwtServiceMock },
      ],
    }).compile();

    service = module.get(UserAccessTokenService);
  });

  afterEach(() => {
    if (originalUserJwtSecret === undefined) {
      delete process.env.USER_JWT_SECRET;
    } else {
      process.env.USER_JWT_SECRET = originalUserJwtSecret;
    }
    if (originalAdminJwtSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalAdminJwtSecret;
    }
  });

  it('signs a user token without an expiration setting', async () => {
    await expect(service.generateAccessToken({ id: 'user-id' })).resolves.toBe(
      'signed-user-token',
    );

    expect(jwtServiceMock.signAsync).toHaveBeenCalledWith(
      { sub: 'user-id', role: 'user', token_type: 'user_access' },
      { secret: 'test-user-jwt-secret' },
    );
    expect(jwtServiceMock.signAsync.mock.calls[0][1]).not.toHaveProperty(
      'expiresIn',
    );
  });

  it('requires USER_JWT_SECRET from configuration', async () => {
    delete process.env.USER_JWT_SECRET;

    await expect(
      service.generateAccessToken({ id: 'user-id' }),
    ).rejects.toThrow(
      'USER_JWT_SECRET must be configured before issuing user tokens.',
    );
    expect(jwtServiceMock.signAsync).not.toHaveBeenCalled();
  });

  it('rejects using the admin JWT secret for user tokens', async () => {
    process.env.USER_JWT_SECRET = process.env.JWT_SECRET;

    await expect(
      service.generateAccessToken({ id: 'user-id' }),
    ).rejects.toThrow(
      'USER_JWT_SECRET must be different from the admin JWT_SECRET.',
    );
    expect(jwtServiceMock.signAsync).not.toHaveBeenCalled();
  });

  it('verifies a user token using the separate user secret', async () => {
    await expect(service.verifyAccessToken('user-token')).resolves.toEqual({
      sub: 'user-id',
      role: 'user',
      token_type: 'user_access',
    });
    expect(jwtServiceMock.verifyAsync).toHaveBeenCalledWith('user-token', {
      secret: 'test-user-jwt-secret',
    });
  });

  it('rejects tokens that do not identify a user access token', async () => {
    jwtServiceMock.verifyAsync.mockResolvedValue({
      sub: 'admin-id',
      role: 'admin',
      token_type: 'admin_access',
    });

    await expect(service.verifyAccessToken('admin-token')).rejects.toThrow(
      'Invalid user access token.',
    );
  });

  it('rejects invalid signatures', async () => {
    jwtServiceMock.verifyAsync.mockRejectedValue(new Error('invalid token'));

    await expect(service.verifyAccessToken('invalid-token')).rejects.toThrow(
      'Invalid user access token.',
    );
  });
});

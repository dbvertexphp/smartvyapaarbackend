import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

export interface UserAccessTokenPayload {
  sub: string;
  role: 'user';
  token_type: 'user_access';
}

@Injectable()
export class UserAccessTokenService {
  constructor(private readonly jwtService: JwtService) {}

  async generateAccessToken(user: { id: bigint | number | string }): Promise<string> {
    return this.jwtService.signAsync(
      { sub: String(user.id), role: 'user', token_type: 'user_access' },
      { secret: this.getUserSecret() },
    );
  }

  async verifyAccessToken(token: string): Promise<UserAccessTokenPayload> {
    const secret = this.getUserSecret();
    let payload: unknown;
    try {
      payload = await this.jwtService.verifyAsync(token, { secret });
    } catch {
      throw new UnauthorizedException('Invalid user access token.');
    }

    if (
      typeof payload !== 'object' ||
      payload === null ||
      !('sub' in payload) ||
      typeof payload.sub !== 'string' ||
      !('role' in payload) ||
      payload.role !== 'user' ||
      !('token_type' in payload) ||
      payload.token_type !== 'user_access'
    ) {
      throw new UnauthorizedException('Invalid user access token.');
    }

    return {
      sub: payload.sub,
      role: 'user',
      token_type: 'user_access',
    };
  }

  private getUserSecret(): string {
    const secret = process.env.USER_JWT_SECRET || 'smart_vyapar_user_jwt_secret_key';
    return secret;
  }
}

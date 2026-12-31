import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import {
  UserAccessTokenPayload,
  UserAccessTokenService,
} from './token/user-access-token.service';

type UserAuthRequest = Request & { user?: UserAccessTokenPayload };

@Injectable()
export class UserAuthGuard implements CanActivate {
  constructor(
    private readonly userAccessTokenService: UserAccessTokenService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<UserAuthRequest>();
    const authorization = request.headers.authorization;

    if (!authorization?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing or invalid user access token.');
    }

    const token = authorization.slice(7).trim();
    if (!token) {
      throw new UnauthorizedException('Missing or invalid user access token.');
    }

    request.user = await this.userAccessTokenService.verifyAccessToken(token);
    return true;
  }
}

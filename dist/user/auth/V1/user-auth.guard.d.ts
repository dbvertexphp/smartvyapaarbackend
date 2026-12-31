import { CanActivate, ExecutionContext } from '@nestjs/common';
import { UserAccessTokenService } from './token/user-access-token.service';
export declare class UserAuthGuard implements CanActivate {
    private readonly userAccessTokenService;
    constructor(userAccessTokenService: UserAccessTokenService);
    canActivate(context: ExecutionContext): Promise<boolean>;
}

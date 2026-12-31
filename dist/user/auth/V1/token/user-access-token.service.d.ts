import { JwtService } from '@nestjs/jwt';
export interface UserAccessTokenPayload {
    sub: string;
    role: 'user';
    token_type: 'user_access';
}
export declare class UserAccessTokenService {
    private readonly jwtService;
    constructor(jwtService: JwtService);
    generateAccessToken(user: {
        id: bigint | number | string;
    }): Promise<string>;
    verifyAccessToken(token: string): Promise<UserAccessTokenPayload>;
    private getUserSecret;
}

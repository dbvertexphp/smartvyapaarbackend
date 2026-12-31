import type { Response } from 'express';
import { PrismaService } from '../../../prisma/prisma.service';
import { UserAccessTokenService } from '../../../user/auth/V1/token/user-access-token.service';
export declare class AuthExtraV1Controller {
    private readonly prisma;
    private readonly tokenService;
    constructor(prisma: PrismaService, tokenService: UserAccessTokenService);
    private generateRefCode;
    private mergeGuestCart;
    getReferredUsers(body: any, res: Response): Promise<Response<any, Record<string, any>>>;
    firebaseVerifyToken(body: any, res: Response): Promise<Response<any, Record<string, any>>>;
    customerLoginFromDrivemond(body: any, res: Response): Promise<Response<any, Record<string, any>>>;
    resetPasswordRequest(body: any, res: Response): Promise<Response<any, Record<string, any>>>;
    verifyToken(body: any, res: Response): Promise<Response<any, Record<string, any>>>;
    resetPasswordSubmit(body: any, res: Response): Promise<Response<any, Record<string, any>>>;
    firebaseResetPassword(body: any, res: Response): Promise<Response<any, Record<string, any>>>;
    private verifySocialProvider;
    socialLogin(body: any, res: Response): Promise<Response<any, Record<string, any>>>;
    socialRegister(body: any, res: Response): Promise<Response<any, Record<string, any>>>;
}

import { PrismaService } from '../../../prisma/prisma.service';
import { UserLoginDto } from './dto/user-login.dto';
import { UserSignUpDto } from './dto/user-sign-up.dto';
import { GuestRequestDto } from './dto/guest-request.dto';
import { UserAccessTokenService } from './token/user-access-token.service';
import { VerifyPhoneDto } from './dto/verify-phone.dto';
export declare class UserAuthService {
    private readonly prisma;
    private readonly userAccessTokenService;
    constructor(prisma: PrismaService, userAccessTokenService: UserAccessTokenService);
    private compareLaravelPassword;
    private sendMsg91Otp;
    guestRequest(dto: GuestRequestDto): Promise<{
        message: string;
        guest_id: number;
    }>;
    updateInfo(dto: any, request?: any): Promise<{
        token: string;
        is_phone_verified: number;
        is_email_verified: number;
        is_personal_info: number;
        login_type: string;
        email: string | null;
    }>;
    signUp(dto: UserSignUpDto): Promise<{
        token: string;
        is_phone_verified: number;
        is_email_verified: number;
        is_personal_info: number;
        is_exist_user: null;
        login_type: string;
        email: string | null;
    }>;
    login(dto: UserLoginDto): Promise<{
        token: string | null;
        is_phone_verified: number;
        is_email_verified: number;
        is_personal_info: number;
        is_exist_user: null;
        login_type: string;
        email: string | null;
        message?: undefined;
        otp?: undefined;
    } | {
        message: string;
        otp: string | null;
        is_phone_verified: number;
        is_personal_info: number;
        token?: undefined;
        is_email_verified?: undefined;
        is_exist_user?: undefined;
        login_type?: undefined;
        email?: undefined;
    }>;
    verifyPhone(dto: VerifyPhoneDto): Promise<{
        token: string;
        is_phone_verified: number;
        is_email_verified: number;
        is_personal_info: number;
        login_type: string;
        email: string | null;
    }>;
}

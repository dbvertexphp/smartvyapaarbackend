import type { Request } from 'express';
import { UserAuthService } from './user-auth.service';
import { UserLoginDto } from './dto/user-login.dto';
import { VerifyPhoneDto } from './dto/verify-phone.dto';
import { UserSignUpDto } from './dto/user-sign-up.dto';
import { GuestRequestDto } from './dto/guest-request.dto';
export declare class UserAuthController {
    private readonly userAuthService;
    constructor(userAuthService: UserAuthService);
    guestRequest(dto: GuestRequestDto): Promise<{
        message: string;
        guest_id: number;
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
    updateInfo(body: any, request: Request): Promise<{
        token: string;
        is_phone_verified: number;
        is_email_verified: number;
        is_personal_info: number;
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

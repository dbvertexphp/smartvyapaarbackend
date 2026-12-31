import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdatePasswordDto } from './dto/update-password.dto';
export declare class AuthService {
    private readonly prisma;
    private readonly jwtService;
    private readonly configService;
    constructor(prisma: PrismaService, jwtService: JwtService, configService: ConfigService);
    private compareLaravelPassword;
    login(dto: LoginDto): Promise<{
        accessToken: string;
        token: string;
        admin: {
            id: number;
            f_name: string | null;
            l_name: string | null;
            email: string;
            phone: string | null;
            image: string | null;
            role_id: number;
            role: string;
            role_name: string;
            is_super_admin: boolean;
            permissions: string[];
        };
    }>;
    getLoginUrls(): Promise<{
        admin_login_url: string;
        admin_employee_login_url: string;
        store_login_url: string;
        store_employee_login_url: string;
    }>;
    getProfile(adminId: string): Promise<{
        id: number;
        f_name: string | null;
        l_name: string | null;
        email: string;
        phone: string | null;
        image: string | null;
        role_id: number;
        role: string;
        role_name: string;
        is_super_admin: boolean;
        permissions: string[];
    }>;
    updateProfile(adminId: string, dto: UpdateProfileDto, file?: Express.Multer.File): Promise<{
        message: string;
        admin: {
            id: number;
            f_name: string | null;
            l_name: string | null;
            email: string;
            phone: string | null;
            image: string | null;
            role_id: number;
            role: string;
            role_name: string;
            is_super_admin: boolean;
            permissions: string[];
        };
    }>;
    updatePassword(adminId: string, dto: UpdatePasswordDto): Promise<{
        success: boolean;
        message: string;
    }>;
    private saveImage;
    private toProfileWithPermissions;
    private toProfile;
}

import { AuthService } from '../auth/auth.service';
import { UpdateProfileDto } from '../auth/dto/update-profile.dto';
import { UpdatePasswordDto } from '../auth/dto/update-password.dto';
export declare class AdminController {
    private readonly authService;
    constructor(authService: AuthService);
    updateSettings(request: any, dto: UpdateProfileDto, image?: Express.Multer.File): Promise<{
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
    updatePassword(request: any, dto: UpdatePasswordDto): Promise<{
        success: boolean;
        message: string;
    }>;
}

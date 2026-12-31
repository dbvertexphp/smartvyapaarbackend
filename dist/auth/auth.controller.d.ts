import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
export declare class AuthController {
    private readonly authService;
    constructor(authService: AuthService);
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
    loginUrls(): Promise<{
        admin_login_url: string;
        admin_employee_login_url: string;
        store_login_url: string;
        store_employee_login_url: string;
    }>;
    profile(request: any): Promise<{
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
}

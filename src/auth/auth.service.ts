import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { admins } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { mkdir, unlink, writeFile } from 'fs/promises';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { compressImage } from '../common/image/compress-image';
import { UpdatePasswordDto } from './dto/update-password.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  private compareLaravelPassword(plain: string, hash: string): Promise<boolean> {
    const normalized = hash.startsWith('$2y$') ? `$2a$${hash.slice(4)}` : hash;
    return bcrypt.compare(plain, normalized);
  }

  async login(dto: LoginDto) {
    const admin = await this.prisma.admins.findFirst({
      where: { email: { equals: dto.email.trim(), mode: 'insensitive' } },
    });

    if (!admin || !(await this.compareLaravelPassword(dto.password, admin.password))) {
      throw new UnauthorizedException('Credentials does not match.');
    }

    const isSuperAdmin = admin.role_id === BigInt(1);
    if (dto.login_type === 'admin-employee' && isSuperAdmin) {
      throw new UnauthorizedException('Credentials does not match.');
    }
    if (dto.login_type === 'admin' && !isSuperAdmin) {
      throw new UnauthorizedException('Credentials does not match.');
    }

    const profile = await this.toProfileWithPermissions(admin);

    const payload = {
      sub: String(admin.id),
      email: admin.email,
      role: isSuperAdmin ? 'admin' : 'employee',
      role_id: Number(admin.role_id),
      permissions: profile.permissions,
    };
    const token = await this.jwtService.signAsync(payload, {
      secret: this.configService.get<string>('JWT_SECRET'),
      expiresIn: this.configService.get<JwtSignOptions['expiresIn']>(
        'JWT_EXPIRES_IN',
        '7d',
      ),
    });

    return {
      accessToken: token,
      token,
      admin: profile,
    };
  }

  async getLoginUrls() {
    const rows = await this.prisma.data_settings.findMany({
      where: {
        key: {
          in: ['admin_login_url', 'admin_employee_login_url', 'store_login_url', 'store_employee_login_url'],
        },
      },
    });
    const map: Record<string, string> = {};
    for (const r of rows) {
      if (r.key && r.value) map[r.key] = r.value;
    }
    return {
      admin_login_url: map['admin_login_url'] || 'admin',
      admin_employee_login_url: map['admin_employee_login_url'] || 'admin-employee',
      store_login_url: map['store_login_url'] || 'vendor',
      store_employee_login_url: map['store_employee_login_url'] || 'vendor-employee',
    };
  }

  async getProfile(adminId: string) {
    const admin = await this.prisma.admins.findUnique({
      where: { id: BigInt(adminId) },
    });
    if (!admin) {
      throw new UnauthorizedException('Admin account not found');
    }
    return this.toProfileWithPermissions(admin);
  }

  async updateProfile(
    adminId: string,
    dto: UpdateProfileDto,
    file?: Express.Multer.File,
  ) {
    const id = BigInt(adminId);
    const admin = await this.prisma.admins.findUnique({ where: { id } });
    if (!admin) {
      throw new UnauthorizedException('Admin account not found');
    }

    const email = dto.email.trim().toLowerCase();
    const phone = dto.phone.trim();

    const emailTaken = await this.prisma.admins.findFirst({
      where: { email, NOT: { id } },
    });
    if (emailTaken) {
      throw new ConflictException('The email has already been taken.');
    }

    const phoneTaken = await this.prisma.admins.findFirst({
      where: { phone, NOT: { id } },
    });
    if (phoneTaken) {
      throw new ConflictException('The phone has already been taken.');
    }

    const newImage = file ? await this.saveImage(file) : undefined;

    try {
      const updated = await this.prisma.admins.update({
        where: { id },
        data: {
          f_name: dto.f_name.trim(),
          l_name: dto.l_name.trim(),
          email,
          phone,
          ...(newImage ? { image: newImage } : {}),
          updated_at: new Date(),
        },
      });

      if (newImage && admin.image) {
        await unlink(admin.image).catch(() => undefined);
      }
      return {
        message: 'Admin updated successfully!',
        admin: await this.toProfileWithPermissions(updated),
      };
    } catch (error) {
      if (newImage) await unlink(newImage).catch(() => undefined);
      throw error;
    }
  }

  async updatePassword(adminId: string, dto: UpdatePasswordDto) {
    if (dto.password !== dto.confirm_password) {
      throw new BadRequestException('Password and confirm password do not match');
    }

    const id = BigInt(adminId);
    const admin = await this.prisma.admins.findUnique({ where: { id } });
    if (!admin) {
      throw new UnauthorizedException('Admin account not found');
    }

    const hashedPassword = await bcrypt.hash(dto.password, 10);
    await this.prisma.admins.update({
      where: { id },
      data: { password: hashedPassword, updated_at: new Date() },
    });

    return {
      success: true,
      message: 'Password updated successfully!',
    };
  }

  private async saveImage(file: Express.Multer.File): Promise<string> {
    const dir = 'uploads/admin';
    await mkdir(dir, { recursive: true });
    const compressed = await compressImage(file.buffer);
    const fileName = `${Date.now()}-${Math.round(Math.random() * 1e9)}.webp`;
    await writeFile(`${dir}/${fileName}`, compressed);
    return `${dir}/${fileName}`;
  }

  private async toProfileWithPermissions(admin: admins) {
    const isSuperAdmin = admin.role_id === BigInt(1);
    let roleName = isSuperAdmin ? 'Master admin' : 'Employee';
    let permissions: string[] = isSuperAdmin ? ['*'] : [];

    if (!isSuperAdmin) {
      const role = await this.prisma.admin_roles.findUnique({
        where: { id: admin.role_id },
      });
      if (role) {
        roleName = role.name;
        if (role.modules) {
          try {
            const parsed = JSON.parse(role.modules);
            if (Array.isArray(parsed)) {
              permissions = parsed.map((m) => String(m));
            }
          } catch {
            permissions = [];
          }
        }
      }
    }

    return {
      id: Number(admin.id),
      f_name: admin.f_name,
      l_name: admin.l_name,
      email: admin.email,
      phone: admin.phone,
      image: admin.image,
      role_id: Number(admin.role_id),
      role: isSuperAdmin ? 'admin' : 'employee',
      role_name: roleName,
      is_super_admin: isSuperAdmin,
      permissions,
    };
  }

  private toProfile(admin: admins) {
    return {
      id: Number(admin.id),
      f_name: admin.f_name,
      l_name: admin.l_name,
      email: admin.email,
      phone: admin.phone,
      image: admin.image,
      role_id: Number(admin.role_id),
      role: admin.role_id === BigInt(1) ? 'admin' : 'employee',
    };
  }
}

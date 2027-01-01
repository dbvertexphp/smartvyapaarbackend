import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service';
import { PERMISSIONS_KEY } from './permissions.decorator';

/**
 * Exact NestJS equivalent of Laravel's ModulePermissionMiddleware + Helpers::module_permission_check().
 * Super admins (role_id === 1) have unrestricted access; employees are verified against admin_roles.modules.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const req = context.switchToHttp().getRequest();
    const user = req.user ?? req.admin;
    if (!user) throw new ForbiddenException('Access denied');

    const adminId = user.sub ?? user.id;
    if (!adminId) return true;

    const admin = await this.prisma.admins.findUnique({
      where: { id: BigInt(adminId) },
      select: { id: true, role_id: true, is_logged_in: true },
    });
    if (!admin) throw new ForbiddenException('Access denied');
    if (Number(admin.role_id) === 1) return true;

    const role = await this.prisma.admin_roles.findUnique({
      where: { id: admin.role_id },
      select: { modules: true, status: true },
    });
    if (!role || !role.status) throw new ForbiddenException('Role inactive or not found');

    let allowed: string[] = [];
    try {
      const parsed = typeof role.modules === 'string' ? JSON.parse(role.modules) : role.modules;
      if (Array.isArray(parsed)) allowed = parsed.map(String);
    } catch {
      allowed = [];
    }

    const ok = required.some((perm) => allowed.includes(perm));
    if (!ok) throw new ForbiddenException(`Access denied: missing permission (${required.join(' | ')})`);
    return true;
  }
}

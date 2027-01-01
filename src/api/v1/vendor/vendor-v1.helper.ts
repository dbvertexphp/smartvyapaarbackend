import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class VendorV1Helper {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async resolveVendor(authHeader?: string, queryToken?: string) {
    const raw =
      (authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined) ||
      (queryToken ? String(queryToken).trim() : undefined);
    if (!raw) {
      throw new UnauthorizedException({ errors: [{ code: 'auth-001', message: 'Unauthorized.' }] });
    }

    // 1. Try JWT
    try {
      const payload: any = await this.jwtService.verifyAsync(raw, {
        secret: this.configService.get<string>('JWT_SECRET'),
      });
      if ((payload?.role === 'vendor' || payload?.role === 'vendor_employee') && payload?.sub) {
        const vendor = await this.prisma.vendors.findUnique({ where: { id: BigInt(payload.sub) } });
        if (vendor) {
          const store = payload.store_id
            ? await this.prisma.stores.findUnique({ where: { id: BigInt(payload.store_id) } })
            : await this.prisma.stores.findFirst({ where: { vendor_id: vendor.id } });
          return { vendor, store };
        }
      }
    } catch {
      // Fallback to Laravel auth_token
    }

    // 2. Try vendors.auth_token
    const vendor = await this.prisma.vendors.findFirst({ where: { auth_token: raw } });
    if (vendor) {
      const store = await this.prisma.stores.findFirst({ where: { vendor_id: vendor.id } });
      return { vendor, store };
    }

    // 3. Try vendor_employees.auth_token
    const emp = await this.prisma.vendor_employees.findFirst({ where: { auth_token: raw } });
    if (emp) {
      const vendorOwner = await this.prisma.vendors.findUnique({ where: { id: emp.vendor_id } });
      const store = await this.prisma.stores.findUnique({ where: { id: emp.store_id } });
      if (vendorOwner) return { vendor: vendorOwner, store, employee: emp };
    }

    throw new UnauthorizedException({ errors: [{ code: 'auth-001', message: 'Unauthorized.' }] });
  }
}

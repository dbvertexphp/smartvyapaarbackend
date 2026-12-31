import {
  Body,
  Controller,
  Get,
  Headers,
  Post,
  Put,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';

@Controller('v1')
export class DeliveryManController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  private compareLaravelPassword(plain: string, hash: string): Promise<boolean> {
    const normalized = hash.startsWith('$2y$') ? `$2a$${hash.slice(4)}` : hash;
    return bcrypt.compare(plain, normalized);
  }

  private async getDm(authHeader?: string) {
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
    if (!token) throw new UnauthorizedException('Missing delivery man token');
    try {
      const payload: any = await this.jwtService.verifyAsync(token, {
        secret: this.configService.get<string>('JWT_SECRET'),
      });
      if (payload.role !== 'delivery_man') throw new UnauthorizedException('Invalid token');
      const dm = await this.prisma.delivery_men.findUnique({ where: { id: BigInt(payload.sub) } });
      if (!dm) throw new UnauthorizedException('Delivery man not found');
      return dm;
    } catch {
      throw new UnauthorizedException('Invalid or expired delivery man token');
    }
  }

  @Post('auth/delivery-man/login')
  async login(@Body() body: { email?: string; phone?: string; password: string }) {
    const dm = body.phone
      ? await this.prisma.delivery_men.findFirst({ where: { phone: body.phone.trim() } })
      : await this.prisma.delivery_men.findFirst({
          where: { email: { equals: (body.email || '').trim(), mode: 'insensitive' } },
        });

    if (!dm || !(await this.compareLaravelPassword(body.password || '', dm.password))) {
      throw new UnauthorizedException('Invalid delivery man credentials');
    }

    const token = await this.jwtService.signAsync(
      { sub: String(dm.id), phone: dm.phone, role: 'delivery_man' },
      { secret: this.configService.get<string>('JWT_SECRET'), expiresIn: '7d' },
    );

    return {
      token,
      delivery_man: {
        id: Number(dm.id),
        f_name: dm.f_name,
        l_name: dm.l_name,
        phone: dm.phone,
        email: dm.email,
        zone_id: dm.zone_id ? Number(dm.zone_id) : null,
      },
    };
  }

  @Get('delivery-man/profile')
  async profile(@Headers('authorization') auth?: string) {
    const dm = await this.getDm(auth);
    return {
      id: Number(dm.id),
      f_name: dm.f_name,
      l_name: dm.l_name,
      phone: dm.phone,
      email: dm.email,
      zone_id: dm.zone_id ? Number(dm.zone_id) : null,
      order_count: dm.order_count,
      active: dm.active,
      status: dm.status,
    };
  }

  @Get('delivery-man/current-orders')
  async currentOrders(@Headers('authorization') auth?: string) {
    const dm = await this.getDm(auth);
    return this.prisma.orders.findMany({
      where: {
        delivery_man_id: dm.id,
        order_status: { in: ['accepted', 'confirmed', 'processing', 'handover', 'picked_up'] },
      },
      orderBy: { id: 'desc' },
    });
  }

  @Get('delivery-man/all-orders')
  async allOrders(@Headers('authorization') auth?: string) {
    const dm = await this.getDm(auth);
    return this.prisma.orders.findMany({
      where: { delivery_man_id: dm.id },
      orderBy: { id: 'desc' },
      take: 100,
    });
  }

  @Put('delivery-man/update-order-status')
  async updateOrderStatus(
    @Headers('authorization') auth: string,
    @Body() body: { order_id: number; status: string },
  ) {
    const dm = await this.getDm(auth);
    const updated = await this.prisma.orders.updateMany({
      where: { id: BigInt(body.order_id), delivery_man_id: dm.id },
      data: { order_status: body.status, updated_at: new Date() },
    });
    return { message: 'Order status updated', updated: updated.count };
  }
}

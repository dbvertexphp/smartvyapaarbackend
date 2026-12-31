import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AdminSeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger(AdminSeedService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onApplicationBootstrap(): Promise<void> {
    const email = 'admin@gmail.com';
    const password = 'Admin@123';
    const passwordHash = await bcrypt.hash(password, 10);

    const existing = await this.prisma.admins.findUnique({ where: { email } });
    if (!existing) {
      await this.prisma.admins.create({
        data: {
          f_name: 'Super',
          l_name: 'Admin',
          email,
          phone: '0000000000',
          password: passwordHash,
          role_id: BigInt(1),
          created_at: new Date(),
          updated_at: new Date(),
        },
      });
    }
    this.logger.log('Default admin account is ready: admin@gmail.com');
  }
}

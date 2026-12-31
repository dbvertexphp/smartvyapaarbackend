import { Module } from '@nestjs/common';
import { AuthModule } from '../../auth/auth.module';
import { PrismaModule } from '../../prisma/prisma.module';
import { AdminPanelController } from './admin-panel.controller';
import { AdminExtrasController } from './admin-extras.controller';
import { AdminPromotionsController } from './admin-promotions.controller';
import { AdminUsersController } from './admin-users.controller';
import { AdminTransactionsController } from './admin-transactions.controller';
import { AdminSettingsController } from './admin-settings.controller';
import { AdminParityController } from '../parity/admin-parity.controller';
import { AdminParityService } from '../parity/admin-parity.service';
import { PermissionsGuard } from '../../auth/permissions.guard';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [
    AdminPanelController,
    AdminExtrasController,
    AdminPromotionsController,
    AdminUsersController,
    AdminTransactionsController,
    AdminSettingsController,
    AdminParityController,
  ],
  providers: [AdminParityService, PermissionsGuard],
})
export class AdminPanelModule {}

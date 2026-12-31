import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../../auth/auth.guard';
import { PermissionsGuard } from '../../auth/permissions.guard';
import { RequirePermissions } from '../../auth/permissions.decorator';
import { AdminParityService } from './admin-parity.service';
import {
  AddLanguageDto,
  CleanDatabaseDto,
  CreateAutomatedMessageDto,
  CreateCancelReasonDto,
  CreateParcelInstructionDto,
  ToggleStatusDto,
  UpdateCancelReasonDto,
  UpdateExternalConfigDto,
  UpdateSmsConfigDto,
  WithdrawDecisionDto,
} from '../dto/admin-parity.dto';

@UseGuards(AuthGuard, PermissionsGuard)
@Controller('admin')
export class AdminParityController {
  constructor(private readonly parity: AdminParityService) {}

  // ==================== 1. ORDER CANCEL REASONS ====================
  @Get('order-cancel-reason/list')
  @RequirePermissions('settings', 'order')
  listCancelReasons(@Query('user_type') userType?: string) {
    return this.parity.listCancelReasons(userType);
  }

  @Post('order-cancel-reason/store')
  @RequirePermissions('settings')
  createCancelReason(@Body() dto: CreateCancelReasonDto) {
    return this.parity.createCancelReason(dto);
  }

  @Put('order-cancel-reason/update/:id')
  @RequirePermissions('settings')
  updateCancelReason(@Param('id') id: string, @Body() dto: UpdateCancelReasonDto) {
    return this.parity.updateCancelReason(id, dto);
  }

  @Patch('order-cancel-reason/status/:id')
  @RequirePermissions('settings')
  toggleCancelReason(@Param('id') id: string, @Body() dto: ToggleStatusDto) {
    return this.parity.toggleCancelReason(id, dto.status);
  }

  @Delete('order-cancel-reason/delete/:id')
  @RequirePermissions('settings')
  deleteCancelReason(@Param('id') id: string) {
    return this.parity.deleteCancelReason(id);
  }

  // ==================== 2. LANGUAGES ====================
  @Get('business-settings/language/list')
  @RequirePermissions('settings')
  listLanguages() {
    return this.parity.listLanguages();
  }

  @Post('business-settings/language/add')
  @RequirePermissions('settings')
  addLanguage(@Body() dto: AddLanguageDto) {
    return this.parity.addLanguage(dto);
  }

  @Patch('business-settings/language/status/:code')
  @RequirePermissions('settings')
  toggleLanguage(@Param('code') code: string, @Body() dto: ToggleStatusDto) {
    return this.parity.toggleLanguageStatus(code, dto.status);
  }

  @Patch('business-settings/language/default/:code')
  @RequirePermissions('settings')
  setDefaultLanguage(@Param('code') code: string) {
    return this.parity.setDefaultLanguage(code);
  }

  @Delete('business-settings/language/delete/:code')
  @RequirePermissions('settings')
  deleteLanguage(@Param('code') code: string) {
    return this.parity.deleteLanguage(code);
  }

  // ==================== 3. SMS GATEWAYS ====================
  @Get('business-settings/sms-module')
  @RequirePermissions('settings')
  listSmsConfigs() {
    return this.parity.listSmsConfigs();
  }

  @Post('business-settings/sms-module')
  @RequirePermissions('settings')
  updateSmsConfig(@Body() dto: UpdateSmsConfigDto) {
    return this.parity.updateSmsConfig(dto);
  }

  // ==================== 4. EXTERNAL CONFIGURATION (DRIVEMOND) ====================
  @Get('business-settings/external-configuration')
  @RequirePermissions('settings')
  getExternalConfig() {
    return this.parity.getExternalConfig();
  }

  @Post('business-settings/external-configuration')
  @RequirePermissions('settings')
  saveExternalConfig(@Body() dto: UpdateExternalConfigDto) {
    return this.parity.saveExternalConfig(dto);
  }

  // ==================== 5. PARCEL ORDERS & DELIVERY INSTRUCTIONS ====================
  @Get('parcel/orders/:status')
  @RequirePermissions('parcel', 'order')
  listParcelOrders(
    @Param('status') status: string,
    @Query('search') search?: string,
    @Query('zone_id') zoneId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.parity.listParcelOrders(status, search, zoneId, Number(page), Number(limit));
  }

  @Get('parcel/instructions')
  @RequirePermissions('parcel', 'settings')
  listParcelInstructions() {
    return this.parity.listParcelInstructions();
  }

  @Post('parcel/instructions')
  @RequirePermissions('parcel', 'settings')
  createParcelInstruction(@Body() dto: CreateParcelInstructionDto) {
    return this.parity.createParcelInstruction(dto);
  }

  @Patch('parcel/instructions/:id/status')
  @RequirePermissions('parcel', 'settings')
  toggleParcelInstruction(@Param('id') id: string, @Body() dto: ToggleStatusDto) {
    return this.parity.toggleParcelInstruction(id, dto.status);
  }

  @Delete('parcel/instructions/:id')
  @RequirePermissions('parcel', 'settings')
  deleteParcelInstruction(@Param('id') id: string) {
    return this.parity.deleteParcelInstruction(id);
  }

  // ==================== 6. DISBURSEMENTS & WITHDRAW APPROVALS ====================
  @Post('transactions/store-disbursement/generate')
  @RequirePermissions('store')
  generateStoreDisbursement() {
    return this.parity.generateStoreDisbursement();
  }

  @Post('transactions/dm-disbursement/generate')
  @RequirePermissions('deliveryman')
  generateDmDisbursement() {
    return this.parity.generateDmDisbursement();
  }

  @Patch('transactions/disbursement/:id/status')
  @RequirePermissions('store', 'deliveryman')
  updateDisbursementStatus(@Param('id') id: string, @Body('status') status: string) {
    return this.parity.updateDisbursementStatus(id, status);
  }

  @Patch('transactions/store/withdraw/:id')
  @RequirePermissions('withdraw_list')
  decideWithdraw(@Param('id') id: string, @Body() dto: WithdrawDecisionDto) {
    return this.parity.decideWithdrawRequest(id, dto);
  }

  // ==================== 7. AUTOMATED MESSAGES ====================
  @Get('business-settings/automated-messages')
  @RequirePermissions('settings')
  listAutomatedMessages() {
    return this.parity.listAutomatedMessages();
  }

  @Post('business-settings/automated-messages')
  @RequirePermissions('settings')
  createAutomatedMessage(@Body() dto: CreateAutomatedMessageDto) {
    return this.parity.createAutomatedMessage(dto);
  }

  @Patch('business-settings/automated-messages/:id/status')
  @RequirePermissions('settings')
  toggleAutomatedMessage(@Param('id') id: string, @Body() dto: ToggleStatusDto) {
    return this.parity.toggleAutomatedMessage(id, dto.status);
  }

  @Delete('business-settings/automated-messages/:id')
  @RequirePermissions('settings')
  deleteAutomatedMessage(@Param('id') id: string) {
    return this.parity.deleteAutomatedMessage(id);
  }

  // ==================== 8. DATABASE CLEAN ====================
  @Get('business-settings/db-clean/tables')
  @RequirePermissions('settings')
  getCleanableTables() {
    return this.parity.getCleanableTables();
  }

  @Post('business-settings/db-clean')
  @RequirePermissions('settings')
  cleanDatabase(@Body() dto: CleanDatabaseDto) {
    return this.parity.cleanSelectedTables(dto.tables);
  }
}

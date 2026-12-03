import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { AuthGuard } from '../common/guards/auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { SubscriptionGuard } from '../common/guards/subscription.guard';
import { CurrentTenant, CurrentUser, Permissions } from '../common/decorators/auth.decorators';
import { VAULT_CATEGORIES, VaultService } from './vault.service';

@ApiTags('Document Vault')
@ApiBearerAuth()
@UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
@Controller('vault')
export class VaultController {
  constructor(private readonly vaultService: VaultService) {}

  @Get('categories')
  @Permissions('agreement:read')
  getCategories() {
    return VAULT_CATEGORIES;
  }

  @Get('documents')
  @Permissions('agreement:read')
  async listDocuments(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Req() req: any,
    @Query('owner_type') ownerType?: string,
    @Query('employee_id') employeeId?: string,
    @Query('agreement_id') agreementId?: string,
    @Query('category') category?: string,
    @Query('folder_name') folderName?: string,
    @Query('verification_status') verificationStatus?: string,
    @Query('expiring_within_days') expiringWithinDays?: string,
    @Query('search') search?: string,
  ) {
    return this.vaultService.listDocuments(
      tenantId,
      user,
      req?.session?.permissions || [],
      {
        owner_type: ownerType,
        employee_id: employeeId,
        agreement_id: agreementId,
        category,
        folder_name: folderName,
        verification_status: verificationStatus,
        expiring_within_days: expiringWithinDays ? Number(expiringWithinDays) : undefined,
        search,
      },
    );
  }

  @Post('documents/presign')
  @Permissions('agreement:create')
  async presignUpload(
    @CurrentTenant() tenantId: string,
    @Body() body: { file_name?: string; mime_type?: string; byte_size?: number; owner_type?: string },
  ) {
    return this.vaultService.presignUpload(tenantId, body);
  }

  @Post('documents/complete')
  @Permissions('agreement:create')
  async completePresignedUpload(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.vaultService.completePresignedUpload(tenantId, user, body, req.ip);
  }

  @Post('documents')
  @Permissions('agreement:create')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 15 * 1024 * 1024 },
    }),
  )
  async uploadDocument(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @UploadedFile() file: any,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.vaultService.uploadDocument(tenantId, user, file, body, req.ip);
  }

  @Get('documents/:id/download')
  @Permissions('agreement:read')
  async downloadDocument(
    @CurrentTenant() tenantId: string,
    @Param('id') id: string,
    @CurrentUser() user: any,
    @Query('inline') inline: string | undefined,
    @Req() req: any,
    @Res() res: Response,
  ) {
    const file = await this.vaultService.downloadDocument(
      tenantId,
      id,
      user,
      req?.session?.permissions || [],
      req.ip,
    );
    const disp = inline === '1' || inline === 'true' ? 'inline' : 'attachment';
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `${disp}; filename="${file.fileName.replace(/"/g, '')}"`);
    res.setHeader('X-Document-SHA256', file.sha256Hash);
    return res.send(file.buffer);
  }

  @Post('documents/:id/verify')
  @Permissions('team:manage')
  async verifyDocument(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() body: { status: 'verified' | 'rejected'; comment?: string },
    @Req() req: any,
  ) {
    return this.vaultService.verifyDocument(tenantId, user, id, body, req.ip);
  }

  @Post('documents/bulk-verify')
  @Permissions('team:manage')
  async bulkVerify(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Body() body: { ids: string[]; status: 'verified' | 'rejected'; comment?: string },
    @Req() req: any,
  ) {
    return this.vaultService.bulkVerify(tenantId, user, body.ids, body.status, body.comment, req.ip);
  }

  @Delete('documents/:id')
  @Permissions('team:manage')
  async deleteDocument(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.vaultService.deleteDocument(tenantId, user, id, req.ip);
  }

  @Get('documents/:id/history')
  @Permissions('agreement:read')
  async getHistory(@CurrentTenant() tenantId: string, @Param('id') id: string) {
    return this.vaultService.getHistory(tenantId, id);
  }
}

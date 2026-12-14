import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { CurrentTenant, CurrentUser, Permissions, Public, SkipSubscription } from '../common/decorators/auth.decorators';
import { AuthGuard } from '../common/guards/auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { SubscriptionGuard } from '../common/guards/subscription.guard';
import {
  CreateBusinessInvoiceDto,
  RecordInvoicePaymentDto,
  ShareInvoiceEmailDto,
  UpsertInvoiceCustomerDto,
} from './dto/invoices.dto';
import { InvoicesService } from './invoices.service';

@ApiTags('Business Invoices')
@ApiBearerAuth()
@UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoicesService: InvoicesService) {}

  private requireTenant(tenantId: string | null): string {
    if (!tenantId) throw new ForbiddenException('Tenant workspace context is required.');
    return tenantId;
  }

  private resolveOrigin(req: Request): string {
    const originHeader = req.headers.origin as string | undefined;
    const hostHeader = req.headers.host as string | undefined;
    const proto = (req.headers['x-forwarded-proto'] as string) || 'https';
    return originHeader || (hostHeader ? `${proto}://${hostHeader}` : 'https://www.gsign.in');
  }

  // --- CUSTOMERS ---

  @Get('customers')
  @Permissions('agreement:read')
  listCustomers(@CurrentTenant() tenantId: string | null, @Query('search') search?: string) {
    return this.invoicesService.listCustomers(this.requireTenant(tenantId), search);
  }

  @Post('customers')
  @Permissions('agreement:create')
  createCustomer(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: { id: string },
    @Body() dto: UpsertInvoiceCustomerDto,
  ) {
    return this.invoicesService.createCustomer(this.requireTenant(tenantId), user, dto);
  }

  @Patch('customers/:customerId')
  @Permissions('agreement:update')
  updateCustomer(
    @CurrentTenant() tenantId: string | null,
    @Param('customerId') customerId: string,
    @Body() dto: UpsertInvoiceCustomerDto,
  ) {
    return this.invoicesService.updateCustomer(this.requireTenant(tenantId), customerId, dto);
  }

  @Delete('customers/:customerId')
  @Permissions('agreement:update')
  deleteCustomer(
    @CurrentTenant() tenantId: string | null,
    @Param('customerId') customerId: string,
  ) {
    return this.invoicesService.deleteCustomer(this.requireTenant(tenantId), customerId);
  }

  // --- GST SUMMARY ---

  @Get('reports/gst-summary')
  @Permissions('agreement:read')
  getGstSummary(@CurrentTenant() tenantId: string | null) {
    return this.invoicesService.getGstSummary(this.requireTenant(tenantId));
  }

  // --- PUBLIC SHARED INVOICE ---

  @Public()
  @SkipSubscription()
  @Get('public/:token')
  getPublicSharedInvoice(@Param('token') token: string) {
    return this.invoicesService.getPublicSharedInvoice(token);
  }

  @Public()
  @SkipSubscription()
  @Get('public/:token/pdf')
  async downloadPublicSharedInvoicePdf(@Param('token') token: string, @Res() res: Response) {
    const file = await this.invoicesService.getPublicSharedInvoicePdf(token);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
    return res.send(file.buffer);
  }

  // --- BUSINESS INVOICES & PAYMENT RECEIPTS ---

  @Get()
  @Permissions('agreement:read')
  listInvoices(
    @CurrentTenant() tenantId: string | null,
    @Query('kind') kind?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.invoicesService.listInvoices(this.requireTenant(tenantId), { kind, status, search });
  }

  @Post()
  @Permissions('agreement:create')
  createInvoice(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: { id: string },
    @Body() dto: CreateBusinessInvoiceDto,
  ) {
    return this.invoicesService.createInvoice(this.requireTenant(tenantId), user, dto);
  }

  @Get(':id')
  @Permissions('agreement:read')
  getInvoice(@CurrentTenant() tenantId: string | null, @Param('id') id: string) {
    return this.invoicesService.getInvoiceById(this.requireTenant(tenantId), id);
  }

  @Post(':id/finalize')
  @HttpCode(HttpStatus.OK)
  @Permissions('agreement:update')
  finalizeInvoice(@CurrentTenant() tenantId: string | null, @Param('id') id: string) {
    return this.invoicesService.finalizeInvoice(this.requireTenant(tenantId), id);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @Permissions('agreement:update')
  cancelInvoice(@CurrentTenant() tenantId: string | null, @Param('id') id: string) {
    return this.invoicesService.cancelInvoice(this.requireTenant(tenantId), id);
  }

  @Post(':id/credit-note')
  @Permissions('agreement:create')
  issueCreditNote(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
    @Body() body: { reason?: string },
  ) {
    return this.invoicesService.issueCreditNote(this.requireTenant(tenantId), user, id, body?.reason);
  }

  @Post(':id/payments')
  @Permissions('agreement:update')
  recordPayment(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
    @Body() dto: RecordInvoicePaymentDto,
  ) {
    return this.invoicesService.recordPayment(this.requireTenant(tenantId), user, id, dto);
  }

  @Get(':id/pdf')
  @Permissions('agreement:read')
  async downloadInvoicePdf(
    @CurrentTenant() tenantId: string | null,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const file = await this.invoicesService.generatePdfBuffer(this.requireTenant(tenantId), id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
    return res.send(file.buffer);
  }

  @Post(':id/share')
  @HttpCode(HttpStatus.OK)
  @Permissions('agreement:update')
  createShareLink(
    @CurrentTenant() tenantId: string | null,
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    return this.invoicesService.createShareLink(this.requireTenant(tenantId), id, this.resolveOrigin(req));
  }

  @Post(':id/share/revoke')
  @HttpCode(HttpStatus.OK)
  @Permissions('agreement:update')
  revokeShareLink(@CurrentTenant() tenantId: string | null, @Param('id') id: string) {
    return this.invoicesService.revokeShareLink(this.requireTenant(tenantId), id);
  }

  @Post(':id/share-email')
  @HttpCode(HttpStatus.OK)
  @Permissions('agreement:update')
  shareViaEmail(
    @CurrentTenant() tenantId: string | null,
    @Param('id') id: string,
    @Body() dto: ShareInvoiceEmailDto,
    @Req() req: Request,
  ) {
    return this.invoicesService.shareViaEmail(
      this.requireTenant(tenantId),
      id,
      dto,
      this.resolveOrigin(req),
    );
  }
}

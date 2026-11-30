import { Controller, Post, Get, Body, Query, Param, Req, Headers, UseGuards, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { PaymentsService } from './payments.service';
import { SimulateCheckoutDto } from './dto/simulate-checkout.dto';
import { AcknowledgeReceiptDto, CreateReceiptDto } from './dto/receipt.dto';
import {
  CheckoutStatusDto,
  InitiateCheckoutDto,
  InitiateTenantSubscriptionCheckoutDto,
  PaymentWebhookConfirmDto,
  TransitionCheckoutDto,
  VerifyRazorpayCheckoutDto,
  VerifyTenantRazorpayCheckoutDto,
} from './dto/checkout.dto';
import { CurrentTenant, CurrentUser, Permissions, Public } from '../common/decorators/auth.decorators';
import { AuthGuard } from '../common/guards/auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { PlatformOwnerGuard } from '../common/guards/platform-owner.guard';

@ApiTags('Payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @UseGuards(AuthGuard, PlatformOwnerGuard)
  @Post('simulate-checkout')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Simulate checkout payment in non-production environments (Platform Owner only)' })
  @ApiResponse({ status: 200, description: 'Payment verified and subscription activated' })
  async simulateCheckout(@Body() dto: SimulateCheckoutDto) {
    return this.paymentsService.simulateCheckout(dto);
  }

  @UseGuards(AuthGuard)
  @Get('invoices')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get payment invoices for the active tenant' })
  @ApiResponse({ status: 200, description: 'List of company invoices' })
  async getInvoices(@CurrentTenant() tenantId: string | null) {
    return this.paymentsService.getInvoices(tenantId || '');
  }

  @UseGuards(AuthGuard)
  @Get('history')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get tenant-scoped payment transaction history' })
  @ApiResponse({ status: 200, description: 'Paginated payment history for the active tenant' })
  async getPaymentHistory(
    @CurrentTenant() tenantId: string | null,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const parsedPage = Math.max(1, Number.parseInt(page || '1', 10) || 1);
    const parsedLimit = Math.min(100, Math.max(1, Number.parseInt(limit || '20', 10) || 20));
    return this.paymentsService.getPaymentHistory(tenantId || '', parsedPage, parsedLimit);
  }

  @UseGuards(AuthGuard, PermissionsGuard)
  @Permissions('receipt:read')
  @Get('receipts')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List tenant payment receipts' })
  async listReceipts(@CurrentTenant() tenantId: string | null) {
    return this.paymentsService.listReceipts(tenantId || '');
  }

  @UseGuards(AuthGuard, PermissionsGuard)
  @Permissions('receipt:issue')
  @Post('receipts')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a pending or issued payment receipt' })
  async createReceipt(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: { id: string; email?: string; fullName?: string; role?: string },
    @Body() dto: CreateReceiptDto,
  ) {
    return this.paymentsService.createReceipt(tenantId || '', user, dto);
  }

  @UseGuards(AuthGuard, PermissionsGuard)
  @Permissions('receipt:issue')
  @Post('receipts/:id/acknowledge')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Acknowledge a pending payment receipt and issue official voucher' })
  async acknowledgeReceipt(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: { id: string; email?: string; fullName?: string; role?: string },
    @Param('id') id: string,
    @Body() dto: AcknowledgeReceiptDto,
  ) {
    return this.paymentsService.acknowledgeReceipt(tenantId || '', id, user, dto);
  }

  @Public()
  @Post('checkout/initiate')
  @ApiOperation({ summary: 'Public self-serve checkout initiation for verified company registrations' })
  async initiateCheckout(@Body() dto: InitiateCheckoutDto, @Req() req: Request) {
    const ip = req.ip || 'unknown';
    return this.paymentsService.initiateRegistrationCheckout(dto, ip);
  }

  @Public()
  @Post('checkout/status')
  @ApiOperation({ summary: 'Check checkout payment status for an owned registration' })
  async getCheckoutStatus(@Body() dto: CheckoutStatusDto) {
    return this.paymentsService.getCheckoutStatus(dto);
  }

  @Public()
  @Post('checkout/:checkoutReference/transition')
  @ApiOperation({ summary: 'Cancel or mark checkout processing/failed for an owned registration' })
  async transitionCheckout(
    @Param('checkoutReference') checkoutReference: string,
    @Body() dto: TransitionCheckoutDto,
  ) {
    return this.paymentsService.transitionCheckoutState(checkoutReference, dto);
  }

  @Public()
  @Post('webhook/confirm')
  @ApiOperation({ summary: 'Signed payment gateway webhook confirmation' })
  async confirmWebhook(
    @Body() dto: PaymentWebhookConfirmDto,
    @Req() req: Request,
    @Headers('x-gsign-signature') signature?: string,
  ) {
    const rawBody = (req as any).rawBody ? (req as any).rawBody.toString('utf8') : JSON.stringify(dto);
    return this.paymentsService.handleVerifiedWebhook(dto, rawBody, signature);
  }

  @Public()
  @Post('razorpay/verify')
  @ApiOperation({ summary: 'Verify Razorpay Standard Checkout HMAC-SHA256 payment signature' })
  async verifyRazorpayCheckout(@Body() dto: VerifyRazorpayCheckoutDto, @Req() req: Request) {
    const ip = req.ip || 'unknown';
    return this.paymentsService.verifyRazorpayCheckout(dto, ip);
  }

  @Public()
  @Post('razorpay/webhook')
  @ApiOperation({ summary: 'Native Razorpay webhook receiver with raw-body x-razorpay-signature verification' })
  async handleRazorpayWebhook(
    @Req() req: Request,
    @Headers('x-razorpay-signature') signature?: string,
    @Headers('x-razorpay-event-id') eventId?: string,
  ) {
    const rawBody = (req as any).rawBody;
    if (!rawBody || (Buffer.isBuffer(rawBody) && rawBody.length === 0)) {
      throw new BadRequestException('Raw request body is required for Razorpay webhook verification.');
    }
    return this.paymentsService.handleRazorpayWebhook(rawBody, signature, eventId);
  }

  @UseGuards(AuthGuard, PlatformOwnerGuard)
  @Get('platform/checkouts')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Inspect self-serve checkout/payment records (Platform Owner only)' })
  async listPlatformCheckouts(@Query('status') status?: string) {
    return this.paymentsService.listPlatformCheckouts(status);
  }

  @UseGuards(AuthGuard)
  @Post('subscription/checkout')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Initiate Razorpay renewal or plan upgrade checkout for an authenticated tenant' })
  async initiateTenantSubscriptionCheckout(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: { id: string; email?: string; role?: string },
    @Body() dto: InitiateTenantSubscriptionCheckoutDto,
    @Req() req: Request,
  ) {
    return this.paymentsService.initiateTenantSubscriptionCheckout(tenantId, user, dto, req.ip || 'unknown');
  }

  @UseGuards(AuthGuard)
  @Post('subscription/razorpay/verify')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify Razorpay renewal or upgrade payment and activate subscription' })
  async verifyTenantRazorpayCheckout(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: { id: string; email?: string; role?: string },
    @Body() dto: VerifyTenantRazorpayCheckoutDto,
    @Req() req: Request,
  ) {
    return this.paymentsService.verifyTenantRazorpayCheckout(tenantId, user, dto, req.ip || 'unknown');
  }
}

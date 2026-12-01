import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentTenant, CurrentUser, Public } from '../common/decorators/auth.decorators';
import { AuthGuard } from '../common/guards/auth.guard';
import { PlatformOwnerGuard } from '../common/guards/platform-owner.guard';
import { CreditsService } from './credits.service';

@ApiTags('Document Credits')
@Controller('credits')
export class CreditsController {
  constructor(private readonly creditsService: CreditsService) {}

  private requireTenant(tenantId: string | null): string {
    if (!tenantId) {
      throw new BadRequestException('Workspace tenant context is required for document credits.');
    }
    return tenantId;
  }

  @Public()
  @Get('packages')
  @ApiOperation({ summary: 'List pay-as-you-go document credit packages with 18% GST pricing breakdown' })
  getPackages() {
    return this.creditsService.getCatalog();
  }

  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @Get('wallet')
  @ApiOperation({ summary: 'Get tenant document credit wallet, purchase history, and ledger' })
  async getWallet(@CurrentTenant() tenantId: string | null) {
    return this.creditsService.getWalletSummary(this.requireTenant(tenantId));
  }

  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @Post('checkout/initiate')
  @ApiOperation({ summary: 'Initiate a Razorpay one-time checkout order for document credits' })
  async initiateCheckout(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: { id?: string; email?: string } | null,
    @Body() body: { package_code: string },
  ) {
    return this.creditsService.initiateCheckout(
      this.requireTenant(tenantId),
      user?.id || null,
      body,
      user?.email || null,
    );
  }

  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @Post('checkout/verify')
  @ApiOperation({ summary: 'Verify Razorpay one-time checkout and allocate document credits' })
  async verifyCheckout(
    @CurrentTenant() tenantId: string | null,
    @CurrentUser() user: { id?: string } | null,
    @Body()
    body: {
      checkout_reference?: string;
      razorpay_order_id: string;
      razorpay_payment_id: string;
      razorpay_signature: string;
    },
  ) {
    return this.creditsService.verifyCheckout(
      this.requireTenant(tenantId),
      user?.id || null,
      body,
    );
  }

  @UseGuards(AuthGuard, PlatformOwnerGuard)
  @ApiBearerAuth()
  @Get('admin/summary')
  @ApiOperation({ summary: 'Platform Owner summary of all pay-as-you-go document credit purchases and usage' })
  async getAdminSummary() {
    return this.creditsService.getAdminSummary();
  }
}

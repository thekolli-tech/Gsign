import {
  BadRequestException,
  Controller,
  Get,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { CurrentTenant, RequireFeature } from '../common/decorators/auth.decorators';
import { AuthGuard } from '../common/guards/auth.guard';
import { PlatformOwnerGuard } from '../common/guards/platform-owner.guard';
import { SubscriptionGuard } from '../common/guards/subscription.guard';
import {
  ReportGranularity,
  ReportsService,
  ReportType,
} from './reports.service';

@ApiTags('Reports & Analytics')
@ApiBearerAuth()
@Controller('reports')
@UseGuards(AuthGuard)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  private requireTenant(tenantId: string | null): string {
    if (!tenantId) {
      throw new BadRequestException('Workspace tenant context is required for reports.');
    }
    return tenantId;
  }

  @UseGuards(SubscriptionGuard)
  @RequireFeature('reports')
  @Get('dashboard')
  @ApiOperation({ summary: 'Get tenant Reports & Analytics dashboard KPIs, trends, usage, and team activity' })
  async getDashboard(
    @CurrentTenant() tenantId: string | null,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('status') status?: string,
    @Query('teamMemberId') teamMemberId?: string,
    @Query('search') search?: string,
    @Query('granularity') granularity?: ReportGranularity,
  ) {
    return this.reportsService.getTenantDashboard(this.requireTenant(tenantId), {
      fromDate,
      toDate,
      status,
      teamMemberId,
      search,
      granularity,
    });
  }

  @UseGuards(SubscriptionGuard)
  @RequireFeature('reports')
  @Get('advanced')
  @ApiOperation({ summary: 'Get filtered advanced report table (agreements, recipients, team, usage, payments, audit)' })
  async getAdvanced(
    @CurrentTenant() tenantId: string | null,
    @Query('reportType') reportType?: ReportType,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('status') status?: string,
    @Query('teamMemberId') teamMemberId?: string,
    @Query('search') search?: string,
  ) {
    return this.reportsService.getAdvancedReport(this.requireTenant(tenantId), {
      reportType,
      fromDate,
      toDate,
      status,
      teamMemberId,
      search,
    });
  }

  @UseGuards(SubscriptionGuard)
  @RequireFeature('reports')
  @Get('export')
  @ApiOperation({ summary: 'Export filtered report as CSV, Excel (.xlsx), or PDF' })
  async exportReport(
    @CurrentTenant() tenantId: string | null,
    @Res() res: Response,
    @Query('format') format: 'csv' | 'xlsx' | 'pdf' = 'csv',
    @Query('reportType') reportType?: ReportType,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('status') status?: string,
    @Query('teamMemberId') teamMemberId?: string,
    @Query('search') search?: string,
  ) {
    const cleanFormat =
      format === 'xlsx' || format === 'pdf' || format === 'csv' ? format : 'csv';
    const file = await this.reportsService.exportReport(
      this.requireTenant(tenantId),
      cleanFormat,
      { reportType, fromDate, toDate, status, teamMemberId, search },
    );
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(file.buffer);
  }

  @UseGuards(PlatformOwnerGuard)
  @Get('platform')
  @ApiOperation({ summary: 'Platform Owner global cross-tenant analytics & revenue summary' })
  async getPlatformReport(
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.reportsService.getPlatformOwnerReport({ fromDate, toDate });
  }
}

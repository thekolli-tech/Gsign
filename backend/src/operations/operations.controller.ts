import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { AuthGuard } from '../common/guards/auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { SubscriptionGuard } from '../common/guards/subscription.guard';
import { CurrentTenant, CurrentUser, Permissions } from '../common/decorators/auth.decorators';
import { OperationsService } from './operations.service';

@ApiTags('Operations & Internal Notes')
@ApiBearerAuth()
@UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
@Controller('operations')
export class OperationsController {
  constructor(private readonly operationsService: OperationsService) {}

  @Get('dashboard')
  @Permissions('agreement:read')
  async getDashboard(
    @CurrentTenant() tenantId: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.operationsService.getDashboard(tenantId, { fromDate, toDate });
  }

  @Get('export/csv')
  @Permissions('agreement:read')
  async exportCsv(@CurrentTenant() tenantId: string, @Res() res: Response) {
    const csv = await this.operationsService.exportTasksCsv(tenantId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="gsign-operational-tasks.csv"');
    return res.send(csv);
  }

  @Get('tasks')
  @Permissions('agreement:read')
  async listTasks(
    @CurrentTenant() tenantId: string,
    @Query('status') status?: string,
    @Query('category') category?: string,
    @Query('priority') priority?: string,
    @Query('overdueOnly') overdueOnly?: string,
    @Query('employeeId') employeeId?: string,
  ) {
    return this.operationsService.listTasks(tenantId, {
      status,
      category,
      priority,
      overdueOnly: overdueOnly === 'true' || overdueOnly === '1',
      employeeId,
    });
  }

  @Post('tasks')
  @Permissions('agreement:create')
  async createTask(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.operationsService.createTask(tenantId, user, body, req.ip);
  }

  @Patch('tasks/:id')
  @Permissions('agreement:update')
  async updateTask(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.operationsService.updateTask(tenantId, user, id, body, req.ip);
  }

  @Get('notes')
  @Permissions('agreement:read')
  async listNotes(
    @CurrentTenant() tenantId: string,
    @Query('target_type') targetType?: string,
    @Query('target_id') targetId?: string,
    @Query('note_kind') noteKind?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.operationsService.listNotes(tenantId, {
      target_type: targetType,
      target_id: targetId,
      note_kind: noteKind,
      status,
      search,
    });
  }

  @Post('notes')
  @Permissions('agreement:create')
  async createNote(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.operationsService.createNote(tenantId, user, body, req.ip);
  }

  @Patch('notes/:id')
  @Permissions('agreement:update')
  async updateNote(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.operationsService.updateNote(tenantId, user, id, body, req.ip);
  }
}

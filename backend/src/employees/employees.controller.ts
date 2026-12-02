import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '../common/guards/auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { SubscriptionGuard } from '../common/guards/subscription.guard';
import { CurrentTenant, CurrentUser, Permissions } from '../common/decorators/auth.decorators';
import { CreateEmployeeDto, EmployeesService } from './employees.service';

@ApiTags('Employees')
@ApiBearerAuth()
@UseGuards(AuthGuard, SubscriptionGuard, PermissionsGuard)
@Controller('employees')
export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) {}

  @Get('settings')
  @Permissions('agreement:read')
  async getSettings(@CurrentTenant() tenantId: string) {
    return this.employeesService.getTenantSettings(tenantId);
  }

  @Patch('settings')
  @Permissions('team:manage')
  async updateSettings(
    @CurrentTenant() tenantId: string,
    @Body() body: { auto_create_employee_on_offer_sign: boolean },
  ) {
    return this.employeesService.updateTenantSettings(
      tenantId,
      Boolean(body?.auto_create_employee_on_offer_sign),
    );
  }

  @Get()
  @Permissions('agreement:read')
  async listEmployees(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Req() req: any,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('department') department?: string,
    @Query('sort') sort?: string,
    @Query('includeArchived') includeArchived?: string,
  ) {
    return this.employeesService.listEmployees(
      tenantId,
      user,
      req?.session?.permissions || [],
      {
        search,
        status,
        department,
        sort,
        includeArchived: includeArchived === 'true' || includeArchived === '1',
      },
    );
  }

  @Get(':id')
  @Permissions('agreement:read')
  async getEmployee(
    @CurrentTenant() tenantId: string,
    @Param('id') id: string,
    @CurrentUser() user: any,
    @Req() req: any,
  ) {
    return this.employeesService.getEmployee(
      tenantId,
      id,
      user,
      req?.session?.permissions || [],
    );
  }

  @Post()
  @Permissions('team:manage')
  async createEmployee(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Body() dto: CreateEmployeeDto,
    @Req() req: any,
  ) {
    return this.employeesService.createEmployee(tenantId, user, dto, req.ip);
  }

  @Post('from-offer/:agreementId')
  @Permissions('team:manage')
  async createFromOffer(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Param('agreementId') agreementId: string,
    @Req() req: any,
  ) {
    return this.employeesService.createFromOfferLetter(tenantId, user, agreementId, req.ip);
  }

  @Patch(':id')
  @Permissions('team:manage')
  async updateEmployee(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: Partial<CreateEmployeeDto>,
    @Req() req: any,
  ) {
    return this.employeesService.updateEmployee(tenantId, user, id, dto, req.ip);
  }

  @Post(':id/archive')
  @Permissions('team:manage')
  async archiveEmployee(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.employeesService.archiveEmployee(tenantId, user, id, req.ip);
  }
}

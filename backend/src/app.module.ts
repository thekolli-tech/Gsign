import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './database/database.module';
import { RedisModule } from './redis/redis.module';
import { NotificationsModule } from './notifications/notifications.module';
import { HealthModule } from './health/health.module';
import { AuthModule } from './auth/auth.module';
import { TenantsModule } from './tenants/tenants.module';
import { UsersModule } from './users/users.module';
import { RolesModule } from './roles/roles.module';
import { SubscriptionsModule } from './subscriptions/subscriptions.module';
import { PaymentsModule } from './payments/payments.module';
import { AgreementsModule } from './agreements/agreements.module';
import { TemplatesModule } from './templates/templates.module';
import { SigningModule } from './signing/signing.module';
import { DocumentsModule } from './documents/documents.module';
import { AiModule } from './ai/ai.module';
import { WebhooksModule } from './webhooks/webhooks.module';
import { PendingWorkModule } from './pending-work/pending-work.module';
import { CreditsModule } from './credits/credits.module';
import { InterviewFormsModule } from './interview-forms/interview-forms.module';
import { ReportsModule } from './reports/reports.module';
import { SupportDeskModule } from './support-desk/support-desk.module';
import { EmployeesModule } from './employees/employees.module';
import { VaultModule } from './vault/vault.module';
import { OnboardingModule } from './onboarding/onboarding.module';
import { OperationsModule } from './operations/operations.module';
import { InvoicesModule } from './invoices/invoices.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../.env'],
    }),
    DatabaseModule,
    RedisModule,
    NotificationsModule,
    HealthModule,
    AuthModule,
    TenantsModule,
    UsersModule,
    RolesModule,
    SubscriptionsModule,
    PaymentsModule,
    AgreementsModule,
    TemplatesModule,
    SigningModule,
    DocumentsModule,
    AiModule,
    WebhooksModule,
    PendingWorkModule,
    CreditsModule,
    InterviewFormsModule,
    ReportsModule,
    SupportDeskModule,
    EmployeesModule,
    VaultModule,
    OnboardingModule,
    OperationsModule,
    InvoicesModule,
  ],
})
export class AppModule {}

import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DocumentsModule } from '../documents/documents.module';
import { HealthController } from './health.controller';

@Module({
  imports: [AuthModule, DocumentsModule],
  controllers: [HealthController],
})
export class HealthModule {}

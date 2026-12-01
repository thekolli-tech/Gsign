import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { DocumentsModule } from '../documents/documents.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { InterviewFormsController } from './interview-forms.controller';
import { InterviewFormsService } from './interview-forms.service';

@Module({
  imports: [DatabaseModule, AuthModule, DocumentsModule, NotificationsModule],
  controllers: [InterviewFormsController],
  providers: [InterviewFormsService],
  exports: [InterviewFormsService],
})
export class InterviewFormsModule {}

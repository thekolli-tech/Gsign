import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DocumentsModule } from '../documents/documents.module';
import { SupportDeskController } from './support-desk.controller';
import { SupportDeskService } from './support-desk.service';

@Module({
  imports: [AuthModule, DocumentsModule],
  controllers: [SupportDeskController],
  providers: [SupportDeskService],
  exports: [SupportDeskService],
})
export class SupportDeskModule {}

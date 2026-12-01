import { Global, Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PendingWorkController } from './pending-work.controller';
import { PendingWorkService } from './pending-work.service';

@Global()
@Module({
  imports: [DatabaseModule, NotificationsModule],
  controllers: [PendingWorkController],
  providers: [PendingWorkService],
  exports: [PendingWorkService],
})
export class PendingWorkModule {}

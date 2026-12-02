import { forwardRef, Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PendingWorkController } from './pending-work.controller';
import { PendingWorkService } from './pending-work.service';

@Global()
@Module({
  imports: [DatabaseModule, NotificationsModule, forwardRef(() => AuthModule)],
  controllers: [PendingWorkController],
  providers: [PendingWorkService],
  exports: [PendingWorkService],
})
export class PendingWorkModule {}

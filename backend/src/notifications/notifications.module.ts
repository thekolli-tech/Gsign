import { forwardRef, Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { RedisModule } from '../redis/redis.module';
import { EmailService } from './email.service';
import { NotificationsController } from './notifications.controller';

@Global()
@Module({
  imports: [DatabaseModule, RedisModule, forwardRef(() => AuthModule)],
  controllers: [NotificationsController],
  providers: [EmailService],
  exports: [EmailService],
})
export class NotificationsModule {}

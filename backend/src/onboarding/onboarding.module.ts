import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { VaultModule } from '../vault/vault.module';
import { OnboardingController } from './onboarding.controller';
import { OnboardingService } from './onboarding.service';

@Module({
  imports: [AuthModule, VaultModule],
  controllers: [OnboardingController],
  providers: [OnboardingService],
  exports: [OnboardingService],
})
export class OnboardingModule {}

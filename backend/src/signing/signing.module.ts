import { forwardRef, Module } from '@nestjs/common';
import { AgreementsModule } from '../agreements/agreements.module';
import { AuthModule } from '../auth/auth.module';
import { DocumentsModule } from '../documents/documents.module';
import { TenantsModule } from '../tenants/tenants.module';
import { SigningController } from './signing.controller';
import { SigningService } from './signing.service';
import {
  ApprovedBiometricServiceAdapter,
  DedicatedFingerprintScannerAdapter,
  InMemoryTrustedCredentialStore,
  WebAuthnBiometricVerifier,
} from './biometric.provider';

@Module({
  imports: [AuthModule, forwardRef(() => AgreementsModule), DocumentsModule, TenantsModule],
  controllers: [SigningController],
  providers: [
    SigningService,
    WebAuthnBiometricVerifier,
    DedicatedFingerprintScannerAdapter,
    ApprovedBiometricServiceAdapter,
    InMemoryTrustedCredentialStore,
  ],
  exports: [SigningService],
})
export class SigningModule {}

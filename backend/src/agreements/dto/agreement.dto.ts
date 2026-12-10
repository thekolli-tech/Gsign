import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class OfferDetailsDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  candidate_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  designation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  salary_compensation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  probation_period?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  joining_date?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  employment_type?: string;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  work_location?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  reporting_manager?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  offer_validity_date?: string;
}

export const AGREEMENT_STATUSES = [
  'Draft',
  'Awaiting OTP',
  'Awaiting signature',
  'Partially signed',
  'Finalizing',
  'Completed',
  'Expired',
  'Rejected',
  'Cancelled',
] as const;

export type AgreementStatusValue = (typeof AGREEMENT_STATUSES)[number];

export class CreateAgreementDto {
  @ApiProperty({ example: 'Ravi Kumar' })
  @IsString()
  @IsNotEmpty()
  recipient_name: string;

  @ApiProperty({ example: 'ravi.kumar@company.com' })
  @IsEmail()
  recipient_email: string;

  @ApiPropertyOptional({ example: '+91 98765 44821' })
  @IsString()
  @IsOptional()
  recipient_phone?: string;

  @ApiProperty({ example: 'Offer Letter' })
  @IsString()
  @IsNotEmpty()
  template_type: string;

  @ApiProperty({ example: 'HR' })
  @IsString()
  @IsNotEmpty()
  department: string;

  @ApiPropertyOptional({ example: 50000 })
  @IsNumber()
  @Min(0)
  @IsOptional()
  fee_amount?: number;

  @ApiPropertyOptional({ example: '12 months' })
  @IsString()
  @IsOptional()
  period?: string;

  @ApiProperty({ example: 'Agreement terms and conditions...' })
  @IsString()
  @IsNotEmpty()
  content: string;

  @ApiPropertyOptional({ enum: ['basic_drawn', 'otp_verified', 'aadhaar_esign', 'dsc'] })
  @IsString()
  @IsIn(['basic_drawn', 'otp_verified', 'aadhaar_esign', 'dsc'])
  @IsOptional()
  sign_method?: string;

  @ApiPropertyOptional({ enum: ['Draft', 'Awaiting OTP', 'Awaiting signature'] })
  @IsString()
  @IsIn(['Draft', 'Awaiting OTP', 'Awaiting signature'])
  @IsOptional()
  initial_status?: 'Draft' | 'Awaiting OTP' | 'Awaiting signature';

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  witness_required?: boolean;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  witness_name?: string;

  @ApiPropertyOptional({ type: [Object] })
  @IsArray()
  @IsOptional()
  fields?: any[];

  @ApiPropertyOptional({ type: OfferDetailsDto })
  @ValidateNested()
  @Type(() => OfferDetailsDto)
  @IsOptional()
  offer_details?: OfferDetailsDto;

  @ApiPropertyOptional({ description: 'When true, caller will invoke /signing/requests separately (e.g. multi-recipient modal)' })
  @IsBoolean()
  @IsOptional()
  defer_signing_request?: boolean;
}

export class UpdateAgreementDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  recipient_name?: string;

  @ApiPropertyOptional()
  @IsEmail()
  @IsOptional()
  recipient_email?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  recipient_phone?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  template_type?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  department?: string;

  @ApiPropertyOptional()
  @IsNumber()
  @Min(0)
  @IsOptional()
  fee_amount?: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  period?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  content?: string;

  @ApiPropertyOptional({ enum: ['basic_drawn', 'otp_verified', 'aadhaar_esign', 'dsc'] })
  @IsString()
  @IsIn(['basic_drawn', 'otp_verified', 'aadhaar_esign', 'dsc'])
  @IsOptional()
  sign_method?: string;

  @ApiPropertyOptional({ type: OfferDetailsDto })
  @ValidateNested()
  @Type(() => OfferDetailsDto)
  @IsOptional()
  offer_details?: OfferDetailsDto;

  @ApiPropertyOptional({ description: 'When true, caller will invoke /signing/requests separately (e.g. multi-recipient modal)' })
  @IsBoolean()
  @IsOptional()
  defer_signing_request?: boolean;
}

export class TransitionAgreementDto {
  @ApiProperty({ enum: AGREEMENT_STATUSES })
  @IsString()
  @IsIn(AGREEMENT_STATUSES)
  status: AgreementStatusValue;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  reason?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  signature_data_url?: string;
}

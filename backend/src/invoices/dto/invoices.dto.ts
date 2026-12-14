import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class UpsertInvoiceCustomerDto {
  @IsString()
  @MaxLength(255)
  name!: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  billing_address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  gstin?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  state_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  state_code?: string;
}

export class InvoiceLineItemDto {
  @IsString()
  @MaxLength(500)
  description!: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  hsn_sac_code?: string;

  @IsNumber()
  @Min(0.01)
  quantity!: number;

  @IsNumber()
  @Min(0)
  unit_price!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  discount_amount?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  gst_rate!: number;
}

export class BankDetailsDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  account_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  account_number?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  ifsc_code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  bank_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  upi_id?: string;
}

export class CreateBusinessInvoiceDto {
  @IsIn(['GST_TAX_INVOICE', 'CREDIT_NOTE', 'PAYMENT_RECEIPT'])
  invoice_kind!: 'GST_TAX_INVOICE' | 'CREDIT_NOTE' | 'PAYMENT_RECEIPT';

  @IsOptional()
  @IsBoolean()
  issue_immediately?: boolean;

  @IsOptional()
  @IsString()
  customer_id?: string;

  @IsOptional()
  @IsString()
  agreement_id?: string;

  @IsOptional()
  @IsString()
  related_invoice_id?: string;

  @IsString()
  @MaxLength(255)
  seller_name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  seller_address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  seller_gstin?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  seller_state_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  seller_state_code?: string;

  @IsString()
  @MaxLength(255)
  customer_name!: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  customer_email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  customer_address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  customer_gstin?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  place_of_supply?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  customer_state_code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  invoice_date?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  due_date?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InvoiceLineItemDto)
  line_items!: InvoiceLineItemDto[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  invoice_discount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  additional_charges?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => BankDetailsDto)
  bank_details?: BankDetailsDto;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  terms_and_conditions?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  authorized_signatory_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1500)
  notes?: string;

  // Payment Receipt specific fields
  @IsOptional()
  @IsString()
  @MaxLength(128)
  payment_reference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  payment_method?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  transaction_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  payment_date?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  razorpay_payment_id?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  amount_paid?: number;
}

export class RecordInvoicePaymentDto {
  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsString()
  @MaxLength(64)
  payment_method!: string;

  @IsString()
  @MaxLength(128)
  payment_reference!: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  transaction_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  razorpay_payment_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  payment_date?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class ShareInvoiceEmailDto {
  @IsEmail()
  @MaxLength(255)
  recipient_email!: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  recipient_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  message?: string;
}

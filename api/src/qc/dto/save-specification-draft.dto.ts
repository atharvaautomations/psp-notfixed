import { IsInt, IsOptional, IsNumber, IsString, IsBoolean, ValidateNested, IsArray } from 'class-validator';
import { Type } from 'class-transformer';

export class QcSpecificationDraftParameterDto {
  @IsInt()
  batchSpecificationParameterId!: number;

  @IsOptional()
  @IsString()
  testMethod?: string;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @IsNumber()
  targetValue?: number | null;

  @IsOptional()
  @IsNumber()
  tolerance?: number | null;

  @IsOptional()
  @IsString()
  toleranceType?: string | null;

  @IsOptional()
  @IsString()
  specificationText?: string | null;

  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;
}

export class SaveQcSpecificationDraftDto {
  @IsInt()
  finalBatchId!: number;

  @ValidateNested({ each: true })
  @Type(() => QcSpecificationDraftParameterDto)
  @IsArray()
  parameters!: QcSpecificationDraftParameterDto[];
}
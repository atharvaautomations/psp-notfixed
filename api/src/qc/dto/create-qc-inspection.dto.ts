import { IsInt, IsOptional, IsNumber, IsEnum, IsString, IsBoolean, ValidateNested, IsArray } from 'class-validator';
import { Type } from 'class-transformer';
import { QcParameterResult } from '@prisma/client';

export class QcInspectionFileInputDto {
  @IsString()
  fileName!: string;

  @IsString()
  filePath!: string;

  @IsOptional()
  @IsInt()
  fileSize?: number;

  @IsOptional()
  @IsString()
  mimeType?: string;
}

export class QcInspectionParameterInputDto {
  @IsInt()
  batchSpecificationParameterId!: number;

  @IsOptional()
  @IsString()
  actualValue?: string;

  @IsOptional()
  @IsEnum(QcParameterResult)
  result?: QcParameterResult;

  @IsOptional()
  @IsString()
  observations?: string;

  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @IsOptional()
  @IsString()
  testMethod?: string;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @IsString()
  specificationText?: string | null;

  @IsOptional()
  @IsNumber()
  targetValue?: number;

  @IsOptional()
  @IsNumber()
  tolerance?: number;

  @IsOptional()
  @IsString()
  toleranceType?: string | null;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => QcInspectionFileInputDto)
  @IsArray()
  files?: QcInspectionFileInputDto[];
}

export class CorrectiveActionInputDto {
  @IsString()
  stage!: string;

  @IsString()
  deviation!: string;

  @IsString()
  reason!: string;

  @IsString()
  actionTaken!: string;

  @IsString()
  approvedBy!: string;

  @IsOptional()
  @IsString()
  dateTime?: string;
}

export class CreateQcInspectionDto {
  @IsInt()
  finalBatchId!: number;

  @ValidateNested({ each: true })
  @Type(() => QcInspectionParameterInputDto)
  @IsArray()
  parameters!: QcInspectionParameterInputDto[];

  @IsOptional()
  @IsString()
  remarks?: string;

  @IsOptional()
  @IsInt()
  inspectionId?: number;

  @IsOptional()
  @IsString()
  inspectedByName?: string;

  @IsOptional()
  @IsString()
  approvedByName?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => CorrectiveActionInputDto)
  correctiveAction?: CorrectiveActionInputDto;
}
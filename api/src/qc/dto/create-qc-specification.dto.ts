import { IsInt, IsNumber, IsOptional, ValidateNested, IsArray, IsString, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';
import { QcParameterResult } from '@prisma/client';

export class QcSpecificationParameterInputDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  testMethod?: string;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @IsNumber()
  targetValue?: number;

  @IsOptional()
  @IsNumber()
  tolerance?: number;

  @IsOptional()
  @IsString()
  toleranceType?: string;

  @IsOptional()
  @IsInt()
  displayOrder?: number;

  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  isDependentOnElongation?: boolean;
}

export class CreateQcSpecificationDto {
  @IsInt()
  recipeId!: number;

  @IsOptional()
  @IsNumber()
  hardness?: number;

  @IsOptional()
  @IsNumber()
  tensile?: number;

  @IsOptional()
  @IsNumber()
  elongation?: number;

  @IsOptional()
  @IsNumber()
  specificGravity?: number;

  @IsOptional()
  @IsNumber()
  compressionSet?: number;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => QcSpecificationParameterInputDto)
  @IsArray()
  parameters?: QcSpecificationParameterInputDto[];
}

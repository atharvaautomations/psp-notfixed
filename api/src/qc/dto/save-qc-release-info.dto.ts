import { IsInt, IsString } from 'class-validator';

export class SaveQcReleaseInfoDto {
  @IsInt()
  finalBatchId!: number;

  @IsString()
  releasedBy!: string;

  @IsString()
  approvedBy!: string;

  @IsString()
  supervisorName!: string;
}

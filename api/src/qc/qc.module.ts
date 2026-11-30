import { Module } from '@nestjs/common';
import { QcController } from './qc.controller';
import { QcService } from './qc.service';
import { PrismaService } from '../prisma/prisma.service';
import { SystemConfigModule } from '../system-config/system-config.module';

@Module({
  controllers: [QcController],
  providers: [QcService, PrismaService],
  imports: [SystemConfigModule],
})
export class QcModule {}
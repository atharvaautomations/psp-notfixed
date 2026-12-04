import { Module } from '@nestjs/common';

import { SystemConfigController } from './system-config.controller';
import { PlcConfigController } from './plc-config.controller';
import { SystemConfigService } from './system-config.service';

@Module({
  controllers: [SystemConfigController, PlcConfigController],
  providers: [SystemConfigService],
  exports: [SystemConfigService],
})
export class SystemConfigModule {}

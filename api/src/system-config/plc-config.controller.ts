import { Controller, Get } from '@nestjs/common';

import { SystemConfigService } from './system-config.service';

/**
 * Read-only endpoint consumed by the PLC service so it connects to the
 * addresses an operator configured on the System Configuration page instead of
 * an address hard-coded in the service.
 *
 * The PLC service runs without a user session, so this route is not JWT
 * guarded. It only returns host/port of the PLC rows.
 */
@Controller('device-config')
export class PlcConfigController {
  constructor(private readonly systemConfigService: SystemConfigService) {}

  @Get('plcs')
  getPlcs() {
    return this.systemConfigService.getPlcEndpoints();
  }
}

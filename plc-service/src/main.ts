import './env';

import express from 'express';
import { PlcService } from './services/plc.service';
import { ScannerService } from './services/scanner.service';
import { WeighingPlcService } from './services/weighing-plc.service';
import { WeighingListenerService } from './services/weighing-listner.service';
import { KneaderListenerService } from './services/kneader-listner.service';
import { KneaderPlcService } from './services/kneader-plc.service';
import { MixingListenerService } from './services/mixing-listner.service';
import { MixingPlcService } from './services/mixing-plc.service';
import { DeviceStatusService } from './services/device-status.service';
import { DeviceConfigService } from './services/device-config.service';

const host = process.env.HOST ?? '0.0.0.0';
const port = process.env.PORT ? Number(process.env.PORT) : 3002;

async function bootstrap() {
  const app = express();
  app.use(express.json());

  const deviceStatusService = new DeviceStatusService();

  const plcService = new PlcService();
  await plcService.start();

  // Follow the PLC addresses configured on the System Configuration page.
  const deviceConfigService = new DeviceConfigService(plcService);
  deviceConfigService.start();

  const weighingPlcService = new WeighingPlcService(plcService);

  const scannerService = new ScannerService(plcService, weighingPlcService);
  await scannerService.start();

  const weighingListener = new WeighingListenerService(
    plcService,
    weighingPlcService
  );
  weighingListener.start();

  const kneaderPlcService = new KneaderPlcService(plcService);
  const kneaderListener = new KneaderListenerService(
    plcService,
    kneaderPlcService
  );
  kneaderListener.start();

  const mixingPlcService = new MixingPlcService(plcService);
  const mixingListener = new MixingListenerService(
    plcService,
    mixingPlcService
  );
  mixingListener.start();

  // Health check
  app.get('/health', (req, res) => {
    res.send('PLC Service Running');
  });

  // Device Status
  app.get('/device-status', async (req, res) => {
    try {
      const devices = await deviceStatusService.getStatuses();

      res.json({
        success: true,
        checkedAt: new Date().toISOString(),
        devices,
      });
    } catch (err: any) {
      console.error('Device status check failed:', err);

      res.status(500).json({
        success: false,
        message: err.message || 'Failed to check devices',
      });
    }
  });

  // Read registers
  app.get('/plc/read', async (req, res) => {
    try {
      const data = await plcService.readRegisters(0, 10);
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Write register
  app.post('/plc/write', async (req, res) => {
    try {
      const { address, value } = req.body;
      const result = await plcService.writeRegister(address, value);
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  const server = app.listen(port, host, () => {
    console.log(`[ ready ] http://${host}:${port}`);
  });

  // Graceful shutdown for the Windows service: stop polling loops, close PLC
  // sockets and the HTTP listener so restarts never leave stale connections.
  let shuttingDown = false;

  const shutdown = (signal: string) => {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;

    console.log(`PLC service shutting down (${signal})...`);

    weighingListener.stop();
    kneaderListener.stop();
    mixingListener.stop();
    scannerService.stop();
    deviceConfigService.stop();

    server.close(() => {
      console.log('PLC HTTP server closed.');
    });

    plcService.stop();

    setTimeout(() => process.exit(0), 500).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error(err);
  process.exit(1);
});

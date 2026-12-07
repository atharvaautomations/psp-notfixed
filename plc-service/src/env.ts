import { config } from 'dotenv';

// Configuration lives outside the application folder on a Windows install.
// APP_ENV_FILE points at that file so the service does not depend on its
// working directory. This module must be the first import in main.ts.
config({ path: process.env.APP_ENV_FILE || '.env' });

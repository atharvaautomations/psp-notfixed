/*
 * Rubber MES Windows service host.
 *
 * One Windows service (RubberMES-App) runs this file. It starts the NestJS API
 * and the Next.js production server as child processes, restarts either one if
 * it crashes, and forwards their logs so a single WinSW log file tells the
 * whole story.
 *
 * Layout it expects (created by the release package):
 *   <app>\api\dist\main.js
 *   <app>\web\.next
 *   <app>\node_modules\...
 *   <config>\app.env  (APP_ENV_FILE, set by the installer)
 */
'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

const appDir = __dirname;
const envFile = process.env.APP_ENV_FILE || path.join(appDir, 'app.env');

// Load configuration from an explicit file so the service works regardless of
// its working directory.
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  require(path.join(appDir, 'node_modules', 'dotenv')).config({
    path: envFile,
  });
  console.log(`[host] configuration loaded from ${envFile}`);
} catch (error) {
  console.error(`[host] could not load configuration (${envFile}):`, error.message);
}

const API_PORT = Number(process.env.API_PORT || 3001);
const API_HOST = process.env.API_HOST || '127.0.0.1';
const WEB_PORT = Number(process.env.WEB_PORT || 3000);
const WEB_HOST = process.env.WEB_HOST || '0.0.0.0';
const DATA_DIR = process.env.DATA_DIR || path.join(appDir, '..', 'data');


fs.mkdirSync(DATA_DIR, { recursive: true });

const children = new Map();
let shuttingDown = false;

const baseEnv = {
  ...process.env,
  NODE_ENV: 'production',
  APP_ENV_FILE: envFile,
};

function pipeOutput(name, child) {
  const stdin = process.stdin;
  void stdin;

  child.stdout.on('data', (data) => {
    process.stdout.write(`[${name}] ${data}`);
  });

  child.stderr.on('data', (data) => {
    process.stderr.write(`[${name}] ${data}`);
  });
}

const definitions = {
  api: {
    name: 'api',
    command: process.execPath,
    args: [path.join(appDir, 'api', 'dist', 'main.js')],
    cwd: DATA_DIR,
    // The API is only reached through the Next.js proxy on the same machine.
    env: { PORT: String(API_PORT), HOST: API_HOST },
  },
  web: {
    name: 'web',
    command: process.execPath,
    args: [
      path.join(appDir, 'node_modules', 'next', 'dist', 'bin', 'next'),
      'start',
      path.join(appDir, 'web'),
      '--port',
      String(WEB_PORT),
      '--hostname',
      WEB_HOST,
    ],
    cwd: appDir,
    env: {
      PORT: String(WEB_PORT),
      HOSTNAME: WEB_HOST,
      // Rewrites build the proxy target from this at server start.
      API_INTERNAL_URL: `http://${API_HOST}:${API_PORT}`,
    },
  },
};

function startChild(key, attempt = 0) {
  const def = definitions[key];

  console.log(`[host] starting ${def.name} (attempt ${attempt + 1})`);

  const child = spawn(def.command, def.args, {
    cwd: def.cwd,
    env: { ...baseEnv, ...def.env },
    windowsHide: true,
  });

  children.set(key, child);
  pipeOutput(def.name, child);

  child.on('error', (error) => {
    console.error(`[host] ${def.name} failed to start:`, error.message);
  });

  child.on('exit', (code, signal) => {
    children.delete(key);

    if (shuttingDown) {
      console.log(`[host] ${def.name} stopped (code ${code}, signal ${signal})`);
      return;
    }

    const delay = Math.min(30000, 2000 * Math.pow(2, Math.min(attempt, 4)));

    console.error(
      `[host] ${def.name} exited (code ${code}, signal ${signal}); restarting in ${
        delay / 1000
      }s`
    );

    setTimeout(() => startChild(key, attempt + 1), delay);
  });

  return child;
}

function checkHttp(label, url, timeoutMs = 3000) {
  return new Promise((resolve) => {
    const request = http.get(url, (response) => {
      response.resume();
      resolve(true);
    });

    request.setTimeout(timeoutMs, () => {
      request.destroy();
      resolve(false);
    });

    request.on('error', () => resolve(false));
  });
}

async function waitForReady() {
  const deadline = Date.now() + 120000;

  while (Date.now() < deadline && !shuttingDown) {
    const apiReady = await checkHttp('api', `http://${API_HOST}:${API_PORT}/health`);
    const webReady = await checkHttp('web', `http://127.0.0.1:${WEB_PORT}/login`);

    if (apiReady && webReady) {
      console.log(
        `[host] ready: web on http://${WEB_HOST}:${WEB_PORT}, api on http://${API_HOST}:${API_PORT}`
      );
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, 2000));
  }

  if (!shuttingDown) {
    console.error('[host] services did not become ready within 120 seconds');
  }
}

function shutdown(signal) {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;

  console.log(`[host] shutting down (${signal})`);

  for (const [name, child] of children) {
    console.log(`[host] stopping ${name} (pid ${child.pid})`);

    try {
      child.kill();
    } catch (error) {
      console.error(`[host] failed to stop ${name}:`, error.message);
    }
  }

  setTimeout(() => process.exit(0), 1500);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('uncaughtException', (error) => {
  console.error('[host] uncaught exception:', error);
});

startChild('api');
startChild('web');
waitForReady();

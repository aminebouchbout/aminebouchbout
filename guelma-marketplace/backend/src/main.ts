import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { createApp } from './bootstrap';
import { loadConfig } from './common/config';

async function main() {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const config = loadConfig();
  const app = await createApp();
  await app.listen(config.port);
  console.log(`API démarrée sur le port ${config.port} (${config.env})`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

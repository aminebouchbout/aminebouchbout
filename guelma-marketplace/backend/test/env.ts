// Environnement des tests : base dédiée, secrets de test, stockage temporaire.
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const TEST_DB = process.env.TEST_DATABASE_URL ?? 'postgresql://postgres@localhost:5432/guelma_test';

export function applyTestEnv() {
  Object.assign(process.env, {
    NODE_ENV: 'test',
    DATABASE_URL: TEST_DB,
    JWT_ACCESS_SECRET: 'test-access-secret-0123456789abcdef0123',
    JWT_ADMIN_SECRET: 'test-admin-secret-0123456789abcdef012345',
    STORAGE_DIR: join(tmpdir(), `guelma-test-storage-${process.pid}`),
    PUBLIC_MEDIA_BASE_URL: 'http://localhost/media',
    CONTACT_DAILY_LIMIT: '5',
  });
}

import { execSync } from 'node:child_process';
import { TEST_DB } from './env';

// Applique les migrations à la base de test (les tests vident ensuite les tables).
export default function globalSetup() {
  execSync('npx prisma migrate deploy', {
    stdio: 'ignore',
    env: { ...process.env, DATABASE_URL: TEST_DB },
  });
}

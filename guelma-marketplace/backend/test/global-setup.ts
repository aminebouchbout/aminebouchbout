import { execSync } from 'node:child_process';
import { TEST_DB } from './env';

// Met le schéma de la base de test à jour avant la suite (les tests vident ensuite les tables).
export default function globalSetup() {
  execSync('npx prisma db push --skip-generate', {
    stdio: 'ignore',
    env: { ...process.env, DATABASE_URL: TEST_DB },
  });
}

// Lecture et validation de la configuration. L'application refuse de démarrer
// si un secret manque ou est trop court, pour éviter un déploiement non sécurisé.

function required(name: string, minLength = 1): string {
  const value = process.env[name];
  if (!value || value.length < minLength) {
    throw new Error(`Variable d'environnement manquante ou trop courte : ${name}`);
  }
  return value;
}

function int(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) throw new Error(`Valeur entière invalide pour ${name}`);
  return n;
}

export interface AppConfig {
  env: string;
  port: number;
  jwtAccessSecret: string;
  jwtAdminSecret: string;
  storageDir: string;
  publicMediaBaseUrl: string;
  corsOrigins: string[];
  listingTtlDays: number;
  contactDailyLimit: number;
  softDeleteRetentionDays: number;
}

let cached: AppConfig | undefined;

export function loadConfig(): AppConfig {
  if (cached) return cached;
  const env = process.env.NODE_ENV ?? 'development';
  cached = {
    env,
    port: int('PORT', 3000),
    jwtAccessSecret: required('JWT_ACCESS_SECRET', 32),
    jwtAdminSecret: required('JWT_ADMIN_SECRET', 32),
    storageDir: process.env.STORAGE_DIR ?? './storage',
    publicMediaBaseUrl: process.env.PUBLIC_MEDIA_BASE_URL ?? 'http://localhost:3000/media',
    corsOrigins: (process.env.CORS_ORIGINS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    listingTtlDays: int('LISTING_TTL_DAYS', 45),
    contactDailyLimit: int('CONTACT_DAILY_LIMIT', 50),
    softDeleteRetentionDays: int('SOFT_DELETE_RETENTION_DAYS', 30),
  };
  return cached;
}

export function resetConfigForTests(): void {
  cached = undefined;
}

// Crée un compte du panneau admin et affiche le secret 2FA à scanner une seule fois.
// Usage : npm run admin:create -- email@exemple.dz SUPER_ADMIN
// Le mot de passe est demandé via la variable ADMIN_PASSWORD (12 caractères minimum),
// pour qu'il n'apparaisse pas dans l'historique du terminal.
import { AdminRole, PrismaClient } from '@prisma/client';
import { existsSync } from 'node:fs';
import { generateTotpSecret, hashPassword } from '../src/common/crypto';

async function main() {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const [email, roleArg] = process.argv.slice(2);
  const password = process.env.ADMIN_PASSWORD ?? '';
  const role = (roleArg ?? 'MODERATOR') as AdminRole;
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) throw new Error('Email invalide');
  if (!Object.values(AdminRole).includes(role)) throw new Error('Rôle : SUPER_ADMIN ou MODERATOR');
  if (password.length < 12) throw new Error('ADMIN_PASSWORD doit contenir au moins 12 caractères');

  const prisma = new PrismaClient();
  const totpSecret = generateTotpSecret();
  await prisma.adminUser.create({
    data: { email: email.toLowerCase(), passwordHash: hashPassword(password), totpSecret, role },
  });
  await prisma.$disconnect();

  const label = encodeURIComponent(`Marketplace Guelma:${email}`);
  console.log(`Compte ${role} créé pour ${email}.`);
  console.log('Ajoutez ce secret dans votre application d’authentification (une seule fois) :');
  console.log(`  ${totpSecret}`);
  console.log(`  otpauth://totp/${label}?secret=${totpSecret}&issuer=Marketplace%20Guelma`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

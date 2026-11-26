import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import sharp from 'sharp';
import request from 'supertest';
import { applyTestEnv } from './env';

applyTestEnv();

// Importés après la configuration de l'environnement.
/* eslint-disable @typescript-eslint/no-require-imports */
const { createApp } = require('../src/bootstrap') as typeof import('../src/bootstrap');
const { resetConfigForTests } = require('../src/common/config') as typeof import('../src/common/config');
const { seed } = require('../prisma/seed') as typeof import('../prisma/seed');

export interface TestContext {
  app: INestApplication;
  http: ReturnType<typeof request>;
  prisma: PrismaClient;
}

export async function setup(): Promise<TestContext> {
  resetConfigForTests();
  const prisma = new PrismaClient();
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'`;
  const names = tables.map((t) => `"${t.tablename}"`).join(', ');
  if (names) await prisma.$executeRawUnsafe(`TRUNCATE ${names} RESTART IDENTITY CASCADE`);
  await seed(prisma);
  const app = await createApp();
  await app.init();
  return { app, http: request(app.getHttpServer()), prisma };
}

export async function teardown(ctx: TestContext) {
  await ctx.app.close();
  await ctx.prisma.$disconnect();
}

let phoneCounter = 500000000;

export interface TestUser {
  id: string;
  token: string;
  refreshToken: string;
  phone: string;
}

/** Inscription complète par OTP. */
export async function signup(ctx: TestContext, username: string): Promise<TestUser> {
  const phone = `0${++phoneCounter}`;
  const req = await ctx.http.post('/v1/auth/otp/request').send({ phone }).expect(200);
  const verify = await ctx.http
    .post('/v1/auth/otp/verify')
    .send({ phone, code: req.body.devCode })
    .expect(200);
  const reg = await ctx.http
    .post('/v1/auth/register')
    .send({
      registrationToken: verify.body.registrationToken,
      firstName: 'Amina',
      lastName: 'Benali',
      username,
    })
    .expect(201);
  return { id: reg.body.user.id, token: reg.body.accessToken, refreshToken: reg.body.refreshToken, phone };
}

export const auth = (u: TestUser) => ({ Authorization: `Bearer ${u.token}` });

export async function pngBuffer(): Promise<Buffer> {
  return sharp({ create: { width: 40, height: 30, channels: 3, background: '#cc8800' } })
    .png()
    .toBuffer();
}

export async function uploadImage(ctx: TestContext, u: TestUser): Promise<string> {
  const res = await ctx.http
    .post('/v1/uploads/images')
    .set(auth(u))
    .attach('file', await pngBuffer(), 'photo.png')
    .expect(201);
  return res.body.url;
}

export async function category(ctx: TestContext, slug: string): Promise<number> {
  return (await ctx.prisma.category.findUniqueOrThrow({ where: { slug } })).id;
}

export async function commune(ctx: TestContext, nameFr: string): Promise<number> {
  return (await ctx.prisma.commune.findUniqueOrThrow({ where: { nameFr } })).id;
}

import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';

/**
 * Allowed browser origins, from WEB_ORIGIN (comma-separated). `*` works as a wildcard inside a
 * host, e.g. `https://ats-tailor-web-*.vercel.app` for Vercel preview deployments.
 */
export function originMatcher(spec = process.env.WEB_ORIGIN ?? 'http://localhost:3000') {
  const patterns = spec
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean)
    .map((s) => new RegExp(`^${s.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[a-z0-9-]+')}$`, 'i'));
  return (origin: string | undefined) => !origin || patterns.some((re) => re.test(origin));
}

/** Builds the Nest app with the settings shared by local (main.ts) and Vercel (api/index.js). */
export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: process.env.VERCEL ? ['error', 'warn'] : undefined,
  });
  app.useBodyParser('json', { limit: '2mb' });
  const allowed = originMatcher();
  app.enableCors({
    origin: (origin, cb) => cb(null, allowed(origin)),
    exposedHeaders: ['Content-Disposition'],
  });
  return app;
}

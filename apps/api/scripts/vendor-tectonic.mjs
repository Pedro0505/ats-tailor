#!/usr/bin/env node
/**
 * Prepares PDF compilation for the Vercel function (runs during `npm run build:vercel`):
 *
 *   1. downloads a pinned, statically linked Tectonic for Linux into vendor/tectonic/;
 *   2. compiles the documents in scripts/warmup/ so Tectonic downloads every TeX package they
 *      use into vendor/tectonic-cache/.
 *
 * Both folders ship inside the function (vercel.json → includeFiles). At runtime the cache is
 * copied to /tmp, so common résumés compile offline in a few seconds.
 *
 * Linux only (Vercel builds and runs on Linux x64). Elsewhere it does nothing: local
 * development uses the Tectonic installed on the machine.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const VERSION = process.env.TECTONIC_VERSION ?? '0.17.0';
const ASSET = `tectonic-${VERSION}-x86_64-unknown-linux-musl.tar.gz`;
const URL = `https://github.com/tectonic-typesetting/tectonic/releases/download/tectonic%40${VERSION}/${ASSET}`;
/** Optional integrity pin: set TECTONIC_SHA256 to the archive's SHA-256 to verify the download. */
const EXPECTED_SHA256 = process.env.TECTONIC_SHA256;

const ROOT = join(import.meta.dirname, '..');
const BIN_DIR = join(ROOT, 'vendor', 'tectonic');
const BIN = join(BIN_DIR, 'tectonic');
const CACHE = join(ROOT, 'vendor', 'tectonic-cache');
const WARMUP = join(import.meta.dirname, 'warmup');

const log = (msg) => console.log(`[vendor-tectonic] ${msg}`);

function dirSize(dir) {
  let total = 0;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const s = statSync(p);
    total += s.isDirectory() ? dirSize(p) : s.size;
  }
  return total;
}
const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

if (process.platform !== 'linux' || process.arch !== 'x64') {
  log(`skipped on ${process.platform}/${process.arch} (only needed for the Linux x64 Vercel build)`);
  process.exit(0);
}

// 1. binary ---------------------------------------------------------------------------------
if (!existsSync(BIN)) {
  log(`downloading Tectonic ${VERSION}`);
  const res = await fetch(URL);
  if (!res.ok) throw new Error(`download failed: ${res.status} ${res.statusText} (${URL})`);
  const archive = Buffer.from(await res.arrayBuffer());
  const sha = createHash('sha256').update(archive).digest('hex');
  log(`sha256 ${sha}`);
  if (EXPECTED_SHA256 && EXPECTED_SHA256 !== sha) throw new Error(`checksum mismatch: expected ${EXPECTED_SHA256}`);

  const tmp = mkdtempSync(join(tmpdir(), 'tectonic-'));
  const tarPath = join(tmp, ASSET);
  writeFileSync(tarPath, archive);
  execFileSync('tar', ['-xzf', tarPath, '-C', tmp]);
  mkdirSync(BIN_DIR, { recursive: true });
  copyFileSync(join(tmp, 'tectonic'), BIN);
  chmodSync(BIN, 0o755);
  rmSync(tmp, { recursive: true, force: true });
}
log(execFileSync(BIN, ['--version']).toString().trim());

// 2. package cache ---------------------------------------------------------------------------
mkdirSync(CACHE, { recursive: true });
const docs = readdirSync(WARMUP).filter((f) => f.endsWith('.tex'));
for (const doc of docs) {
  const out = mkdtempSync(join(tmpdir(), 'warmup-'));
  log(`warming cache with ${doc}`);
  execFileSync(BIN, ['--outdir', out, join(WARMUP, doc)], {
    env: { PATH: process.env.PATH, HOME: tmpdir(), TECTONIC_CACHE_DIR: CACHE },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  rmSync(out, { recursive: true, force: true });
}
log(`binary ${mb(statSync(BIN).size)}, cache ${mb(dirSize(CACHE))}`);

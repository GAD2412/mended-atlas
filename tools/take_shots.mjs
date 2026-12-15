#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const SHOTS_JSON = join(ROOT, 'tools', 'shots.json');
const OUT_DIR = join(ROOT, 'screenshots');
const MAX_BYTES = 262144;
const PORT = 18080;

async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch {
    const npxRoot = join(homedir(), '.npm', '_npx');
    if (existsSync(npxRoot)) {
      for (const dir of readdirSync(npxRoot)) {
        const candidate = join(npxRoot, dir, 'node_modules', 'playwright', 'index.mjs');
        if (existsSync(candidate)) {
          return await import(pathToFileURL(candidate).href);
        }
      }
    }
    throw new Error('Could not locate playwright module; run via npx playwright or install playwright.');
  }
}

async function waitForServer(url, timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function main() {
  const { chromium } = await loadPlaywright();
  const shots = JSON.parse(readFileSync(SHOTS_JSON, 'utf-8'));
  mkdirSync(OUT_DIR, { recursive: true });

  const server = spawn('node', ['serve.ts', '--port', String(PORT)], { cwd: ROOT, stdio: ['ignore', 'ignore', 'pipe'] });
  server.stderr.on('data', (d) => console.error('serve.ts:', d.toString()));
  let browser;
  try {
    await waitForServer(`http://localhost:${PORT}/`);
    const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    browser = await chromium.launch({
      headless: true,
      ...(existsSync(chromePath) ? { executablePath: chromePath } : {}),
    });
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    const errors = [];
    page.on('pageerror', (err) => {
      console.error('PAGEERROR:', err.message);
      errors.push(`pageerror: ${err.message}`);
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        console.error('CONSOLE ERROR:', msg.text());
        errors.push(`console.error: ${msg.text()}`);
      }
    });
    page.on('requestfailed', (req) => {
      console.error('REQ FAILED:', req.url(), req.failure()?.errorText);
      errors.push(`requestfailed: ${req.url()} (${req.failure()?.errorText})`);
    });
    page.on('request', (req) => {
      const u = req.url();
      if (!u.startsWith(`http://localhost:${PORT}/`) && !u.startsWith('data:') && !u.startsWith('blob:')) {
        errors.push(`external request blocked/detected: ${u}`);
      }
    });

    for (const entry of shots) {
      const targetUrl = `http://localhost:${PORT}/?shot=${encodeURIComponent(entry.shot)}`;
      await page.goto(targetUrl, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__SHOT_READY === true, { timeout: 15000 });

      let buf = null;
      let usedQ = null;
      for (const q of [90, 84, 78, 72, 66, 58]) {
        const candidate = await page.screenshot({ type: 'jpeg', quality: q });
        if (candidate.byteLength <= MAX_BYTES) {
          buf = candidate;
          usedQ = q;
          break;
        }
      }
      if (!buf) {
        throw new Error(`${entry.file}: even quality 58 exceeded ${MAX_BYTES} bytes`);
      }
      const outPath = join(OUT_DIR, entry.file);
      writeFileSync(outPath, buf);
      console.log(`Captured ${entry.file} (q=${usedQ}, ${buf.byteLength} bytes)`);
    }

    if (errors.length > 0) {
      throw new Error(`Runtime errors during screenshot capture:\n${errors.join('\n')}`);
    }
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

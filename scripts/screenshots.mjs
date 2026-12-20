#!/usr/bin/env node
// Takes the README screenshots into docs/images/ with Playwright and
// Chromium. Starts bin/kortbordet on a free port with a temporary data
// directory, or uses a running server: node scripts/screenshots.mjs [url]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'docs', 'images');
mkdirSync(outDir, { recursive: true });

let base = process.argv[2];
let server = null;
let data = null;
if (!base) {
  const port = 18000 + Math.floor(Math.random() * 1000);
  data = mkdtempSync(join(tmpdir(), 'kortbordet-shots-'));
  server = spawn(join(root, 'bin', 'kortbordet'), ['-port', String(port), '-data-dir', data, '-sandbox=false', '-demo-idle-seconds', '0', '-log-level', 'warn'], { stdio: 'inherit' });
  base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(base + '/healthz')).ok) break; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 100));
  }
}

const browser = await chromium.launch();
const wait = (p, ms) => p.waitForTimeout(ms);

async function page(settings = {}, ctxOpts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1, ...ctxOpts });
  await ctx.addInitScript((s) => {
    localStorage.setItem('kortbordet.settings.v1', JSON.stringify({ cinematics: false, music: 0, sfx: 0, name: 'Alex', ...s }));
  }, settings);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.error('page error:', e.message));
  return p;
}

async function shot(p, name) {
  await p.screenshot({ path: join(outDir, name + '.jpg'), type: 'jpeg', quality: 84 });
  console.log('docs/images/' + name + '.jpg');
  await p.context().close();
}

try {
  let p = await page();
  await p.goto(base + '/?nointro');
  await wait(p, 3000);
  await shot(p, 'title');

  p = await page({ lastGame: 'skitgubbe' });
  await p.goto(base + '/?nointro');
  await wait(p, 1500);
  await p.getByRole('button', { name: 'Quick play' }).first().click();
  await wait(p, 1500);
  await shot(p, 'quick-play');

  p = await page();
  await p.goto(base + '/?nointro&play=hearts&variant=classic');
  await wait(p, 7000);
  await shot(p, 'hearts-2d');

  p = await page({ view: '3d' });
  await p.goto(base + '/?nointro&play=whist&variant=swedish');
  await wait(p, 9000);
  await shot(p, 'whist-3d');

  p = await page({ lang: 'sv', speed: 'fast' });
  await p.goto(base + '/?nointro&demo=vandatta');
  await wait(p, 9000);
  await shot(p, 'vandatta-sv');

  p = await page({ speed: 'fast' });
  await p.goto(base + '/?nointro&demo=kasino');
  await wait(p, 8000);
  await shot(p, 'kasino');

  p = await page();
  await p.goto(base + '/?nointro&play=ginrummy');
  await wait(p, 6000);
  await shot(p, 'ginrummy');

  p = await page();
  await p.goto(base + '/?nointro');
  await p.evaluate(async () => {
    const c = await import('/js/campaign.js');
    const r = c.newRun('hard');
    Object.assign(r, { level: 14, maxLevel: 14, xp: 16400, stamina: 12, strength: 17, score: 412000 });
    c.saveRun(r);
  });
  await p.reload();
  await wait(p, 1500);
  await p.getByRole('button', { name: /Continue campaign|Campaign/ }).first().click();
  await wait(p, 2000);
  await shot(p, 'campaign');

  // the boss film before level 10, then the boss table
  p = await page({ cinematics: true });
  await p.goto(base + '/?nointro');
  await p.evaluate(async () => {
    const c = await import('/js/campaign.js');
    const r = c.newRun('normal');
    Object.assign(r, { level: 10, maxLevel: 10, xp: 9000 });
    c.saveRun(r);
  });
  await p.reload();
  await wait(p, 1500);
  await p.getByRole('button', { name: /Continue campaign/ }).first().click();
  await wait(p, 800);
  await p.getByRole('button', { name: 'Sit down and play' }).first().click();
  await wait(p, 3500);
  await p.screenshot({ path: join(outDir, 'level-film.jpg'), type: 'jpeg', quality: 84 });
  console.log('docs/images/level-film.jpg');
  await p.keyboard.press('Escape');
  await wait(p, 3500);
  await p.screenshot({ path: join(outDir, 'boss-film.jpg'), type: 'jpeg', quality: 84 });
  console.log('docs/images/boss-film.jpg');
  await p.keyboard.press('Escape');
  await wait(p, 6000);
  await shot(p, 'boss-table');

  p = await page();
  await p.goto(base + '/?nointro');
  await wait(p, 1500);
  await p.click('#btn-help');
  await wait(p, 1200);
  await shot(p, 'help');

  p = await page();
  await p.goto(base + '/?nointro');
  await wait(p, 1500);
  await p.click('#btn-settings');
  await wait(p, 1500);
  await shot(p, 'settings');

  p = await page({ speed: 'fast' }, { ...devices['iPhone 13'] });
  await p.goto(base + '/?nointro&demo=blackjack');
  await wait(p, 8000);
  await shot(p, 'phone');
} finally {
  await browser.close();
  if (server) server.kill('SIGTERM');
  if (data) rmSync(data, { recursive: true, force: true });
}

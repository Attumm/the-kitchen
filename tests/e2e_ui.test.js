'use strict';
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

// Resolve Playwright from workspace or local cache
let playwright;
try {
  playwright = require('playwright');
} catch (_) {
  playwright = require('/Users/mbijman/Development/go-quote-fe/node_modules/playwright');
}

const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css' };

function startServer() {
  const srv = http.createServer((req, res) => {
    const cleanUrl = decodeURIComponent(req.url.split('?')[0]);
    const rel = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, '');
    const fp = path.resolve(ROOT, rel);
    if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
      res.writeHead(404); res.end('Not found'); return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  });
  return new Promise(resolve => srv.listen(0, '127.0.0.1', () => resolve(srv)));
}

(async () => {
  const srv = await startServer();
  const port = srv.address().port;
  const baseUrl = `http://127.0.0.1:${port}/`;
  const browser = await playwright.chromium.launch({ headless: true });

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));

    // 1. Default boot & UI invariants
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#G-lead .c');
    assert.equal(await page.locator('h1').textContent(), 'Endless');
    assert.equal(await page.locator('.crumb').count(), 0, 'No internal artifact breadcrumb link');
    assert.equal(await page.locator('#carols button[data-carol]').count(), 11, 'All 11 Christmas carol buttons rendered');

    // 2. Click a Christmas carol ("Carol of the Bells") and verify multi-bar grid, chords, and playback toggle
    await page.click('#carols button[data-carol="carol-of-the-bells"]');
    await page.waitForFunction(() => document.getElementById('play').getAttribute('aria-pressed') === 'true');
    assert.equal(await page.locator('#carols button[data-carol="carol-of-the-bells"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#chips .chip').count(), 24, 'Carol of the Bells has 24 bars of chords');
    assert.equal(await page.locator('#melNav').isHidden(), false, 'Multi-bar navigation shown for carol');
    // Stop playback
    await page.click('#play');
    await page.waitForFunction(() => document.getElementById('play').getAttribute('aria-pressed') === 'false');

    // 3. Paint a note on the grid, undo/redo, and generate a shareable URL
    await page.selectOption('#scene', 'night');
    const firstCell = page.locator('#G-lead .c[data-r="11"][data-s="1"]');
    assert.equal(await firstCell.getAttribute('data-v'), '0');
    await firstCell.click();
    assert.equal(await firstCell.getAttribute('data-v'), '1', 'Cell painted on click');

    await page.click('[data-do="share"]');
    await page.waitForFunction(() => {
      const val = document.getElementById('shareOut').value;
      return val.startsWith('http://') && val.includes('#E1');
    });
    const sharedLink = await page.inputValue('#shareOut');
    assert.match(sharedLink, /^http:\/\/127\.0\.0\.1:\d+\/#E1z?\.[A-Za-z0-9_-]+$/);

    // Undo removes painted note
    await page.click('#undo');
    assert.equal(await firstCell.getAttribute('data-v'), '0', 'Undo restored cell');

    // 4. E2E shareable URL round-trip in a fresh browser context (clean localStorage)
    const recipientCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const recipientPage = await recipientCtx.newPage();
    recipientPage.on('pageerror', err => errors.push(err.message));

    await recipientPage.goto(sharedLink, { waitUntil: 'domcontentloaded' });
    await recipientPage.waitForSelector('#G-lead .c');
    assert.equal(
      await recipientPage.locator('#G-lead .c[data-r="11"][data-s="1"]').getAttribute('data-v'),
      '1',
      'Recipient opening shared link receives exact painted note'
    );
    const noteText = await recipientPage.locator('#sceneNote').textContent();
    assert.ok(noteText.includes('Shared song loaded'), `Expected shared song banner, got: ${noteText}`);

    // 5. Direct carol URL hash (#silent-night) loads Silent Night immediately
    const carolPage = await recipientCtx.newPage();
    carolPage.on('pageerror', err => errors.push(err.message));
    await carolPage.goto(`${baseUrl}#silent-night`, { waitUntil: 'domcontentloaded' });
    await carolPage.waitForSelector('#chips .chip');
    assert.equal(await carolPage.locator('#carols button[data-carol="silent-night"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await carolPage.locator('#chips .chip').count(), 12, 'Silent Night 12 bars loaded from #silent-night URL');

    // 6. Mobile responsive layout check (390x844)
    await carolPage.setViewportSize({ width: 390, height: 844 });
    assert.equal(await carolPage.locator('#pages').isVisible(), true, 'Step pagination visible on mobile');

    assert.deepEqual(errors, [], `Zero runtime page errors expected, got: ${errors.join('; ')}`);
    await recipientCtx.close();
    await context.close();
    console.log('E2E & UI tests passed (desktop, mobile, carols, grid painting, undo, URL sharing round-trip)!');
  } finally {
    await browser.close();
    srv.close();
  }
})();

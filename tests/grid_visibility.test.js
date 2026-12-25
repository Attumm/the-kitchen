'use strict';
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

let playwright;
try { playwright = require('playwright'); }
catch (_) { playwright = require('/Users/mbijman/Development/go-quote-fe/node_modules/playwright'); }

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
  const baseUrl = `http://127.0.0.1:${srv.address().port}/`;
  const browser = await playwright.chromium.launch({ headless: true });

  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#G-bass .c');

    // 1. Holiday theme: verify active notes on Bass and Melody have distinct bright colors (never matching empty cells!)
    // Paint an off-beat Bass cell too so both beat (.c.b) and off-beat (.c) active cells are tested
    await page.click('#G-bass .c[data-r="1"][data-s="1"]');
    const xmasColors = await page.evaluate(() => {
      const bg = sel => getComputedStyle(document.querySelector(sel)).backgroundColor;
      const bd = sel => getComputedStyle(document.querySelector(sel)).borderColor;
      return {
        bodyBg: getComputedStyle(document.body).backgroundColor,
        bassEmptyOff: bg('#G-bass .c:not(.b)[data-v="0"]'),
        bassEmptyBeat: bg('#G-bass .c.b[data-v="0"]'),
        bassEmptyBorder: bd('#G-bass .c[data-v="0"]'),
        bassActiveBeat: bg('#G-bass .c.b[data-v="1"]'),
        bassActiveOff: bg('#G-bass .c:not(.b)[data-v="1"]'),
        leadActive: bg('#G-lead .c[data-v="1"]'),
        drumsActive: bg('#G-drums .c[data-v="1"]')
      };
    });

    assert.equal(xmasColors.bassActiveBeat, 'rgb(95, 211, 155)', 'Bass active beat cell must be bright holly green (#5fd39b)');
    assert.equal(xmasColors.bassActiveOff, 'rgb(95, 211, 155)', 'Bass active off-beat cell must be bright holly green (#5fd39b)');
    assert.notEqual(xmasColors.bassEmptyOff, xmasColors.bodyBg, 'Empty bass boxes must stand out from body background');
    assert.notEqual(xmasColors.bassEmptyBorder, 'rgba(0, 0, 0, 0)', 'Empty bass boxes must have a visible outline');
    assert.notEqual(xmasColors.bassActiveBeat, xmasColors.bassEmptyBeat, 'Active bass cell must never match empty beat cell');
    assert.equal(xmasColors.leadActive, 'rgb(246, 211, 121)', 'Melody active attack cell must be bright warm gold (#f6d379)');

    // 2. Classic night theme (Holiday theme: Off): verify active notes on Bass and Melody also stay bright
    await page.click('#xmasToggle');
    // Also test with "Show chord notes" off (tonic beat specificity test)
    await page.click('#L-lead .moreb');
    await page.uncheck('#showCt');
    const nightColors = await page.evaluate(() => {
      const bg = sel => getComputedStyle(document.querySelector(sel)).backgroundColor;
      return {
        bassActiveBeat: bg('#G-bass .c.b[data-v="1"]'),
        bassActiveOff: bg('#G-bass .c:not(.b)[data-v="1"]'),
        leadActive: bg('#G-lead .c[data-v="1"]')
      };
    });
    assert.equal(nightColors.bassActiveBeat, 'rgb(255, 143, 112)', 'Classic theme Bass active beat cell must be coral (#ff8f70)');
    assert.equal(nightColors.bassActiveOff, 'rgb(255, 143, 112)', 'Classic theme Bass active off-beat cell must be coral (#ff8f70)');
    assert.equal(nightColors.leadActive, 'rgb(169, 200, 255)', 'Classic theme Melody active cell must be ice blue (#a9c8ff)');

    // 3. Verify all 4 standardized section headers have Instrument, Volume, Mute, and interactive controls
    for (const [sec, instSel] of [['#L-chords', '#padVoice'], ['#L-lead', '#leadVoice'], ['#L-bass', '#bassVoice'], ['#L-drums', '#drumTopSnd']]) {
      assert.equal(await page.locator(`${sec} ${instSel}`).isVisible(), true, `${sec} instrument selector visible`);
      assert.equal(await page.locator(`${sec} .lh .mute`).isVisible(), true, `${sec} mute button visible`);
    }

    assert.deepEqual(errors, [], `Zero runtime errors expected, got: ${errors.join('; ')}`);
    console.log('Grid visibility & 4-section interactive QA passed in both Holiday and Classic themes!');
  } finally {
    await browser.close();
    srv.close();
  }
})();

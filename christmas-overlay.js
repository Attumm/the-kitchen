/* Temporary Christmas gift theme overlay.
   Self-contained holiday palette, string-lights garland, gentle snowfall, and festive greeting bar.
   Remove <script src="christmas-overlay.js"></script> from index.html at any time to revert cleanly. */
(function () {
  'use strict';

  // Start fresh first-time visitors on a festive carol so opening the gift feels immediately musical & seasonal
  window.ENDLESS_DEFAULT_SCENE = 'carol-of-the-bells';

  const KEY = 'endless.xmasTheme';
  let active = true;
  try { active = localStorage.getItem(KEY) !== '0'; } catch (_) {}

  const style = document.createElement('style');
  style.id = 'xmas-overlay-style';
  style.textContent = `
    /* Winter evergreen & warm Christmas palette when body.xmas is active */
    body.xmas {
      --bg: #08120e;
      --s1: #0e1c16;
      --s2: #152820;
      --s3: #1d352a;
      --line: #284739;
      --ink: #f4f7f2;
      --dim: #a8bfb2;
      --ice: #f6d379;
      --hot: #e03e3e;
      --bass: #5fd39b;
      background-image:
        radial-gradient(ellipse 80% 50% at 50% -10%, rgba(224, 62, 62, 0.14), transparent 65%),
        radial-gradient(ellipse 70% 45% at 85% 5%, rgba(246, 211, 121, 0.10), transparent 60%);
    }
    body.xmas .go {
      background: linear-gradient(180deg, #ea4c4c, #c92d2d);
      border-color: #ef6b6b;
      color: #fff9f5;
      text-shadow: 0 1px 1px rgba(0, 0, 0, 0.35);
    }
    body.xmas .go:hover { border-color: #f6d379; }
    body.xmas .tp {
      background: rgba(8, 18, 14, 0.95);
      border-block-color: #2c4f3f;
    }
    body.xmas #scope {
      background: #050c09;
      border-color: #284739;
    }
    body.xmas h1 i {
      background: #e03e3e;
      box-shadow: 0 0 0 5px rgba(224, 62, 62, 0.24), 0 0 16px rgba(246, 211, 121, 0.45);
    }
    body.xmas .c[data-v="0"] { background: #13271e; border-color: rgba(168, 191, 178, 0.14); }
    body.xmas .c.b[data-v="0"] { background: #1b3529; border-color: rgba(168, 191, 178, 0.22); }
    body.xmas .c.tn[data-v="0"] { background: #1d3020; }
    body.xmas .c.b.tn[data-v="0"] { background: #243b26; }
    body.xmas .c.ct[data-v="0"] { background: #2a331d; }
    body.xmas .c.b.ct[data-v="0"] { background: #333e22; }
    body.xmas .c.rt[data-v="0"], body.xmas .c.b.rt[data-v="0"] { background: #474a22; }
    body.xmas .c:hover, body.xmas .c[data-v="0"]:hover, body.xmas .c.b[data-v="0"]:hover { border-color: #6a9981; }
    body.xmas .rl.ct:not(.rt) { border-color: #b59b4c; }
    body.xmas .c.ph { border-color: rgba(255, 255, 255, 0.45); }
    body.xmas .c.ph[data-v="0"] { background: #2d4c3d; }
    body.xmas #G-lead .c[data-v="1"], body.xmas #G-bass .c[data-v="1"] { background: var(--on); border-color: transparent; }
    body.xmas .chip.on { color: #fff9f5; }
    body.xmas .lh .inst-sel {
      background: rgba(246, 211, 121, 0.09);
      border-color: rgba(246, 211, 121, 0.42);
    }
    body.xmas .recipe {
      background: linear-gradient(135deg, rgba(20, 44, 33, 0.85), rgba(13, 28, 21, 0.92));
      border-color: rgba(246, 211, 121, 0.28);
    }
    body.xmas .cook-box {
      background: linear-gradient(135deg, rgba(25, 52, 39, 0.92), rgba(15, 32, 24, 0.95));
      border-color: rgba(246, 211, 121, 0.35);
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
    }
    body.xmas .cook-copy h2 { color: #f6d379; }
    body.xmas .carols {
      padding: 10px 12px;
      border-radius: 12px;
      background: linear-gradient(135deg, rgba(25, 52, 39, 0.85), rgba(16, 35, 26, 0.9));
      border: 1px solid rgba(246, 211, 121, 0.28);
      box-shadow: 0 6px 22px rgba(0, 0, 0, 0.25);
    }
    body.xmas .carols > span {
      color: #f6d379;
      font-weight: 600;
      letter-spacing: 0.01em;
    }
    body.xmas .carols > span::before {
      content: "🎄 ";
    }

    /* Holiday gift banner & fairy lights at the very top */
    .xmas-bar {
      position: relative;
      z-index: 12;
      background: linear-gradient(90deg, #10241b 0%, #1c3528 50%, #10241b 100%);
      border-bottom: 1px solid rgba(246, 211, 121, 0.28);
      font-size: 14px;
      color: #eef4ef;
    }
    body:not(.xmas) .xmas-bar {
      background: var(--s1);
      border-bottom: 1px solid var(--line);
      color: var(--dim);
    }
    .xmas-bar-inner {
      max-width: 1240px;
      margin: 0 auto;
      padding: 7px max(4vw, 16px);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }
    .xmas-greet {
      display: flex;
      align-items: center;
      gap: 9px;
      font-weight: 500;
    }
    .xmas-badge {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 2px 9px;
      border-radius: 999px;
      font: 600 12px/1.4 var(--hd);
      letter-spacing: 0.04em;
      text-transform: uppercase;
      background: rgba(224, 62, 62, 0.22);
      border: 1px solid rgba(246, 211, 121, 0.42);
      color: #f6d379;
    }
    body:not(.xmas) .xmas-badge {
      background: var(--s2);
      border-color: var(--line);
      color: var(--dim);
    }
    .xmas-toggle {
      min-height: 30px;
      padding: 0 11px;
      font-size: 13px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(246, 211, 121, 0.35);
      color: #f4f7f2;
    }
    body:not(.xmas) .xmas-toggle {
      background: var(--s2);
      border-color: var(--line);
      color: var(--ink);
    }

    /* String lights hanging softly beneath the greeting bar */
    .xmas-lights {
      display: flex;
      justify-content: space-around;
      overflow: hidden;
      height: 14px;
      pointer-events: none;
      max-width: 1280px;
      margin: 0 auto;
      padding: 0 12px;
    }
    body:not(.xmas) .xmas-lights,
    body:not(.xmas) #xmas-snow {
      display: none !important;
    }
    .xmas-lights i {
      width: 7px;
      height: 9px;
      border-radius: 50% 50% 55% 55%;
      margin-top: 2px;
      opacity: 0.88;
      animation: xmas-twinkle 2.8s ease-in-out infinite alternate;
    }
    .xmas-lights i:nth-child(4n+1) { background: #ff5c5c; box-shadow: 0 0 8px 1px rgba(255, 92, 92, 0.65); animation-delay: 0s; }
    .xmas-lights i:nth-child(4n+2) { background: #f6d379; box-shadow: 0 0 8px 1px rgba(246, 211, 121, 0.65); animation-delay: 0.7s; }
    .xmas-lights i:nth-child(4n+3) { background: #58d68d; box-shadow: 0 0 8px 1px rgba(88, 214, 141, 0.65); animation-delay: 1.4s; }
    .xmas-lights i:nth-child(4n)   { background: #8ecae6; box-shadow: 0 0 8px 1px rgba(142, 202, 230, 0.65); animation-delay: 2.1s; }
    @keyframes xmas-twinkle {
      0%   { opacity: 0.45; transform: scale(0.92); }
      100% { opacity: 1;    transform: scale(1.06); }
    }

    /* Gentle non-intrusive snowfall overlay */
    #xmas-snow {
      position: fixed;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: 30;
    }
    @media (max-width: 640px) {
      .xmas-greet .xmas-sub { display: none; }
    }
  `;
  document.head.appendChild(style);

  function applyBodyClass() {
    document.body.classList.toggle('xmas', active);
  }
  applyBodyClass();

  // Insert festive greeting bar + fairy lights at top of body
  const bar = document.createElement('div');
  bar.className = 'xmas-bar';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Holiday greeting');
  const bulbs = Array.from({ length: 28 }, () => '<i></i>').join('');
  bar.innerHTML =
    '<div class="xmas-bar-inner">' +
      '<div class="xmas-greet">' +
        '<span>Merry Christmas!</span>' +
      '</div>' +
      '<button type="button" class="xmas-toggle" id="xmasToggle" aria-pressed="true">Holiday theme: On</button>' +
    '</div>' +
    '<div class="xmas-lights" aria-hidden="true">' + bulbs + '</div>';
  document.body.insertBefore(bar, document.body.firstChild);

  // Gentle canvas snowfall (respects prefers-reduced-motion and pauses when tab hidden or toggled off)
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const snow = document.createElement('canvas');
  snow.id = 'xmas-snow';
  snow.setAttribute('aria-hidden', 'true');
  document.body.appendChild(snow);

  let raf = 0;
  const flakes = [];
  const cx = snow.getContext && snow.getContext('2d');

  function resizeSnow() {
    if (!cx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    snow.width = Math.round(window.innerWidth * dpr);
    snow.height = Math.round(window.innerHeight * dpr);
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function initFlakes() {
    flakes.length = 0;
    const count = Math.min(55, Math.max(24, Math.round(window.innerWidth / 28)));
    for (let i = 0; i < count; i++) {
      flakes.push({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        r: 1 + Math.random() * 2.1,
        vy: 0.28 + Math.random() * 0.55,
        vx: (Math.random() - 0.5) * 0.3,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.18 + Math.random() * 0.34
      });
    }
  }

  function drawSnow() {
    raf = 0;
    if (!active || reduceMotion || !cx || document.hidden) return;
    const W = window.innerWidth, H = window.innerHeight;
    cx.clearRect(0, 0, W, H);
    for (const f of flakes) {
      f.phase += 0.012;
      f.y += f.vy;
      f.x += f.vx + Math.sin(f.phase) * 0.22;
      if (f.y > H + 6) { f.y = -6; f.x = Math.random() * W; }
      if (f.x < -6) f.x = W + 6; else if (f.x > W + 6) f.x = -6;
      cx.beginPath();
      cx.fillStyle = `rgba(244, 248, 244, ${f.alpha})`;
      cx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      cx.fill();
    }
    raf = requestAnimationFrame(drawSnow);
  }

  function startSnow() {
    if (!raf && active && !reduceMotion && cx) raf = requestAnimationFrame(drawSnow);
  }

  if (cx && !reduceMotion) {
    resizeSnow();
    initFlakes();
    window.addEventListener('resize', () => { resizeSnow(); initFlakes(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) startSnow(); });
    startSnow();
  }

  const toggleBtn = document.getElementById('xmasToggle');
  function syncBtn() {
    toggleBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
    toggleBtn.textContent = active ? 'Holiday theme: On' : 'Holiday theme: Off';
  }
  syncBtn();
  toggleBtn.addEventListener('click', () => {
    active = !active;
    try { localStorage.setItem(KEY, active ? '1' : '0'); } catch (_) {}
    applyBodyClass();
    syncBtn();
    if (active) startSnow();
  });
})();

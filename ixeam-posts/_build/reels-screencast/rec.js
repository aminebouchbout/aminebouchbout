// Screen recorder: real n8n UI, injected visible cursor, CDP screencast frames + action markers.
// usage: node rec.js <scenario> <outDir>
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const ids = require('./ids.json'); const B = 'http://127.0.0.1:5678';
const scen = require('./scenarios.js')[process.argv[2]]; const OUT = process.argv[3]; fs.mkdirSync(path.join(OUT, 'f'), { recursive: true });
const CURSOR = () => {
  const mk = () => { if (document.getElementById('__cur')) return;
    const c = document.createElement('div'); c.id = '__cur';
    c.innerHTML = '<svg width="30" height="30" viewBox="0 0 28 28"><path d="M3 2 L3 22 L8.5 16.8 L12.2 25 L15.6 23.4 L12 15.4 L19.5 15.4 Z" fill="#fff" stroke="#000" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: 'fixed', left: '0', top: '0', zIndex: 2147483647, pointerEvents: 'none', transform: 'translate(-100px,-100px)', filter: 'drop-shadow(0 2px 3px rgba(0,0,0,.5))' });
    document.documentElement.appendChild(c);
    document.addEventListener('mousemove', e => { c.style.transform = `translate(${e.clientX - 3}px,${e.clientY - 2}px)` }, true);
    document.addEventListener('mousedown', e => { const r = document.createElement('div');
      Object.assign(r.style, { position: 'fixed', left: e.clientX - 20 + 'px', top: e.clientY - 20 + 'px', width: '40px', height: '40px', borderRadius: '50%', border: '4px solid #facc15', zIndex: 2147483646, pointerEvents: 'none', transition: 'transform .5s ease-out, opacity .5s ease-out' });
      document.documentElement.appendChild(r); requestAnimationFrame(() => requestAnimationFrame(() => { r.style.transform = 'scale(2.2)'; r.style.opacity = '0' })); setTimeout(() => r.remove(), 700) }, true);
    const st = document.createElement('style'); st.textContent = '[class*="chat-message"],[class*="chatMessage"],.chat-message-markdown{unicode-bidi:plaintext;text-align:start}'; document.head.appendChild(st);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mk); else mk();
};
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ storageState: 'state.json', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, colorScheme: 'dark' });
  await ctx.addInitScript(() => { try { localStorage.setItem('N8N_THEME', 'dark'); } catch (e) {} });
  await ctx.addInitScript(CURSOR);
  const p = await ctx.newPage();
  await p.goto(`${B}/workflow/${ids[scen.wf]}`, { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
  await p.evaluate(CURSOR);
  const cdp = await ctx.newCDPSession(p); const frames = []; let n = 0;
  cdp.on('Page.screencastFrame', async f => { const file = `f/${String(n++).padStart(5, '0')}.jpg`; fs.writeFileSync(path.join(OUT, file), Buffer.from(f.data, 'base64')); frames.push({ t: f.metadata.timestamp, file }); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
  const marks = []; let t0 = null; let mx = 640, my = 400;
  const now = () => Date.now() / 1000;
  const mark = (name, extra = {}) => marks.push({ name, t: now(), ...extra });
  const sleep = ms => p.waitForTimeout(ms);
  const glide = async (x, y, ms = 700) => { const sx = mx, sy = my, N = Math.max(8, Math.round(ms / 16)); for (let i = 1; i <= N; i++) { const k = i / N, e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; await p.mouse.move(sx + (x - sx) * e, sy + (y - sy) * e); await sleep(ms / N); } mx = x; my = y; mark('at', { x, y }); };
  const center = async sel => { const l = typeof sel === 'string' ? p.locator(sel).first() : sel; const bb = await l.boundingBox(); return [bb.x + bb.width / 2, bb.y + bb.height / 2]; };
  const api = { p, mark, sleep, glide, center,
    to: async (sel, ms) => { const [x, y] = await center(sel); await glide(x, y, ms); return [x, y]; },
    click: async () => { mark('click', { x: mx, y: my }); await p.mouse.down(); await sleep(70); await p.mouse.up(); },
    dbl: async () => { mark('click', { x: mx, y: my }); await p.mouse.dblclick(mx, my); },
    type: async (text, delay = 70) => { mark('type_start'); for (const ch of text) { await p.keyboard.type(ch); mark('key'); await sleep(delay); } mark('type_end'); },
    key: async k => { mark('click'); await p.keyboard.press(k); },
  };
  await p.mouse.move(mx, my);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 2560, maxHeight: 1600, everyNthFrame: 1 });
  await sleep(300); t0 = now(); mark('start');
  await scen.run(api);
  mark('end'); await sleep(400);
  await cdp.send('Page.stopScreencast');
  fs.writeFileSync(path.join(OUT, 'rec.json'), JSON.stringify({ t0, frames, marks }, null, 1));
  console.log('frames', frames.length, 'dur', (marks.at(-1).t - t0).toFixed(1));
  await b.close();
})();

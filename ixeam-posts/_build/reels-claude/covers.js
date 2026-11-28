const { chromium } = require('playwright'); const path = require('path');
const reels = require('./reels.js');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  for (const r of reels) { await p.goto('file://' + path.join(__dirname, 'reel.html')); await p.evaluate(() => document.fonts.ready);
    await p.evaluate(r => window.setup(r), r); await p.evaluate(() => document.fonts.ready); await p.evaluate(t => window.render(t), r.cover);
    await p.screenshot({ path: `out/cover-${r.id}.jpg`, type: 'jpeg', quality: 92 }); }
  await b.close(); })();

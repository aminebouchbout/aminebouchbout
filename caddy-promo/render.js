// Usage:
//   node render.js preview <srcDir> <outDir> t1 t2 ...   -> PNG stills
//   node render.js video   <srcDir> <out.mp4> [fps]      -> silent H.264
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

(async () => {
  const [mode, srcDir, out, ...rest] = process.argv.slice(2);
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files', '--disable-web-security', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  page.on('console', m => console.log('[page]', m.text()));
  page.on('pageerror', e => console.error('[pageerror]', e));
  await page.addInitScript(d => { window.SRC_DIR = d; }, 'file://' + path.resolve(srcDir) + '/');
  await page.goto('file://' + path.join(__dirname, 'promo.html'));
  await page.evaluate(() => window.ready);

  const grab = async t => {
    const b64 = await page.evaluate(async t => {
      await window.render(t);
      return document.getElementById('c').toDataURL('image/jpeg', 0.95).split(',')[1];
    }, t);
    return Buffer.from(b64, 'base64');
  };

  if (mode === 'preview') {
    fs.mkdirSync(out, { recursive: true });
    for (const ts of rest) {
      const buf = await grab(parseFloat(ts));
      fs.writeFileSync(path.join(out, `t_${ts}.jpg`), buf);
    }
  } else {
    const fps = parseInt(rest[0] || '30', 10);
    const END = await page.evaluate(() => window.END);
    const N = Math.round(END * fps);
    const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-',
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
    const t0 = Date.now();
    for (let i = 0; i < N; i++) {
      const buf = await grab(i / fps);
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      if (i % 150 === 0) console.log(`frame ${i}/${N}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    }
    ff.stdin.end();
    await new Promise(r => ff.on('close', r));
    console.log('done', out);
  }
  await browser.close();
})();

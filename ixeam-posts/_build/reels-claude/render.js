// usage: node render.js <filter> <outDir> [sheet|video]
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path'); const fs = require('fs');
const reels = require('./reels.js');
const only = process.argv[2] || ''; const OUT = process.argv[3] || 'out'; const mode = process.argv[4] || 'video';
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  for (const r of reels) {
    if (only && !r.id.includes(only) && !r.dir.includes(only)) continue;
    const dir = path.join(OUT, r.dir); fs.mkdirSync(dir, { recursive: true });
    await page.goto('file://' + path.join(__dirname, 'reel.html'));
    await page.evaluate(() => document.fonts.ready);
    const dur = await page.evaluate(r => window.setup(r), r);
    await page.evaluate(() => document.fonts.ready);
    fs.writeFileSync(path.join(dir, 'cues.json'), JSON.stringify({ dur, cues: await page.evaluate(() => window.cues()) }, null, 1));
    if (mode === 'sheet') {
      let t = 0; const shots = [];
      for (const s of r.scenes) { for (const f of [0.55, 0.97]) shots.push(+(t + s.dur * f).toFixed(2)); t += s.dur; }
      const files = [];
      for (const tt of shots) { await page.evaluate(t => window.render(t), tt); const f = path.join(dir, `sheet-${tt}.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 80 }); files.push(f); }
      const inputs = files.flatMap(f => ['-i', f]);
      const n = files.length, cols = 6;
      const layout = files.map((_, i) => `${(i % cols) * 360}_${Math.floor(i / cols) * 640}`).join('|');
      const scale = files.map((_, i) => `[${i}:v]scale=360:640[s${i}]`).join(';') + ';' + files.map((_, i) => `[s${i}]`).join('') + `xstack=inputs=${n}:layout=${layout}:fill=black`;
      await new Promise(res => spawn('ffmpeg', ['-loglevel', 'error', '-y', ...inputs, '-filter_complex', scale, '-q:v', '3', path.join(OUT, `sheet-${r.id}.jpg`)], { stdio: 'inherit' }).on('close', res));
      files.forEach(f => fs.unlinkSync(f));
      console.log('sheet', r.id, dur);
      continue;
    }
    const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', '30', '-movflags', '+faststart', path.join(dir, 'video-only.mp4')], { stdio: ['pipe', 'inherit', 'inherit'] });
    const N = Math.round(dur * 30);
    for (let f = 0; f < N; f++) {
      await page.evaluate(t => window.render(t), f / 30);
      const buf = await page.screenshot({ type: 'jpeg', quality: 92 });
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      if (f % 150 === 0) console.log(r.id, f, '/', N);
    }
    ff.stdin.end(); await new Promise(r => ff.on('close', r));
    await page.evaluate(t => window.render(t), r.cover); await page.screenshot({ path: path.join(dir, 'cover.jpg'), type: 'jpeg', quality: 92 });
    console.log('video', r.id, dur);
  }
  await browser.close();
})();

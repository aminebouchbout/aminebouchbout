// usage: node crender.js <id> <recDir> <outDir> [sheet|video]
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const fs = require('fs'); const path = require('path');
const [id, recDir, OUT, mode = 'video'] = process.argv.slice(2); fs.mkdirSync(OUT, { recursive: true });
const cfg = require('./configs.js')[id](recDir); cfg.base = 'file://' + path.resolve(recDir) + '/';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  await p.goto('file://' + path.join(__dirname, 'comp.html')); await p.evaluate(() => document.fonts.ready);
  const dur = await p.evaluate(c => window.setup(c), cfg);
  const I = cfg.intro, S = cfg.screen;
  const cues = [{ t: 0.05, type: 'impact' }, { t: I, type: 'whoosh' }, { t: I + S, type: 'whoosh' }, { t: I + S + 0.15, type: 'impact' }, { t: I + cfg.chime, type: 'chime' },
    ...cfg.clicks.map(t => ({ t: I + t, type: 'click' })), ...cfg.keys.map(t => ({ t: I + t, type: 'key' })), ...cfg.caps.map(c => ({ t: I + c[0], type: 'pop' }))].filter(c => c.t < dur).sort((a, b) => a.t - b.t);
  fs.writeFileSync(path.join(OUT, 'cues.json'), JSON.stringify({ dur, intro: I, outroAt: I + S, cues }));
  if (mode === 'sheet') {
    const ts = [1.2, ...cfg.caps.map(c => I + (c[0] + Math.min(c[1], S)) / 2), I + S + 2.5]; const files = [];
    for (const t of ts) { await p.evaluate(t => window.render(t), t); const f = path.join(OUT, `s-${t.toFixed(2)}.jpg`); await p.screenshot({ path: f, type: 'jpeg', quality: 80 }); files.push(f); }
    const n = files.length, cols = 6, inputs = files.flatMap(f => ['-i', f]);
    const fc = files.map((_, i) => `[${i}:v]scale=360:640[s${i}]`).join(';') + ';' + files.map((_, i) => `[s${i}]`).join('') + `xstack=inputs=${n}:layout=${files.map((_, i) => `${(i % cols) * 360}_${Math.floor(i / cols) * 640}`).join('|')}:fill=black`;
    await new Promise(r => spawn('ffmpeg', ['-loglevel', 'error', '-y', ...inputs, '-filter_complex', fc, '-q:v', '3', path.join(OUT, 'sheet.jpg')], { stdio: 'inherit' }).on('close', r));
    files.forEach(f => fs.unlinkSync(f)); console.log('sheet', dur); await b.close(); return;
  }
  const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', '30', '-movflags', '+faststart', path.join(OUT, 'video-only.mp4')], { stdio: ['pipe', 'inherit', 'inherit'] });
  const N = Math.round(dur * 30);
  for (let f = 0; f < N; f++) { await p.evaluate(t => window.render(t), f / 30); const buf = await p.screenshot({ type: 'jpeg', quality: 92 }); if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r)); if (f % 150 === 0) console.log(id, f, '/', N); }
  ff.stdin.end(); await new Promise(r => ff.on('close', r));
  await p.evaluate(t => window.render(t), 1.2); await p.screenshot({ path: path.join(OUT, 'cover.jpg'), type: 'jpeg', quality: 92 });
  console.log('video', id, dur); await b.close();
})();

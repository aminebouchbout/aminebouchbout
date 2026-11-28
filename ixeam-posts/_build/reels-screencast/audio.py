# usage: python3 audio.py <reel_dir>  -> writes audio.wav (music bed + sfx on visual cues)
import json, sys, wave
import numpy as np
SR = 48000
d = sys.argv[1]
cj = json.load(open(f'{d}/cues.json'))
dur = cj['dur'] + 0.3
N = int(dur * SR)
rng = np.random.default_rng(3)
t_all = np.arange(N) / SR

def env(n, a=0.004, rel=None):
    e = np.ones(n); na = max(1, int(a * SR)); e[:na] = np.linspace(0, 1, na)
    return e

def pop():
    n = int(0.11 * SR); t = np.arange(n) / SR
    f = 520 + 520 * np.exp(-t * 40)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 38) * env(n) * 0.55

def click():
    n = int(0.05 * SR); t = np.arange(n) / SR
    nz = rng.standard_normal(n); nz = np.diff(np.concatenate([[0], nz]))
    return (nz * 0.25 + np.sin(2 * np.pi * 2400 * t) * 0.5) * np.exp(-t * 120)

def chime():
    n = int(0.9 * SR); t = np.arange(n) / SR
    s = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t * k) for f, a, k in [(1318.5, .5, 5), (1975.5, .3, 6.5), (2637, .15, 9)])
    s2 = np.zeros(n); off = int(0.09 * SR)
    s2[off:] = sum(a * np.sin(2 * np.pi * f * t[:n - off]) * np.exp(-t[:n - off] * k) for f, a, k in [(1760, .4, 5), (2637, .2, 7)])
    return (s + s2) * env(n) * 0.5

def whoosh():
    n = int(0.55 * SR); t = np.arange(n) / SR
    nz = rng.standard_normal(n)
    out = np.zeros(n); y = 0.0
    cut = 0.02 + 0.25 * np.sin(np.pi * t / t[-1]) ** 2
    for i in range(n):
        y += cut[i] * (nz[i] - y); out[i] = y
    return out * np.sin(np.pi * t / t[-1]) ** 1.5 * 1.1

def impact():
    n = int(0.8 * SR); t = np.arange(n) / SR
    f = 45 + 70 * np.exp(-t * 18)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 5.5)
    nz = rng.standard_normal(n) * np.exp(-t * 40) * 0.25
    return (body + nz) * env(n, 0.002) * 0.9

def key():
    n = int(0.035 * SR); t = np.arange(n) / SR
    nz = rng.standard_normal(n); nz = np.diff(np.concatenate([[0], nz]))
    return (nz * 0.35 + np.sin(2 * np.pi * 3200 * t) * 0.25) * np.exp(-t * 160)

SFX = {'key': key, 'pop': pop, 'click': click, 'chime': chime, 'whoosh': whoosh, 'impact': impact}
GAIN = {'key': .22, 'pop': .45, 'click': .4, 'chime': .5, 'whoosh': .35, 'impact': .8}
fx = np.zeros(N)
last = {}
for c in cj['cues']:
    ty = c['type']
    if ty not in SFX: continue
    if c['t'] - last.get(ty, -9) < (0.03 if ty == 'key' else 0.12): continue  # avoid stacking identical sounds
    last[ty] = c['t']
    s = SFX[ty]() * GAIN[ty]; i = int(c['t'] * SR)
    if i >= N: continue
    s = s[:N - i]; fx[i:i + len(s)] += s

# music bed: soft pad (A minor -> F -> C -> G), sub pulse at 100 bpm
pad = np.zeros(N)
chords = [[110, 130.81, 164.81, 220], [87.31, 130.81, 174.61, 220], [130.81, 164.81, 196, 261.63], [98, 123.47, 146.83, 196]]
bar = 60 / 100 * 4
for k in range(int(dur / bar) + 1):
    a, b = int(k * bar * SR), min(N, int((k + 1) * bar * SR + 0.4 * SR))
    if a >= N: break
    t = np.arange(b - a) / SR
    e = np.minimum(1, t / 0.6) * np.minimum(1, (t[-1] - t + 1e-9) / 0.6)
    for f in chords[k % 4]:
        for det in (-0.6, 0.6):
            pad[a:b] += np.sin(2 * np.pi * (f + det) * t) * e * 0.06
pad *= 0.8 + 0.2 * np.sin(2 * np.pi * 0.15 * t_all)
sub = np.zeros(N); beat = 60 / 100
for k in range(int(dur / beat) + 1):
    i = int(k * beat * SR)
    if i >= N: break
    n = min(int(0.35 * SR), N - i); t = np.arange(n) / SR
    sub[i:i + n] += np.sin(2 * np.pi * (48 + 30 * np.exp(-t * 25)) * t) * np.exp(-t * 9) * 0.35
hat = np.zeros(N)
for k in range(int(dur / (beat / 2)) + 1):
    i = int(k * beat / 2 * SR + beat / 4 * SR)
    if i >= N: break
    n = min(int(0.04 * SR), N - i); nz = rng.standard_normal(n); nz = np.diff(np.concatenate([[0], nz]))
    hat[i:i + n] += nz * np.exp(-np.arange(n) / SR * 90) * 0.04
music = pad + sub + hat
fade = np.minimum(1, t_all / 0.8) * np.minimum(1, (dur - t_all) / 1.2)
music *= fade * 0.55
mix = music + fx
mix /= max(1e-9, np.abs(mix).max()) / 0.9
st = np.stack([mix, mix], 1)
st[:, 0] += np.roll(pad * fade * 0.08, 240); st[:, 1] += np.roll(pad * fade * 0.08, -240)
st = np.clip(st, -1, 1)
with wave.open(f'{d}/audio.wav', 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((st * 32767).astype('<i2').tobytes())
print('audio', d, round(dur, 2), len(cj['cues']), 'cues')

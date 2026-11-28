# Pro sound design for IXEAM screencast reels.
# usage: python3 audio2.py <reel_dir>   (reads cues.json, writes audio.wav)
# Music: 100 bpm lo-fi/tech bed (FM e-piano chords, pad, bass, kick/snare/hats, sidechain, reverb)
# SFX: realistic mouse clicks (down/up), varied keystrokes, filtered stereo whooshes, FM bell, riser + boom.
import json, sys, wave
import numpy as np
from scipy import signal

SR = 48000
d = sys.argv[1]
cj = json.load(open(f'{d}/cues.json'))
DUR = cj['dur'] + 0.6
N = int(DUR * SR)
INTRO = cj.get('intro', 2.4)
OUTRO_AT = cj.get('outroAt', cj['dur'] - 3.5)
rng = np.random.default_rng(11)

def t_(n): return np.arange(n) / SR
def bp(x, lo, hi, order=2): return signal.sosfilt(signal.butter(order, [lo, hi], 'bandpass', fs=SR, output='sos'), x)
def lp(x, f, order=2): return signal.sosfilt(signal.butter(order, f, 'lowpass', fs=SR, output='sos'), x)
def hp(x, f, order=2): return signal.sosfilt(signal.butter(order, f, 'highpass', fs=SR, output='sos'), x)
def place(buf, x, at, pan=0.0, g=1.0):
    i = int(at * SR)
    if i >= buf.shape[0] or i < 0: return
    x = x[:buf.shape[0] - i] * g
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    buf[i:i + len(x), 0] += x * l * 1.414
    buf[i:i + len(x), 1] += x * r * 1.414

def make_ir(sec=1.8, decay=3.2, tone=6000):
    n = int(sec * SR); tt = t_(n); out = np.zeros((n, 2))
    for c in range(2):
        nz = rng.standard_normal(n) * np.exp(-tt * decay)
        nz[:int(0.012 * SR)] = 0  # pre-delay
        out[:, c] = lp(nz, tone)
    return out / np.sqrt((out ** 2).sum() / 2)
IR = make_ir()
def reverb(st, wet=0.25):
    w = np.stack([signal.fftconvolve(st[:, c], IR[:, c])[:len(st)] for c in range(2)], 1)
    return st * (1 - wet * 0.3) + w * wet * 0.35

# ---------------- MUSIC ----------------
BPM = 100; BEAT = 60 / BPM; BAR = 4 * BEAT
def midi(m): return 440 * 2 ** ((m - 69) / 12)
# Am9 | Fmaj7 | C(add9) | G6  (voicings around middle C)
PROG = [(45, [60, 64, 67, 71]), (41, [57, 60, 64, 67]), (48, [55, 60, 62, 64]), (43, [55, 59, 62, 64])]

def epiano(f, dur, vel=1.0):
    n = int(dur * SR); tt = t_(n)
    I = 1.8 * np.exp(-tt * 7) + 0.25
    y = np.sin(2 * np.pi * f * tt + I * np.sin(2 * np.pi * f * tt))
    y += 0.06 * np.sin(2 * np.pi * f * 14 * tt) * np.exp(-tt * 35)
    env = np.minimum(1, tt / 0.004) * np.exp(-tt * 1.6) * np.minimum(1, (dur - tt) / 0.08)
    return y * env * vel

def pad_note(f, dur):
    n = int(dur * SR); tt = t_(n); y = np.zeros(n)
    for h in range(1, 12):
        if f * h > 5000: break
        y += np.sin(2 * np.pi * f * h * tt + h) / h
    env = np.minimum(1, tt / 0.6) * np.minimum(1, (dur - tt) / 0.6)
    return lp(y, 1400) * env

def kick():
    n = int(0.45 * SR); tt = t_(n)
    f = 46 + 70 * np.exp(-tt * 30)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 7.5)
    y += bp(rng.standard_normal(n), 1500, 6000) * np.exp(-tt * 300) * 0.25
    return np.tanh(y * 1.4)

def snare():
    n = int(0.35 * SR); tt = t_(n)
    nz = bp(rng.standard_normal(n), 1200, 7000) * np.exp(-tt * 18)
    tone = np.sin(2 * np.pi * 185 * tt) * np.exp(-tt * 28) * 0.5
    return (nz * 0.7 + tone) * 0.55

def hat(open_=False):
    n = int((0.22 if open_ else 0.05) * SR); tt = t_(n)
    return hp(rng.standard_normal(n), 7500, 4) * np.exp(-tt * (14 if open_ else 70)) * 0.35

keys = np.zeros((N, 2)); pad = np.zeros((N, 2)); bass = np.zeros((N, 2)); drums = np.zeros((N, 2))
kick_times = []
nbars = int(DUR / BAR) + 1
for b in range(nbars):
    t0 = b * BAR
    root, chord = PROG[b % 4]
    # e-piano stabs: beat 1 and the "and" of 2 (lo-fi feel), slight strum
    for k, at in enumerate([0, 1.5 * BEAT]):
        for j, m in enumerate(chord):
            place(keys, epiano(midi(m), BEAT * (2.2 if k == 0 else 1.6), 0.9 if k == 0 else 0.65), t0 + at + j * 0.012, pan=(j - 1.5) * 0.18, g=0.16)
    for j, m in enumerate(chord[:3]):
        place(pad, pad_note(midi(m) * 1.003, BAR + 0.5), t0, pan=-0.5, g=0.035)
        place(pad, pad_note(midi(m) * 0.997, BAR + 0.5), t0, pan=0.5, g=0.035)
    # bass
    for at, dur_ in [(0, 1.4 * BEAT), (2 * BEAT, 0.9 * BEAT), (3.5 * BEAT, 0.45 * BEAT)]:
        n = int(dur_ * SR); tt = t_(n); f = midi(root)
        y = (np.sin(2 * np.pi * f * tt) + 0.25 * np.sin(4 * np.pi * f * tt)) * np.minimum(1, tt / 0.005) * np.exp(-tt * 2.2) * np.minimum(1, (dur_ - tt) / 0.03)
        place(bass, y, t0 + at, g=0.32)
    # drums only on the screen part (enter after the intro, stop at the outro)
    for beat in range(4):
        at = t0 + beat * BEAT
        if not (INTRO - 0.05 <= at < OUTRO_AT): continue
        if beat in (0, 2): place(drums, kick(), at, g=0.55); kick_times.append(at)
        if beat in (1, 3): place(drums, snare(), at, g=0.3)
        for e in range(2):
            ht = at + e * BEAT * (0.58 if e else 0)  # swing
            if ht < OUTRO_AT: place(drums, hat(open_=(beat == 3 and e == 1)), ht, pan=0.25, g=0.32 if e == 0 else 0.2)

# sidechain on kicks
sc = np.ones(N)
for kt in kick_times:
    i = int(kt * SR); n = int(0.32 * SR); tt = t_(n)
    curve = 1 - 0.45 * np.exp(-tt * 9)
    sc[i:i + n] = np.minimum(sc[i:i + n], curve[:max(0, min(n, N - i))])
sc = sc[:, None]
# intro: open the filter on keys/pad; outro: last chord rings
tt_all = t_(N)
keys = reverb(keys, 0.3)
music = (keys + pad) * sc + bass * sc + reverb(drums, 0.12)
music = hp(music.T, 35).T
fade = np.minimum(1, tt_all / 0.6) * np.clip((DUR - tt_all) / 1.6, 0, 1)
music *= fade[:, None]

# ---------------- SFX ----------------
def click():
    def tr(f0, g):
        n = int(0.03 * SR); tt = t_(n)
        y = bp(rng.standard_normal(n), 1800, 7500) * np.exp(-tt * 900) * 0.8
        y += np.sin(2 * np.pi * f0 * tt) * np.exp(-tt * 260) * 0.45
        return y * g
    a = tr(2300, 1.0); b = tr(2700, 0.6)
    out = np.zeros(int(0.12 * SR)); out[:len(a)] += a; o = int(0.075 * SR); out[o:o + len(b)] += b
    return out

def key():
    n = int(0.06 * SR); tt = t_(n)
    lo, hi = rng.uniform(900, 1400), rng.uniform(4500, 7000)
    y = bp(rng.standard_normal(n), lo, hi) * np.exp(-tt * rng.uniform(380, 520))
    y += np.sin(2 * np.pi * rng.uniform(550, 850) * tt) * np.exp(-tt * 160) * 0.25
    y += np.sin(2 * np.pi * rng.uniform(160, 220) * tt) * np.exp(-tt * 120) * 0.18
    return y * rng.uniform(0.7, 1.0)

def whoosh(dur=0.7, up=True):
    n = int(dur * SR); tt = t_(n); nz = rng.standard_normal(n); out = np.zeros(n)
    blk = 256
    for i in range(0, n, blk):
        p = i / n
        fc = (300 + 3200 * np.sin(np.pi * p) ** 1.5) if up else (2500 - 2000 * p)
        bq = signal.butter(2, [max(80, fc * 0.6), min(SR / 2 - 100, fc * 1.6)], 'bandpass', fs=SR, output='sos')
        out[i:i + blk] = signal.sosfilt(bq, nz[i:i + blk])
    env = np.sin(np.pi * tt / dur) ** 2
    return out * env * 0.9

def swish():
    n = int(0.22 * SR); tt = t_(n)
    return hp(rng.standard_normal(n), 3500) * np.sin(np.pi * tt / tt[-1]) ** 3 * 0.18

def bell(f):
    n = int(1.6 * SR); tt = t_(n)
    I = 2.4 * np.exp(-tt * 5)
    y = np.sin(2 * np.pi * f * tt + I * np.sin(2 * np.pi * f * 3.5 * tt)) * np.exp(-tt * 3.2)
    return y * np.minimum(1, tt / 0.002) * 0.4

def chime():
    a = bell(1318.5); b = bell(1975.5); out = np.zeros(len(a) + int(0.11 * SR))
    out[:len(a)] += a; out[int(0.11 * SR):] += b * 0.8
    return out

def riser(dur=0.9):
    n = int(dur * SR); tt = t_(n); nz = rng.standard_normal(n); out = np.zeros(n)
    for i in range(0, n, 256):
        fc = 400 + 5000 * (i / n) ** 2
        out[i:i + 256] = signal.sosfilt(signal.butter(2, [fc * 0.7, min(SR / 2 - 100, fc * 1.4)], 'bandpass', fs=SR, output='sos'), nz[i:i + 256])
    return out * (tt / dur) ** 2 * 0.6

def boom():
    n = int(1.4 * SR); tt = t_(n)
    f = 38 + 50 * np.exp(-tt * 12)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 3.0)
    y += lp(rng.standard_normal(n), 900) * np.exp(-tt * 14) * 0.5
    return np.tanh(y * 1.3) * 0.9

dry = np.zeros((N, 2)); wet = np.zeros((N, 2))
last = {}
for c in sorted(cj['cues'], key=lambda c: c['t']):
    ty, at = c['type'], c['t']
    gap = {'key': 0.035, 'click': 0.1, 'pop': 0.25}.get(ty, 0.2)
    if at - last.get(ty, -9) < gap: continue
    last[ty] = at
    if ty == 'click': place(dry, click(), at, g=0.55)
    elif ty == 'key': place(dry, key(), at, pan=rng.uniform(-0.15, 0.15), g=0.32)
    elif ty == 'pop': place(dry, swish(), at - 0.05, pan=rng.uniform(-0.3, 0.3), g=0.6)
    elif ty == 'chime': place(wet, chime(), at, g=0.42)
    elif ty == 'whoosh':
        if abs(at - OUTRO_AT) < 0.2: continue  # outro handled by riser + boom
        w = whoosh(); place(wet, w, at - 0.35, pan=-0.3, g=0.5)
    elif ty == 'impact':
        if at < 0.5: place(wet, boom(), at, g=0.75)
place(wet, riser(), OUTRO_AT - 0.9, g=0.45)
place(wet, boom(), OUTRO_AT, g=0.8)
place(wet, chime() * 0.6, OUTRO_AT + 0.25, g=0.35)
sfx = dry + reverb(wet, 0.35)

# ---------------- MIX + BUS ----------------
def rms(x): return np.sqrt(np.mean(x ** 2) + 1e-12)
music *= (10 ** (-23 / 20)) / rms(music)
mix = music + sfx * 0.9
# gentle bus compression
env = np.sqrt(signal.sosfilt(signal.butter(1, 12, 'lowpass', fs=SR, output='sos'), (mix ** 2).mean(1)).clip(1e-9))
thr = 10 ** (-14 / 20); gr = np.where(env > thr, (env / thr) ** (1 / 2.5 - 1), 1.0)
mix *= gr[:, None]
mix = np.tanh(mix * 1.2) / 1.2
mix /= np.abs(mix).max() / 0.89
with wave.open(f'{d}/audio.wav', 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((np.clip(mix, -1, 1) * 32767).astype('<i2').tobytes())
print('audio2', d, round(DUR, 2), len(cj['cues']), 'cues')

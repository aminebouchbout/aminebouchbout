"""Bande-son originale synthétisée, calée sur le montage (120 BPM, ré mineur).
Usage: python3 soundtrack.py out.wav
"""
import sys
import numpy as np

SR = 44100
END = 73.0
N = int(SR * (END + 1.5))
BPM = 120
BEAT = 60 / BPM
BAR = 4 * BEAT
BOOMS = [3.0, 12.0, 22.5, 35.0, 46.0, 59.0, 65.0]
SOFTS = [8.0, 18.5, 31.0, 42.0, 53.0, 56.0]
# sections where the image is an anatomy blueprint -> half-time "tech" groove
ANAT = [(12.0, 18.5), (22.5, 31.0), (35.0, 42.0), (46.0, 53.0)]
FULL = [(3.0, 12.0), (18.5, 22.5), (31.0, 35.0), (42.0, 46.0), (53.0, 65.0)]
BLIPS = [12 + x for x in (4.2, 4.55, 4.9, 5.25, 5.6)] + \
        [22.5 + x for x in (4.9, 5.25, 5.6, 5.95, 6.3, 6.65)] + \
        [35 + x for x in (4.0, 4.35, 4.7, 5.05, 5.4)] + \
        [46 + x for x in (3.1, 3.45, 3.8, 4.15, 4.5, 4.85)] + \
        [59 + 0.85 + i * 0.2 for i in range(12)]

rng = np.random.default_rng(7)
L = np.zeros(N)
R = np.zeros(N)


def midi(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def add(buf, sig, t, gain=1.0):
    i = int(t * SR)
    if i >= len(buf):
        return
    j = min(len(buf), i + len(sig))
    buf[i:j] += sig[: j - i] * gain


def addst(sig, t, gain=1.0, pan=0.0):
    add(L, sig, t, gain * np.sqrt(0.5 * (1 - pan)))
    add(R, sig, t, gain * np.sqrt(0.5 * (1 + pan)))


def fft_filter(x, lo=None, hi=None):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    m = np.ones_like(f)
    if hi:
        m *= 1 / np.sqrt(1 + (f / hi) ** 4)
    if lo:
        m *= 1 / np.sqrt(1 + (lo / np.maximum(f, 1e-3)) ** 4)
    return np.fft.irfft(X * m, len(x))


def in_any(t, ranges):
    return any(a <= t < b for a, b in ranges)


# ------------------------------------------------------------- instruments
def kick(level=1.0):
    d = 0.45
    t = np.arange(int(SR * d)) / SR
    f = 45 + 110 * np.exp(-t * 28)
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) * np.exp(-t * 7.5)
    s += 0.35 * np.exp(-t * 300) * rng.standard_normal(len(t))
    return np.tanh(s * 1.6) * level


def clap():
    d = 0.35
    t = np.arange(int(SR * d)) / SR
    n = rng.standard_normal(len(t))
    env = np.zeros_like(t)
    for o in (0, 0.012, 0.024):
        env += (t >= o) * np.exp(-np.maximum(t - o, 0) * (60 if o < 0.02 else 14))
    return fft_filter(n * env, lo=900, hi=6000) * 0.9


def hat(open_=False):
    d = 0.25 if open_ else 0.06
    t = np.arange(int(SR * d)) / SR
    n = fft_filter(rng.standard_normal(len(t)), lo=7000)
    return n * np.exp(-t * (14 if open_ else 70)) * 0.5


def saw(freq, dur, nh=12, decay=0.0, att=0.005, rel=0.05, detune=0.0):
    t = np.arange(int(SR * dur)) / SR
    s = np.zeros_like(t)
    for k in range(1, nh + 1):
        if freq * k > 12000:
            break
        s += np.sin(2 * np.pi * freq * (1 + detune) * k * t + k * 0.3) / k ** 1.25
    env = np.minimum(1, t / att) * np.minimum(1, (dur - t) / rel)
    if decay:
        env *= np.exp(-t * decay)
    return s * env


def pluck(freq, dur=0.35):
    t = np.arange(int(SR * dur)) / SR
    s = np.zeros_like(t)
    for k in range(1, 9):
        s += np.sin(2 * np.pi * freq * k * t) / k ** 1.6 * np.exp(-t * (9 + k * 5))
    return s * np.minimum(1, t / 0.002)


def piano(freq, dur=2.5):
    t = np.arange(int(SR * dur)) / SR
    s = np.zeros_like(t)
    for k, a in zip(range(1, 7), (1, .5, .28, .16, .08, .05)):
        s += a * np.sin(2 * np.pi * freq * k * 1.0008 ** k * t) * np.exp(-t * (1.6 + k * 0.9))
    return s * np.minimum(1, t / 0.003)


def impact():
    d = 3.0
    t = np.arange(int(SR * d)) / SR
    f = 30 + 70 * np.exp(-t * 6)
    sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 1.4)
    n = fft_filter(rng.standard_normal(len(t)), hi=900) * np.exp(-t * 5) * 1.2
    crack = fft_filter(rng.standard_normal(len(t)), lo=2500) * np.exp(-t * 30) * 0.8
    # "braam": low brass-like detuned saw cluster on D
    br = sum(saw(midi(m), d, nh=18, detune=dt) for m, dt in ((26, 0), (38, 0.003), (38, -0.004), (45, 0.002)))
    br = fft_filter(br, hi=700) * np.exp(-t * 1.1) * np.minimum(1, t / 0.03) * 0.35
    return np.tanh((sub * 1.3 + n + crack + br) * 1.2)


def riser(d=1.2):
    t = np.arange(int(SR * d)) / SR
    n = fft_filter(rng.standard_normal(len(t)), lo=3000) * np.exp(-t[::-1] * 3.5)
    tone = np.sin(2 * np.pi * np.cumsum(200 + 1400 * (t / d) ** 2) / SR) * (t / d) ** 2 * 0.15
    return (n * 0.5 + tone) * (t / d) ** 1.5


def whoosh(d=0.6):
    t = np.arange(int(SR * d)) / SR
    env = np.sin(np.pi * t / d) ** 2
    return fft_filter(rng.standard_normal(len(t)), lo=500, hi=5000) * env * 0.6


def blip():
    d = 0.12
    t = np.arange(int(SR * d)) / SR
    return (np.sin(2 * np.pi * 1760 * t) * 0.6 + np.sin(2 * np.pi * 2640 * t) * 0.3) * np.exp(-t * 45)


# ------------------------------------------------------------- harmony
# bar-level progression Dm | Bb | F | C  (one chord per bar)
PROG = [
    (38, [50, 53, 57, 62]),   # Dm
    (34, [46, 50, 53, 58]),   # Bb
    (41, [53, 57, 60, 65]),   # F
    (36, [48, 52, 55, 60]),   # C
]


def chord_at(t):
    return PROG[int(t // BAR) % 4]


K, CL, HH, HO = kick(), clap(), hat(), hat(True)

# ----- drums / bass / arp, step by 16th notes
step = BEAT / 4
nsteps = int(END / step)
for i in range(nsteps):
    t = i * step
    s16 = i % 16
    full = in_any(t, FULL)
    anat = in_any(t, ANAT)
    root, ch = chord_at(t)
    if full:
        if s16 % 4 == 0:
            addst(K, t, 0.95)
        if s16 in (4, 12):
            addst(CL, t, 0.45, 0.1)
        if s16 % 2 == 1:
            addst(HH, t, 0.22 if s16 % 4 == 2 else 0.14, -0.3)
        if s16 % 8 == 6:
            addst(HO, t, 0.12, 0.3)
        if s16 % 2 == 0:  # pulsing 8th bass
            b = saw(midi(root), step * 1.8, nh=10, decay=6)
            addst(fft_filter(b, hi=420), t, 0.42)
    elif anat:
        if s16 in (0, 10):
            addst(K, t, 0.8)
        if s16 == 8:
            addst(CL, t, 0.22, 0.1)
        if s16 % 2 == 1:
            addst(HH, t, 0.1, -0.3)
        if s16 == 0:
            b = saw(midi(root), BAR * 0.95, nh=8, decay=0.6)
            addst(fft_filter(b, hi=300), t, 0.38)
    elif t < 3.0:  # intro: ticking
        if s16 % 2 == 0 and t > 0.4:
            addst(HH, t, 0.05 + 0.08 * t / 3, 0.4)
    # arp (both groove types, lighter in full)
    if (full or anat) and t < 65:
        pat = [0, 1, 2, 3, 2, 1, 3, 2]
        note = ch[pat[s16 % 8]] + 12
        addst(pluck(midi(note)), t, 0.13 if anat else 0.07, 0.35 if s16 % 2 else -0.35)

# ----- pads (whole song, swell per bar)
for b in range(int(END / BAR) + 1):
    t = b * BAR
    root, ch = chord_at(t)
    g = 0.05 if t < 3 else (0.075 if t < 65 else 0.09)
    for m in ch:
        for dt, pan in ((0.004, -0.7), (-0.004, 0.7)):
            p = saw(midi(m), BAR + 0.6, nh=7, att=0.6, rel=0.5, detune=dt)
            addst(fft_filter(p, hi=1800), t, g, pan)

# ----- intro drone
t = np.arange(int(SR * 3.2)) / SR
drone = np.sin(2 * np.pi * midi(26) * t) * np.minimum(1, t / 1.5) * 0.5
addst(drone, 0.0, 0.6)

# ----- outro piano motif + sustain
motif = [(65.2, 74), (65.7, 77), (66.2, 81), (67.2, 79), (68.2, 77), (69.2, 74), (70.2, 69)]
for tt, m in motif:
    addst(piano(midi(m), 3.0), tt, 0.22, 0.2)
    addst(piano(midi(m - 12), 3.0), tt, 0.1, -0.2)

# ----- transitions
for b in BOOMS:
    addst(riser(1.2), b - 1.2, 0.55)
    addst(impact(), b, 0.95)
for s in SOFTS:
    addst(whoosh(0.6), s - 0.35, 0.5, 0.4)
for bt in BLIPS:
    addst(blip(), bt, 0.12, 0.3)

# ------------------------------------------------------------- reverb (FFT conv)
def reverb(x, secs=2.2, mix=0.18):
    n = int(SR * secs)
    tt = np.arange(n) / SR
    ir = rng.standard_normal(n) * np.exp(-tt * 3.2)
    ir = fft_filter(ir, hi=5000)
    ir /= np.sqrt(np.sum(ir ** 2))
    size = 1 << int(np.ceil(np.log2(len(x) + n)))
    y = np.fft.irfft(np.fft.rfft(x, size) * np.fft.rfft(ir, size), size)[: len(x)]
    return x + mix * y


L = reverb(L)
R = reverb(R)
mix = np.stack([L, R], 1)
# fade out tail
tt = np.arange(N) / SR
fade = np.clip((END - tt) / 2.5, 0, 1)
mix *= fade[:, None]
mix = np.tanh(mix * 1.4) / np.tanh(1.4)
mix /= np.max(np.abs(mix)) / 0.95
mix = mix[: int(SR * END)]

import wave
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes((mix * 32767).astype('<i2').tobytes())
print('ok', mix.shape)

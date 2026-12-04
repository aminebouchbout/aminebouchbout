#!/usr/bin/env python3
"""
Moteur de montage cinématique — Peugeot 308 (pub de vente).

Lit un fichier montage (JSON) qui décrit les plans, et produit une vidéo :
  - upscaling (lanczos) + débruitage + netteté
  - étalonnage "cinéma" (ombres froides / hautes lumières chaudes, contraste, grain, vignette)
  - bandes cinéma 2.39:1 (en 16:9)
  - textes animés : titres + "callouts" HUD (point + trait + étiquette) sur les équipements
  - ralentis, stabilisation, transitions, musique

Usage :
  python3 build.py montage.json                 # 1080p (aperçu rapide)
  python3 build.py montage.json --res 4k        # final 4K
  python3 build.py montage.json --format 9:16   # version Reels / Stories / TikTok
"""
import argparse, json, math, os, shutil, subprocess, sys, tempfile
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
FONT_DIR = "/usr/share/fonts/opentype/inter"
F_BOLD = f"{FONT_DIR}/InterDisplay-Bold.otf"
F_SEMI = f"{FONT_DIR}/InterDisplay-SemiBold.otf"
F_LIGHT = f"{FONT_DIR}/InterDisplay-Light.otf"
F_THIN = f"{FONT_DIR}/InterDisplay-ExtraLight.otf"
FPS = 30

# ---------------------------------------------------------------- utils
def run(cmd, quiet=True):
    if not quiet:
        print(" ".join(cmd))
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        sys.stderr.write(r.stderr[-4000:])
        raise SystemExit(f"ffmpeg a échoué : {' '.join(cmd[:6])} …")
    return r.stdout

def probe(path):
    out = run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", path])
    d = json.loads(out)
    v = next(s for s in d["streams"] if s["codec_type"] == "video")
    has_audio = any(s["codec_type"] == "audio" for s in d["streams"])
    w, h = int(v["width"]), int(v["height"])
    rot = 0
    for sd in v.get("side_data_list", []) or []:
        if "rotation" in sd:
            rot = int(sd["rotation"])
    if abs(rot) in (90, 270):
        w, h = h, w
    num, den = v.get("avg_frame_rate", "30/1").split("/")
    fps = float(num) / float(den) if float(den) else 30.0
    return dict(w=w, h=h, fps=fps, dur=float(d["format"]["duration"]), audio=has_audio)

def ease(x):  # easeOutCubic
    x = max(0.0, min(1.0, x))
    return 1 - (1 - x) ** 3

def phase(t, a, b):
    return ease((t - a) / (b - a)) if b > a else float(t >= a)

def hexrgb(c, a=255):
    c = c.lstrip("#")
    return (int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16), a)

def tracked_size(font, text, track):
    w = 0
    for i, ch in enumerate(text):
        w += font.getlength(ch) + (track if i < len(text) - 1 else 0)
    asc, desc = font.getmetrics()
    return w, asc + desc

def draw_tracked(d, xy, text, font, fill, track):
    x, y = xy
    for ch in text:
        d.text((x, y), ch, font=font, fill=fill)
        x += font.getlength(ch) + track

# ---------------------------------------------------------------- graphics (Pillow, supersampled)
SS = 2  # supersampling pour l'anti-crénelage

class Theme:
    def __init__(self, t):
        self.white = t.get("text", "#FFFFFF")
        self.accent = t.get("accent", "#2E9BFF")
        self.dim = t.get("dim", "#C9CED6")

def render_callout_frames(outdir, W, H, c, dur, theme):
    """Callout HUD : anneau pulsé sur le point, trait diagonal + horizontal, étiquette."""
    s = H / 1080.0
    ax, ay = c["x"] * W, c["y"] * H
    side = c.get("side") or ("right" if c["x"] < 0.55 else "left")
    up = c.get("dir", "up") == "up"
    diag = 60 * s
    hlen = c.get("line", 260) * s
    ex = ax + (diag if side == "right" else -diag)
    ey = ay + (-diag if up else diag)
    hx = ex + (hlen if side == "right" else -hlen)

    f_lab = ImageFont.truetype(F_BOLD, int(30 * s * SS))
    f_sub = ImageFont.truetype(F_LIGHT, int(24 * s * SS))
    label, sub = c.get("label", "").upper(), c.get("sub", "")
    tw, th = tracked_size(f_lab, label, 4 * s * SS)
    sw, sh = tracked_size(f_sub, sub, 1 * s * SS) if sub else (0, 0)
    tw, th, sw, sh = tw / SS, th / SS, sw / SS, sh / SS
    textw = max(tw, sw, hlen - 10 * s)

    # bounding box (en coordonnées image)
    pad = 40 * s
    xs = [ax, ex, hx]
    tx0 = min(ex, hx) if side == "right" else min(hx, ex)
    lx = (ex + 8 * s) if side == "right" else (hx + 8 * s)
    if side == "left":
        lx = hx + 8 * s
    xs += [lx, lx + textw]
    ys = [ay, ey, ey - th - 14 * s, ey + 14 * s + sh]
    x0, x1 = int(max(0, min(xs) - pad)), int(min(W, max(xs) + pad))
    y0, y1 = int(max(0, min(ys) - pad)), int(min(H, max(ys) + pad))
    bw, bh = x1 - x0, y1 - y0
    n = int(round(dur * FPS))
    out_start = dur - 0.45
    for i in range(n):
        t = i / FPS
        img = Image.new("RGBA", (bw * SS, bh * SS), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        P = lambda x, y: ((x - x0) * SS, (y - y0) * SS)
        g = 1.0 - phase(t, out_start, dur)          # fondu de sortie global
        a = lambda v: int(255 * v * g)
        lw = max(2, int(2.2 * s * SS))
        # anneau + point
        pr = phase(t, 0.0, 0.35)
        r = (14 * s) * pr
        cx, cy = P(ax, ay)
        if pr > 0:
            d.ellipse([cx - r * SS, cy - r * SS, cx + r * SS, cy + r * SS], outline=hexrgb(theme.white, a(0.95)), width=lw)
            rd = 4.5 * s * SS
            d.ellipse([cx - rd, cy - rd, cx + rd, cy + rd], fill=hexrgb(theme.accent, a(1)))
            # pulsation
            pp = ((t - 0.35) % 1.4) / 1.4 if t > 0.35 else 0
            if pp > 0:
                rr = (14 + 22 * pp) * s * SS
                d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], outline=hexrgb(theme.white, a(0.6 * (1 - pp))), width=max(1, lw // 2))
        # trait diagonal
        pd = phase(t, 0.2, 0.45)
        if pd > 0:
            sx, sy = ax + (ex - ax) * (14 * s / diag / math.sqrt(2)) * 1.0, ay + (ey - ay) * (14 * s / diag / math.sqrt(2))
            mx, my = sx + (ex - sx) * pd, sy + (ey - sy) * pd
            d.line([P(sx, sy), P(mx, my)], fill=hexrgb(theme.white, a(0.95)), width=lw)
        # trait horizontal
        ph = phase(t, 0.4, 0.8)
        if ph > 0:
            mx = ex + (hx - ex) * ph
            d.line([P(ex, ey), P(mx, ey)], fill=hexrgb(theme.white, a(0.95)), width=lw)
            # petit trait d'accent
            acc = 34 * s * ph
            ax0 = ex if side == "right" else ex - acc
            d.line([P(ax0, ey), P(ax0 + acc, ey)], fill=hexrgb(theme.accent, a(1)), width=lw * 2)
        # textes
        pt = phase(t, 0.6, 1.05)
        if pt > 0:
            off = (1 - pt) * 14 * s
            lab_x = (ex + 6 * s) if side == "right" else (hx + 6 * s)
            draw_tracked(d, P(lab_x, ey - th - 10 * s + off), label, f_lab, hexrgb(theme.white, a(pt)), 4 * s * SS)
            if sub:
                ps = phase(t, 0.75, 1.2)
                draw_tracked(d, P(lab_x, ey + 10 * s - off), sub, f_sub, hexrgb(theme.dim, a(ps)), 1 * s * SS)
        img = img.resize((bw, bh), Image.LANCZOS)
        img.save(os.path.join(outdir, f"{i:04d}.png"))
    return x0, y0

def render_title_frames(outdir, W, H, ti, dur, theme):
    """Titre cinéma : texte espacé qui s'ouvre (tracking) + fondu, sous-titre, filet."""
    s = H / 1080.0
    size = ti.get("size", 96)
    f_main = ImageFont.truetype(F_THIN if ti.get("weight", "thin") == "thin" else F_BOLD, int(size * s * SS))
    f_sub = ImageFont.truetype(F_SEMI, int(ti.get("sub_size", 26) * s * SS))
    main, sub = ti.get("text", ""), ti.get("sub", "")
    kicker = ti.get("kicker", "")
    f_kick = ImageFont.truetype(F_SEMI, int(22 * s * SS))
    pos = ti.get("pos", "center")  # center | bottom-left | top-left
    n = int(round(dur * FPS))
    out_start = dur - 0.6
    for i in range(n):
        t = i / FPS
        g = 1.0 - phase(t, out_start, dur)
        img = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        p = phase(t, 0.0, 1.4)
        track = (size * 0.18 + size * 0.10 * p) * s * SS
        mw, mh = tracked_size(f_main, main, track)
        sw, sh = tracked_size(f_sub, sub, 8 * s * SS) if sub else (0, 0)
        kw, kh = tracked_size(f_kick, kicker, 6 * s * SS) if kicker else (0, 0)
        if pos == "center":
            mx, my = (W * SS - mw) / 2, H * SS / 2 - mh * 0.62
        elif pos == "top-left":
            mx, my = 140 * s * SS, H * SS * 0.20
        else:
            mx, my = 140 * s * SS, H * SS * 0.64
        al = int(255 * p * g)
        if kicker:
            pk = phase(t, 0.15, 0.9)
            kx = (W * SS - kw) / 2 if pos == "center" else mx
            draw_tracked(d, (kx, my - kh - 22 * s * SS), kicker, f_kick, hexrgb(theme.accent, int(255 * pk * g)), 6 * s * SS)
        draw_tracked(d, (mx, my + (1 - p) * 18 * s * SS), main, f_main, hexrgb(theme.white, al), track)
        # filet
        pl = phase(t, 0.35, 1.2)
        if pl > 0:
            L = (220 * s * SS) * pl
            lx0 = (W * SS - L) / 2 if pos == "center" else mx
            ly = my + mh + 18 * s * SS
            d.line([(lx0, ly), (lx0 + L, ly)], fill=hexrgb(theme.accent, int(255 * g)), width=max(2, int(2 * s * SS)))
        if sub:
            ps = phase(t, 0.55, 1.4)
            sx = (W * SS - sw) / 2 if pos == "center" else mx
            draw_tracked(d, (sx, my + mh + 40 * s * SS), sub, f_sub, hexrgb(theme.dim, int(255 * ps * g)), 8 * s * SS)
        # recadre sur la zone utile pour alléger l'overlay
        img = img.resize((W, H), Image.LANCZOS)
        img.save(os.path.join(outdir, f"{i:04d}.png"))

# ---------------------------------------------------------------- filters
def grade_chain(style):
    if style == "none":
        return []
    # Look "cinéma" : ombres teal, hautes lumières chaudes, contraste doux, légère désaturation des tons moyens
    return [
        "eq=contrast=1.07:brightness=-0.015:saturation=1.06:gamma=0.97",
        "colorbalance=rs=-0.05:gs=-0.01:bs=0.06:rm=0.01:bm=-0.01:rh=0.05:gh=0.01:bh=-0.05",
        "curves=master='0/0.02 0.25/0.21 0.5/0.5 0.78/0.82 1/0.97'",
    ]

def finish_chain(W, H, letterbox, grain=True):
    f = ["unsharp=5:5:0.55:3:3:0.0", "vignette=angle=PI/5.5"]
    if grain:
        f.append("noise=c0s=5:c0f=t+u")
    if letterbox:
        bar = int(round((H - W / 2.39) / 2))
        f.append(f"drawbox=x=0:y=0:w=iw:h={bar}:color=black:t=fill")
        f.append(f"drawbox=x=0:y=ih-{bar}:w=iw:h={bar}:color=black:t=fill")
    return f

# ---------------------------------------------------------------- segments
def build_segment(shot, idx, W, H, cfg, tmp, theme, letterbox):
    seg = os.path.join(tmp, f"seg_{idx:02d}.mp4")
    kind = shot.get("type", "clip")
    speed = float(shot.get("speed", 1.0))
    overlays = []   # (dir, x, y, start)

    if kind == "card":
        dur = float(shot.get("duration", 3.5))
        inputs = ["-f", "lavfi", "-t", f"{dur}", "-i", f"color=c={shot.get('bg', '#050608')}:s={W}x{H}:r={FPS}",
                  "-f", "lavfi", "-t", f"{dur}", "-i", "anullsrc=r=48000:cl=stereo"]
        vf = ["format=yuv444p"] + finish_chain(W, H, False, grain=True)
        a_src = "1:a"
    else:
        src = os.path.join(cfg["_base"], shot["file"])
        info = probe(src)
        t_in = float(shot.get("in", 0))
        t_out = float(shot.get("out", info["dur"]))
        src_dur = t_out - t_in
        dur = src_dur / speed
        pre = []
        if shot.get("stabilize"):
            trf = os.path.join(tmp, f"stab_{idx}.trf")
            run(["ffmpeg", "-y", "-ss", str(t_in), "-t", str(src_dur), "-i", src,
                 "-vf", f"vidstabdetect=shakiness=6:accuracy=12:result={trf}", "-f", "null", "-"])
            pre.append(f"vidstabtransform=input={trf}:smoothing=24:zoom=3:optzoom=0")
        inputs = ["-ss", str(t_in), "-t", str(src_dur), "-i", src]
        vf = list(pre)
        if speed != 1.0:
            vf.append(f"setpts=PTS/{speed}")
            if shot.get("interpolate"):
                vf.append(f"minterpolate=fps={FPS}:mi_mode=mci:mc_mode=aobmc:vsbmc=1")
        vf.append(f"fps={FPS}")
        vf.append("hqdn3d=1.2:1.2:4:4")
        # cadrage : remplit le cadre (cover), puis recadre selon "focus" + mouvement
        zoom = float(shot.get("zoom", 1.0)) * (1.06 if shot.get("move", "none") != "none" else 1.0)
        sw_ = info["w"]; sh_ = info["h"]
        sc = max(W / sw_, H / sh_) * zoom
        scw, sch = int(math.ceil(sw_ * sc / 2) * 2), int(math.ceil(sh_ * sc / 2) * 2)
        vf.append(f"scale={scw}:{sch}:flags=lanczos")
        fx, fy = shot.get("focus", [0.5, 0.5])
        cx0 = max(0, min(scw - W, fx * scw - W / 2))
        cy0 = max(0, min(sch - H, fy * sch - H / 2))
        mv = shot.get("move", "none")
        rngx, rngy = (scw - W), (sch - H)
        xe, ye = f"{cx0:.1f}", f"{cy0:.1f}"
        prog = f"(t/{dur:.3f})"
        if mv == "left":
            xe = f"{rngx}*(1-{prog})"
        elif mv == "right":
            xe = f"{rngx}*{prog}"
        elif mv == "up":
            ye = f"{rngy}*(1-{prog})"
        elif mv == "down":
            ye = f"{rngy}*{prog}"
        vf.append(f"crop={W}:{H}:{xe}:{ye}")
        vf += grade_chain(cfg.get("grade", "cinema"))
        vf += finish_chain(W, H, letterbox)
        # coordonnées callout : source normalisée -> cadre de sortie (à t=0)
        def map_pt(x, y):
            return ((x * scw - cx0) / W, (y * sch - cy0) / H)
        if info["audio"] and shot.get("audio", False):
            vol = shot.get("audio_volume", 1.0)
            a_filter = f"atempo={max(0.5, speed)}," if speed != 1.0 else ""
            a_src = None
            a_chain = f"[0:a]{a_filter}volume={vol},aresample=48000,aformat=channel_layouts=stereo[a]"
        else:
            inputs += ["-f", "lavfi", "-t", f"{dur}", "-i", "anullsrc=r=48000:cl=stereo"]
            a_src = "1:a"
        shot["_map"] = map_pt

    # overlays graphiques
    for k, ti in enumerate(shot.get("titles", [])):
        d0 = float(ti.get("start", 0.3)); dd = float(ti.get("duration", dur - d0 - 0.2))
        od = os.path.join(tmp, f"t{idx}_{k}"); os.makedirs(od)
        render_title_frames(od, W, H, ti, dd, theme)
        overlays.append((od, 0, 0, d0))
    for k, c in enumerate(shot.get("callouts", [])):
        c = dict(c)
        if "_map" in shot:
            c["x"], c["y"] = shot["_map"](c["x"], c["y"])
        d0 = float(c.get("start", 0.4)); dd = float(c.get("duration", dur - d0 - 0.15))
        od = os.path.join(tmp, f"c{idx}_{k}"); os.makedirs(od)
        x0, y0 = render_callout_frames(od, W, H, c, dd, theme)
        overlays.append((od, x0, y0, d0))

    n_in = 2 if (kind == "card" or a_src) else 1
    fc = [f"[0:v]{','.join(vf)},format=yuv420p[v0]"]
    last = "v0"
    for j, (od, x, y, st) in enumerate(overlays):
        inputs += ["-framerate", str(FPS), "-i", os.path.join(od, "%04d.png")]
        ii = n_in + j
        fc.append(f"[{ii}:v]format=rgba,setpts=PTS+{st}/TB[o{j}]")
        fc.append(f"[{last}][o{j}]overlay={x}:{y}:eof_action=pass:format=auto[v{j+1}]")
        last = f"v{j+1}"
    if kind != "card" and not a_src:
        fc.append(a_chain)
        amap = "[a]"
    else:
        amap = a_src
    cmd = ["ffmpeg", "-y", "-hide_banner"] + inputs + [
        "-filter_complex", ";".join(fc), "-map", f"[{last}]", "-map", amap,
        "-t", f"{dur:.3f}", "-r", str(FPS),
        "-c:v", "libx264", "-preset", cfg.get("preset", "medium"), "-crf", "14", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", seg]
    run(cmd)
    return seg, dur

# ---------------------------------------------------------------- assemble
def assemble(segs, shots, out, cfg, W, H):
    tmp_out = out
    inputs, fc = [], []
    for s, _ in segs:
        inputs += ["-i", s]
    lv, la = "0:v", "0:a"
    offset = segs[0][1]
    for i in range(1, len(segs)):
        tr = shots[i].get("transition", cfg.get("transition", "fade"))
        td = float(shots[i].get("transition_duration", cfg.get("transition_duration", 0.6)))
        if tr == "cut":
            tr, td = "fade", 0.04
        offset -= td
        fc.append(f"[{lv}][{i}:v]xfade=transition={tr}:duration={td}:offset={offset:.3f}[xv{i}]")
        fc.append(f"[{la}][{i}:a]acrossfade=d={td}[xa{i}]")
        lv, la = f"xv{i}", f"xa{i}"
        offset += segs[i][1]
    total = offset
    music = cfg.get("music")
    if music and os.path.exists(os.path.join(cfg["_base"], music)):
        inputs += ["-stream_loop", "-1", "-i", os.path.join(cfg["_base"], music)]
        mi = len(segs)
        mv = cfg.get("music_volume", 0.9)
        fc.append(f"[{mi}:a]atrim=0:{total:.3f},asetpts=PTS-STARTPTS,volume={mv},"
                  f"afade=t=in:d=1.5,afade=t=out:st={max(0, total-3):.3f}:d=3,aresample=48000[mus]")
        fc.append(f"[{la}][mus]amix=inputs=2:normalize=0:duration=first[afin]")
        la = "afin"
    fc.append(f"[{lv}]fade=t=in:d=0.8,fade=t=out:st={max(0,total-1.0):.3f}:d=1.0[vfin]")
    m = lambda x: f"[{x}]" if ":" not in x else x
    cmd = ["ffmpeg", "-y", "-hide_banner"] + inputs + [
        "-filter_complex", ";".join(fc), "-map", "[vfin]", "-map", m(la),
        "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p",
        "-profile:v", "high", "-movflags", "+faststart",
        "-c:a", "aac", "-b:a", "256k", tmp_out]
    run(cmd)
    return total

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("montage")
    ap.add_argument("--res", default="1080", choices=["720", "1080", "1440", "4k"])
    ap.add_argument("--format", default=None, choices=["16:9", "9:16", "1:1"])
    ap.add_argument("--out", default=None)
    ap.add_argument("--only", default=None, help="indices de plans, ex: 0,3")
    args = ap.parse_args()

    cfg = json.load(open(args.montage))
    cfg["_base"] = os.path.dirname(os.path.abspath(args.montage))
    fmt = args.format or cfg.get("format", "16:9")
    short = {"720": 720, "1080": 1080, "1440": 1440, "4k": 2160}[args.res]
    if fmt == "16:9":
        W, H = short * 16 // 9, short
    elif fmt == "9:16":
        W, H = short, short * 16 // 9
    else:
        W, H = short, short
    letterbox = cfg.get("letterbox", True) and fmt == "16:9"
    theme = Theme(cfg.get("theme", {}))

    shots = cfg["shots"]
    if fmt != "16:9":
        shots = [dict(s, **s.get("vertical", {})) for s in shots]
    if args.only:
        keep = [int(x) for x in args.only.split(",")]
        shots = [shots[i] for i in keep]

    out = args.out or os.path.join(cfg["_base"], "output",
                                   f"{cfg.get('name','pub')}_{fmt.replace(':','x')}_{args.res}.mp4")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    tmp = tempfile.mkdtemp(prefix="pub308_")
    try:
        segs = []
        for i, sh in enumerate(shots):
            print(f"  plan {i+1}/{len(shots)} : {sh.get('name', sh.get('file', sh.get('type')))}", flush=True)
            segs.append(build_segment(dict(sh), i, W, H, cfg, tmp, theme, letterbox))
        print("  assemblage + musique…", flush=True)
        total = assemble(segs, shots, out, cfg, W, H)
        print(f"OK → {out}  ({total:.1f} s, {W}x{H})")
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

if __name__ == "__main__":
    main()

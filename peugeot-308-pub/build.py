#!/usr/bin/env python3
"""
Moteur de montage cinématique — Peugeot 308 (pub de vente).

Lit un fichier montage (JSON) qui décrit les plans, et produit une vidéo :
  - stabilisation, ralentis (avec interpolation d'images), recadrage
  - étalonnage "cinéma" (ombres froides / hautes lumières chaudes, contraste, grain, vignette)
  - bandes cinéma 2.39:1 (en 16:9)
  - textes animés : titres, fiche technique, "callouts" HUD (point + trait + étiquette)
    qui SUIVENT l'objet filmé (suivi de mouvement OpenCV) quand "track": true
  - transitions, musique

Usage :
  python3 build.py montage.json                 # rendu au format du montage, 1080p
  python3 build.py montage.json --res 4k
  python3 build.py montage.json --only 3 --keep  # un seul plan, garde les fichiers de travail
"""
import argparse, json, math, os, shutil, subprocess, sys, tempfile
from PIL import Image, ImageDraw, ImageFont, ImageFilter

FONT_DIR = "/usr/share/fonts/opentype/inter"
F_BOLD = f"{FONT_DIR}/InterDisplay-Bold.otf"
F_SEMI = f"{FONT_DIR}/InterDisplay-SemiBold.otf"
F_LIGHT = f"{FONT_DIR}/InterDisplay-Light.otf"
F_THIN = f"{FONT_DIR}/InterDisplay-ExtraLight.otf"
FPS = 30
SS = 2  # supersampling (anti-crénelage des traits)
CACHE_TAG = b"v1"

# ---------------------------------------------------------------- utils
def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        sys.stderr.write(r.stderr[-4000:])
        raise SystemExit(f"ffmpeg a échoué : {' '.join(cmd[:8])} …")
    return r.stdout

def probe(path):
    d = json.loads(run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", path]))
    v = next(s for s in d["streams"] if s["codec_type"] == "video")
    w, h = int(v["width"]), int(v["height"])
    for sd in v.get("side_data_list", []) or []:
        if abs(int(sd.get("rotation", 0))) in (90, 270):
            w, h = h, w
    return dict(w=w, h=h, dur=float(d["format"].get("duration", 0) or 0),
                audio=any(s["codec_type"] == "audio" for s in d["streams"]))

def ease(x):
    x = max(0.0, min(1.0, x))
    return 1 - (1 - x) ** 3

def phase(t, a, b):
    return ease((t - a) / (b - a)) if b > a else float(t >= a)

def hexrgb(c, a=255):
    c = c.lstrip("#")
    return (int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16), max(0, min(255, int(a))))

def tracked_size(font, text, track):
    w = sum(font.getlength(ch) for ch in text) + track * max(0, len(text) - 1)
    asc, desc = font.getmetrics()
    return w, asc + desc

def draw_tracked(d, xy, text, font, fill, track):
    x, y = xy
    for ch in text:
        d.text((x, y), ch, font=font, fill=fill)
        x += font.getlength(ch) + track

class Theme:
    def __init__(self, t):
        self.white = t.get("text", "#FFFFFF")
        self.accent = t.get("accent", "#2E9BFF")
        self.dim = t.get("dim", "#D5DAE1")

def save_layer(img_ss, W, H, path, shadow=True):
    """Réduit la zone utile du calque supersamplé, ajoute une ombre douce, enregistre en plein cadre."""
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    bb = img_ss.getbbox()
    if bb:
        x0, y0 = max(0, bb[0] // SS * SS - 24 * SS), max(0, bb[1] // SS * SS - 24 * SS)
        x1, y1 = min(W * SS, bb[2] + 24 * SS), min(H * SS, bb[3] + 24 * SS)
        crop = img_ss.crop((x0, y0, x1, y1)).resize(((x1 - x0) // SS, (y1 - y0) // SS), Image.LANCZOS)
        if shadow:
            a = crop.getchannel("A").filter(ImageFilter.GaussianBlur(6))
            sh = Image.new("RGBA", crop.size, (0, 0, 0, 0))
            sh.putalpha(a.point(lambda v: int(v * 0.55)))
            out.alpha_composite(sh, (x0 // SS, y0 // SS + 2))
        out.alpha_composite(crop, (x0 // SS, y0 // SS))
    out.save(path, compress_level=1)

# ---------------------------------------------------------------- tracking
def track_point(video, t0, x, y, dur, W, H):
    """Suit un point (coordonnées normalisées à t0) image par image. Renvoie [(x,y)] normalisés."""
    import cv2, numpy as np
    cap = cv2.VideoCapture(video)
    cap.set(cv2.CAP_PROP_POS_FRAMES, int(round(t0 * FPS)))
    sc = 540.0 / W
    ok, fr = cap.read()
    if not ok:
        return [(x, y)] * int(round(dur * FPS))
    prev = cv2.cvtColor(cv2.resize(fr, None, fx=sc, fy=sc), cv2.COLOR_BGR2GRAY)
    px, py = x * W * sc, y * H * sc
    R = 70

    def feats(img, px, py):
        m = np.zeros_like(img)
        cv2.circle(m, (int(px), int(py)), R, 255, -1)
        p = cv2.goodFeaturesToTrack(img, 60, 0.01, 4, mask=m)
        return p

    pts = feats(prev, px, py)
    path = [(px, py)]
    n = int(round(dur * FPS))
    for _ in range(n - 1):
        ok, fr = cap.read()
        if not ok:
            path.append(path[-1]); continue
        cur = cv2.cvtColor(cv2.resize(fr, None, fx=sc, fy=sc), cv2.COLOR_BGR2GRAY)
        if pts is not None and len(pts) >= 4:
            nxt, st, _ = cv2.calcOpticalFlowPyrLK(prev, cur, pts, None, winSize=(21, 21), maxLevel=3)
            good = st.reshape(-1) == 1
            if good.sum() >= 3:
                dxy = np.median((nxt[good] - pts[good]).reshape(-1, 2), axis=0)
                px, py = px + dxy[0], py + dxy[1]
                pts = nxt[good].reshape(-1, 1, 2)
        if pts is None or len(pts) < 12:
            pts = feats(cur, px, py)
        prev = cur
        path.append((px, py))
    cap.release()
    # lissage (moyenne glissante centrée)
    k = 4
    sm = []
    for i in range(len(path)):
        a, b = max(0, i - k), min(len(path), i + k + 1)
        sm.append((sum(p[0] for p in path[a:b]) / (b - a) / sc / W,
                   sum(p[1] for p in path[a:b]) / (b - a) / sc / H))
    return sm

# ---------------------------------------------------------------- graphics
def render_callout(outdir, W, H, c, dur, theme, ui, path=None):
    s = min(W, H) / 1080.0 * ui
    n = int(round(dur * FPS))
    if path is None:
        path = [(c["x"], c["y"])] * n
    f_lab = ImageFont.truetype(F_BOLD, int(30 * s * SS))
    f_sub = ImageFont.truetype(F_LIGHT, int(24 * s * SS))
    label, sub = c.get("label", ""), c.get("sub", "")
    tw, th = [v / SS for v in tracked_size(f_lab, label, 4 * s * SS)]
    sw, sh = [v / SS for v in tracked_size(f_sub, sub, 1 * s * SS)] if sub else (0, 0)
    diag = c.get("diag", 60) * s
    hlen = max(c.get("line", 200) * s, max(tw, sw) + 12 * s)
    up = c.get("dir", "up") == "up"
    # côté : choisi pour que l'étiquette tienne dans le cadre
    ax0 = path[0][0] * W
    side = c.get("side")
    if not side:
        side = "right" if ax0 + diag + hlen < W - 30 * s else "left"
    out_start = dur - 0.45
    for i in range(n):
        t = i / FPS
        ax, ay = path[min(i, len(path) - 1)][0] * W, path[min(i, len(path) - 1)][1] * H
        ex = ax + (diag if side == "right" else -diag)
        ey = ay + (-diag if up else diag)
        hx = ex + (hlen if side == "right" else -hlen)
        img = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        P = lambda x, y: (x * SS, y * SS)
        g = 1.0 - phase(t, out_start, dur)
        A = lambda v: 255 * v * g
        lw = max(2, int(2.4 * s * SS))
        pr = phase(t, 0.0, 0.35)
        if pr > 0:
            r = 15 * s * pr * SS
            cx, cy = P(ax, ay)
            d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=hexrgb(theme.white, A(0.95)), width=lw)
            rd = 5 * s * SS
            d.ellipse([cx - rd, cy - rd, cx + rd, cy + rd], fill=hexrgb(theme.accent, A(1)))
            pp = ((t - 0.35) % 1.4) / 1.4 if t > 0.35 else 0
            if pp > 0:
                rr = (15 + 24 * pp) * s * SS
                d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], outline=hexrgb(theme.white, A(0.6 * (1 - pp))),
                          width=max(1, lw // 2))
        if c.get("style") == "vertical":
            # trait vertical + étiquette centrée au-dessus, toujours gardée dans le cadre
            rise = c.get("rise", 120) * s
            bw = max(tw, sw)
            m = 36 * s
            lx = min(max(ax - bw / 2, m), W - m - bw)
            ty = ay - rise
            pd = phase(t, 0.2, 0.5)
            if pd > 0:
                y0 = ay - 15 * s
                d.line([P(ax, y0), P(ax, y0 + (ty - y0) * pd)], fill=hexrgb(theme.white, A(0.95)), width=lw)
            ph = phase(t, 0.45, 0.85)
            if ph > 0:
                u0, u1 = min(lx, ax), max(lx + bw, ax)
                d.line([P(ax + (u0 - ax) * ph, ty), P(ax + (u1 - ax) * ph, ty)], fill=hexrgb(theme.white, A(0.95)), width=lw)
                acc = 34 * s * ph
                d.line([P(ax - acc / 2, ty), P(ax + acc / 2, ty)], fill=hexrgb(theme.accent, A(1)), width=lw * 2)
            pt = phase(t, 0.6, 1.05)
            if pt > 0:
                off = (1 - pt) * 14 * s
                ylab = ty - th - (sh + 14 * s if sub else 0) - 8 * s + off
                draw_tracked(d, P(lx, ylab), label, f_lab, hexrgb(theme.white, A(pt)), 4 * s * SS)
                if sub:
                    ps = phase(t, 0.75, 1.2)
                    draw_tracked(d, P(lx, ylab + th + 4 * s), sub, f_sub, hexrgb(theme.dim, A(ps)), 1 * s * SS)
            save_layer(img, W, H, os.path.join(outdir, f"{i:04d}.png"))
            continue
        pd = phase(t, 0.2, 0.45)
        if pd > 0:
            k = 15 * s / (diag * math.sqrt(2))
            sx, sy = ax + (ex - ax) * k, ay + (ey - ay) * k
            d.line([P(sx, sy), P(sx + (ex - sx) * pd, sy + (ey - sy) * pd)], fill=hexrgb(theme.white, A(0.95)), width=lw)
        ph = phase(t, 0.4, 0.8)
        if ph > 0:
            d.line([P(ex, ey), P(ex + (hx - ex) * ph, ey)], fill=hexrgb(theme.white, A(0.95)), width=lw)
            acc = 34 * s * ph
            a0 = ex if side == "right" else ex - acc
            d.line([P(a0, ey), P(a0 + acc, ey)], fill=hexrgb(theme.accent, A(1)), width=lw * 2)
        pt = phase(t, 0.6, 1.05)
        if pt > 0:
            off = (1 - pt) * 14 * s
            lx = (ex + 4 * s) if side == "right" else (hx + 4 * s)
            draw_tracked(d, P(lx, ey - th - 8 * s + off), label, f_lab, hexrgb(theme.white, A(pt)), 4 * s * SS)
            if sub:
                ps = phase(t, 0.75, 1.2)
                draw_tracked(d, P(lx, ey + 10 * s - off), sub, f_sub, hexrgb(theme.dim, A(ps)), 1 * s * SS)
        save_layer(img, W, H, os.path.join(outdir, f"{i:04d}.png"))

def render_title(outdir, W, H, ti, dur, theme, ui):
    """Titre : texte espacé qui s'ouvre + fondu, sur-titre (kicker), filet, sous-titre ; ou fiche technique."""
    s = min(W, H) / 1080.0 * ui
    n = int(round(dur * FPS))
    out_start = dur - 0.6
    kind = ti.get("type")
    if kind == "specs":
        return render_specs(outdir, W, H, ti, dur, theme, s)
    if kind in ("engine", "topview", "orbit", "image"):
        import graphics
        return getattr(graphics, f"render_{kind}")(outdir, W, H, ti, dur, theme, s)
    size = ti.get("size", 96)
    f_main = ImageFont.truetype(F_THIN if ti.get("weight", "thin") == "thin" else F_BOLD, int(size * s * SS))
    f_sub = ImageFont.truetype(F_SEMI, int(ti.get("sub_size", 26) * s * SS))
    f_kick = ImageFont.truetype(F_SEMI, int(ti.get("kicker_size", 22) * s * SS))
    main, sub, kicker = ti.get("text", ""), ti.get("sub", ""), ti.get("kicker", "")
    pos = ti.get("pos", "center")
    centered = pos in ("center", "top", "bottom")
    for i in range(n):
        t = i / FPS
        g = 1.0 - phase(t, out_start, dur)
        img = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        p = phase(t, 0.0, 1.4)
        track = (size * ti.get("tracking", 0.18) + size * 0.08 * p) * s * SS
        mw, mh = tracked_size(f_main, main, track)
        sw, _ = tracked_size(f_sub, sub, 8 * s * SS) if sub else (0, 0)
        kw, kh = tracked_size(f_kick, kicker, 6 * s * SS) if kicker else (0, 0)
        yfrac = {"center": 0.5, "top": 0.16, "bottom": 0.74, "top-left": 0.2, "bottom-left": 0.68}.get(pos, 0.5)
        yfrac = ti.get("y", yfrac)
        my = H * SS * yfrac - mh * 0.62
        mx = (W * SS - mw) / 2 if centered else 90 * s * SS
        if kicker:
            pk = phase(t, 0.15, 0.9)
            kx = (W * SS - kw) / 2 if centered else mx
            draw_tracked(d, (kx, my - kh - 18 * s * SS), kicker, f_kick, hexrgb(theme.accent, 255 * pk * g), 6 * s * SS)
        draw_tracked(d, (mx, my + (1 - p) * 18 * s * SS), main, f_main, hexrgb(theme.white, 255 * p * g), track)
        pl = phase(t, 0.35, 1.2)
        if pl > 0:
            L = 200 * s * SS * pl
            lx0 = (W * SS - L) / 2 if centered else mx
            ly = my + mh + 16 * s * SS
            d.line([(lx0, ly), (lx0 + L, ly)], fill=hexrgb(theme.accent, 255 * g), width=max(2, int(2.4 * s * SS)))
        if sub:
            ps = phase(t, 0.55, 1.4)
            sx = (W * SS - sw) / 2 if centered else mx
            draw_tracked(d, (sx, my + mh + 36 * s * SS), sub, f_sub, hexrgb(theme.dim, 255 * ps * g), 8 * s * SS)
        save_layer(img, W, H, os.path.join(outdir, f"{i:04d}.png"))

def render_specs(outdir, W, H, ti, dur, theme, s):
    rows = ti["rows"]
    f_head = ImageFont.truetype(F_SEMI, int(24 * s * SS))
    f_lab = ImageFont.truetype(F_SEMI, int(20 * s * SS))
    f_val = ImageFont.truetype(F_LIGHT, int(44 * s * SS))
    n = int(round(dur * FPS))
    out_start = dur - 0.6
    row_h = 118 * s * SS
    total_h = row_h * len(rows)
    x0 = 110 * s * SS
    y0 = H * SS * ti.get("y", 0.5) - total_h / 2
    for i in range(n):
        t = i / FPS
        g = 1.0 - phase(t, out_start, dur)
        img = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        ph = phase(t, 0.0, 0.6)
        draw_tracked(d, (x0, y0 - 90 * s * SS), ti.get("heading", "FICHE TECHNIQUE"), f_head,
                     hexrgb(theme.accent, 255 * ph * g), 7 * s * SS)
        for k, (lab, val) in enumerate(rows):
            st = 0.3 + k * 0.22
            pr = phase(t, st, st + 0.6)
            if pr <= 0:
                continue
            y = y0 + k * row_h
            L = (W * SS - 2 * x0) * phase(t, st, st + 0.8)
            d.line([(x0, y), (x0 + L, y)], fill=hexrgb("#FFFFFF", 70 * g), width=max(1, int(1.2 * s * SS)))
            off = (1 - pr) * 30 * s * SS
            draw_tracked(d, (x0 + off, y + 14 * s * SS), lab.upper(), f_lab, hexrgb(theme.dim, 230 * pr * g), 5 * s * SS)
            draw_tracked(d, (x0 + off, y + 42 * s * SS), val, f_val, hexrgb(theme.white, 255 * pr * g), 1 * s * SS)
        save_layer(img, W, H, os.path.join(outdir, f"{i:04d}.png"), shadow=False)

# ---------------------------------------------------------------- filters
def grade_chain(style):
    if style == "none":
        return []
    return [
        "eq=contrast=1.08:brightness=-0.02:saturation=1.04:gamma=0.96",
        "colorbalance=rs=-0.05:gs=-0.01:bs=0.06:rm=0.01:bm=-0.01:rh=0.05:gh=0.01:bh=-0.05",
        "curves=master='0/0.02 0.25/0.20 0.5/0.49 0.78/0.81 1/0.97'",
    ]

def finish_chain(W, H, letterbox, grain=True):
    f = ["unsharp=5:5:0.45:3:3:0.0", "vignette=angle=PI/5"]
    if grain:
        f.append("noise=c0s=5:c0f=t+u")
    if letterbox:
        bar = int(round((H - W / 2.39) / 2))
        f.append(f"drawbox=x=0:y=0:w=iw:h={bar}:color=black:t=fill")
        f.append(f"drawbox=x=0:y=ih-{bar}:w=iw:h={bar}:color=black:t=fill")
    return f

# ---------------------------------------------------------------- segments
def build_segment(shot, idx, W, H, cfg, tmp, theme, letterbox):
    base = os.path.join(tmp, f"base_{idx:02d}.mp4")
    seg = os.path.join(tmp, f"seg_{idx:02d}.mp4")
    kind = shot.get("type", "clip")
    speed = float(shot.get("speed", 1.0))
    ui = float(cfg.get("ui_scale", 1.0))
    enc = ["-c:v", "libx264", "-preset", cfg.get("preset", "medium"), "-crf", "14", "-pix_fmt", "yuv420p",
           "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2"]

    # ---------- passe 1 : image de base (sans textes)
    if kind == "card" and shot.get("bg_file"):
        # fond = plan de la voiture, flouté et assombri, au ralenti
        dur = float(shot.get("duration", 3.5))
        src = os.path.join(cfg["_base"], shot["bg_file"])
        info = probe(src)
        sp = float(shot.get("bg_speed", 0.35))
        sc = max(W / info["w"], H / info["h"]) * 1.08
        scw, sch = int(math.ceil(info["w"] * sc / 2) * 2), int(math.ceil(info["h"] * sc / 2) * 2)
        vf = [f"setpts=PTS/{sp}", f"fps={FPS}", f"scale={scw}:{sch}:flags=lanczos",
              f"crop={W}:{H}:(iw-{W})/2:(ih-{H})/2", f"boxblur={shot.get('bg_blur', 18)}:2",
              f"eq=brightness={shot.get('bg_dim', -0.22)}:saturation=0.75:contrast=1.05"]
        vf += grade_chain(cfg.get("grade", "cinema")) + finish_chain(W, H, False)
        run(["ffmpeg", "-y", "-ss", str(shot.get("bg_in", 0)), "-i", src,
             "-f", "lavfi", "-t", f"{dur}", "-i", "anullsrc=r=48000:cl=stereo",
             "-vf", ",".join(vf) + ",format=yuv420p", "-map", "0:v", "-map", "1:a",
             "-t", f"{dur}", "-r", str(FPS)] + enc + [base])
    elif kind == "card":
        dur = float(shot.get("duration", 3.5))
        run(["ffmpeg", "-y", "-f", "lavfi", "-t", f"{dur}", "-i", f"color=c={shot.get('bg', '#050608')}:s={W}x{H}:r={FPS}",
             "-f", "lavfi", "-t", f"{dur}", "-i", "anullsrc=r=48000:cl=stereo",
             "-vf", ",".join(["format=yuv444p"] + finish_chain(W, H, False)) + ",format=yuv420p",
             "-map", "0:v", "-map", "1:a", "-t", f"{dur}"] + enc + [base])
    else:
        src = os.path.join(cfg["_base"], shot["file"])
        info = probe(src)
        still = src.lower().endswith((".jpg", ".jpeg", ".png"))
        t_in = float(shot.get("in", 0))
        if still:
            speed, src_dur = 1.0, float(shot.get("duration", 4.0))
        else:
            src_dur = float(shot.get("out", info["dur"])) - t_in
        dur = src_dur / speed
        vf = []
        if not still and shot.get("stabilize", cfg.get("stabilize", False)):
            trf = os.path.join(tmp, f"stab_{idx}.trf")
            run(["ffmpeg", "-y", "-ss", str(t_in), "-t", str(src_dur), "-i", src,
                 "-vf", f"vidstabdetect=shakiness=8:accuracy=15:result={trf}", "-f", "null", "-"])
            vf.append(f"vidstabtransform=input={trf}:smoothing={shot.get('smoothing', 20)}:zoom=4:optzoom=0:interpol=bicubic")
        if speed != 1.0:
            vf.append(f"setpts=PTS/{speed}")
            if shot.get("interpolate", cfg.get("interpolate", False)):
                vf.append(f"minterpolate=fps={FPS}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1")
        vf.append(f"fps={FPS}")
        vf.append("hqdn3d=1.0:1.0:3:3")
        zoom = float(shot.get("zoom", 1.0)) * (1.06 if shot.get("move", "none") != "none" else 1.0)
        if still:
            vf = ["format=yuv444p"]
        sc = max(W / info["w"], H / info["h"]) * zoom
        scw, sch = int(math.ceil(info["w"] * sc / 2) * 2), int(math.ceil(info["h"] * sc / 2) * 2)
        vf.append(f"scale={scw}:{sch}:flags=lanczos")
        fx, fy = shot.get("focus", [0.5, 0.5])
        cx0 = max(0, min(scw - W, fx * scw - W / 2))
        cy0 = max(0, min(sch - H, fy * sch - H / 2))
        mv, prog = shot.get("move", "none"), f"(t/{dur:.3f})"
        xe, ye = f"{cx0:.1f}", f"{cy0:.1f}"
        if mv == "left":  xe = f"{scw - W}*(1-{prog})"
        if mv == "right": xe = f"{scw - W}*{prog}"
        if mv == "up":    ye = f"{sch - H}*(1-{prog})"
        if mv == "down":  ye = f"{sch - H}*{prog}"
        cx_at = lambda tt: cx0
        if "pan" in shot:   # pan doux (ease in-out) d'un point de cadrage à un autre
            (ax_, ay_), (bx_, by_) = shot["pan"]
            clx = lambda f_: max(0, min(scw - W, f_ * scw - W / 2))
            cly = lambda f_: max(0, min(sch - H, f_ * sch - H / 2))
            xa, xb, ya, yb = clx(ax_), clx(bx_), cly(ay_), cly(by_)
            e = f"(1-cos(PI*t/{dur:.3f}))/2"
            xe, ye = f"{xa:.2f}+({xb - xa:.2f})*{e}", f"{ya:.2f}+({yb - ya:.2f})*{e}"
            cy0 = ya
            cx_at = lambda tt: xa + (xb - xa) * (1 - math.cos(math.pi * tt / dur)) / 2
        shot["_map"] = lambda u, v, tt: ((u * scw - cx_at(tt)) / W, (v * sch - cy0) / H)
        vf.append(f"crop={W}:{H}:{xe}:{ye}")
        vf += grade_chain(cfg.get("grade", "cinema"))
        vf += finish_chain(W, H, letterbox)
        if shot.get("fade_in"):
            vf.append(f"fade=t=in:d={shot['fade_in']}")
        inputs = (["-loop", "1", "-framerate", str(FPS), "-t", f"{dur}", "-i", src] if still
                  else ["-ss", str(t_in), "-t", str(src_dur), "-i", src])
        if not still and info["audio"] and shot.get("audio", False):
            af = (f"atempo={max(0.5, speed)}," if speed != 1.0 else "") + f"volume={shot.get('audio_volume', 1.0)}"
            amap = ["-map", "0:a", "-af", af]
        else:
            inputs += ["-f", "lavfi", "-t", f"{dur}", "-i", "anullsrc=r=48000:cl=stereo"]
            amap = ["-map", "1:a"]
        run(["ffmpeg", "-y"] + inputs + ["-vf", ",".join(vf) + ",format=yuv420p", "-map", "0:v"] + amap +
            ["-t", f"{dur:.3f}", "-r", str(FPS)] + enc + [base])

    # ---------- passe 2 : textes animés
    overlays = []
    for k, ti in enumerate(shot.get("titles", [])):
        d0 = float(ti.get("start", 0.3)); dd = float(ti.get("duration", dur - d0 - 0.1))
        od = os.path.join(tmp, f"t{idx}_{k}"); os.makedirs(od)
        render_title(od, W, H, ti, dd, theme, ui)
        overlays.append((od, d0))
    for k, c in enumerate(shot.get("callouts", [])):
        d0 = float(c.get("start", 0.4)); dd = float(c.get("duration", dur - d0 - 0.1))
        if "src" in c and "_map" in shot:   # point fixe sur l'image source (photo) : trajectoire exacte
            path = [shot["_map"](c["src"][0], c["src"][1], d0 + i / FPS) for i in range(int(round(dd * FPS)))]
            c = dict(c, x=path[0][0], y=path[0][1])
        else:
            path = track_point(base, d0, c["x"], c["y"], dd, W, H) if c.get("track") else None
        od = os.path.join(tmp, f"c{idx}_{k}"); os.makedirs(od)
        render_callout(od, W, H, c, dd, theme, ui, path)
        overlays.append((od, d0))
    if not overlays:
        os.replace(base, seg)
        return seg, dur
    inputs, fc, last = ["-i", base], [], "0:v"
    for j, (od, st) in enumerate(overlays):
        inputs += ["-framerate", str(FPS), "-i", os.path.join(od, "%04d.png")]
        fc.append(f"[{j+1}:v]format=rgba,setpts=PTS+{st}/TB[o{j}]")
        fc.append(f"[{last}][o{j}]overlay=0:0:eof_action=pass:format=auto[v{j+1}]")
        last = f"v{j+1}"
    run(["ffmpeg", "-y"] + inputs + ["-filter_complex", ";".join(fc), "-map", f"[{last}]", "-map", "0:a",
         "-c:v", "libx264", "-preset", cfg.get("preset", "medium"), "-crf", "14", "-pix_fmt", "yuv420p",
         "-c:a", "copy", seg])
    return seg, dur

# ---------------------------------------------------------------- assemble
def assemble(segs, shots, out, cfg):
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
        inputs += ["-stream_loop", "-1", "-ss", str(cfg.get("music_start", 0)), "-i", os.path.join(cfg["_base"], music)]
        fc.append(f"[{len(segs)}:a]atrim=0:{total:.3f},asetpts=PTS-STARTPTS,volume={cfg.get('music_volume', 0.9)},"
                  f"afade=t=in:d=0.5,afade=t=out:st={max(0, total - 2.5):.3f}:d=2.5,aresample=48000[mus]")
        fc.append(f"[{la}][mus]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.95[afin]")
        la = "afin"
    fc.append(f"[{lv}]fade=t=in:d=0.6,fade=t=out:st={max(0, total - 0.8):.3f}:d=0.8[vfin]")
    amap = f"[{la}]" if ":" not in la else la
    run(["ffmpeg", "-y"] + inputs + ["-filter_complex", ";".join(fc), "-map", "[vfin]", "-map", amap,
         "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p", "-profile:v", "high",
         "-movflags", "+faststart", "-c:a", "aac", "-b:a", "256k", out])
    return total

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("montage")
    ap.add_argument("--res", default="1080", choices=["720", "1080", "1440", "4k"])
    ap.add_argument("--format", default=None, choices=["16:9", "9:16", "1:1", "4:5"])
    ap.add_argument("--out", default=None)
    ap.add_argument("--only", default=None, help="indices de plans, ex: 0,3")
    ap.add_argument("--keep", action="store_true", help="garde les fichiers de travail")
    args = ap.parse_args()

    cfg = json.load(open(args.montage))
    cfg["_base"] = os.path.dirname(os.path.abspath(args.montage))
    fmt = args.format or cfg.get("format", "16:9")
    short = {"720": 720, "1080": 1080, "1440": 1440, "4k": 2160}[args.res]
    W, H = {"16:9": (short * 16 // 9, short), "9:16": (short, short * 16 // 9),
            "1:1": (short, short), "4:5": (short, short * 5 // 4)}[fmt]
    letterbox = cfg.get("letterbox", True) and fmt == "16:9"
    theme = Theme(cfg.get("theme", {}))
    shots = cfg["shots"]
    if args.only:
        shots = [shots[int(i)] for i in args.only.split(",")]
    out = args.out or os.path.join(cfg["_base"], "output",
                                   f"{cfg.get('name', 'pub')}_{fmt.replace(':', 'x')}_{args.res}.mp4")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    tmp = tempfile.mkdtemp(prefix="pub308_")
    try:
        import hashlib
        cache = os.path.join(cfg["_base"], "output", ".cache"); os.makedirs(cache, exist_ok=True)
        code = CACHE_TAG  # à changer quand le rendu des plans change, pour vider le cache
        glob = {k: v for k, v in cfg.items() if k not in ("shots", "music", "music_start", "music_volume", "name", "transition", "transition_duration")}
        segs = []
        for i, sh in enumerate(shots):
            files = [os.path.join(cfg["_base"], sh[k]) for k in ("file", "bg_file") if k in sh]
            stamp = [os.path.getmtime(f) for f in files]
            key = hashlib.sha1(json.dumps([sh, glob, W, H, letterbox, stamp], sort_keys=True, default=str).encode() + code).hexdigest()[:16]
            cached = os.path.join(cache, key + ".mp4")
            print(f"  plan {i + 1}/{len(shots)} : {sh.get('name', sh.get('file', sh.get('type')))}" +
                  (" (cache)" if os.path.exists(cached) else ""), flush=True)
            if os.path.exists(cached):
                segs.append((cached, float(json.loads(open(cached + ".json").read())["dur"])))
                continue
            seg, dur = build_segment(dict(sh), i, W, H, cfg, tmp, theme, letterbox)
            shutil.copy(seg, cached); open(cached + ".json", "w").write(json.dumps({"dur": dur}))
            segs.append((cached, dur))
        print("  assemblage + musique…", flush=True)
        total = assemble(segs, shots, out, cfg)
        print(f"OK → {out}  ({total:.1f} s, {W}x{H})")
    finally:
        if args.keep:
            print("fichiers de travail :", tmp)
        else:
            shutil.rmtree(tmp, ignore_errors=True)

if __name__ == "__main__":
    main()

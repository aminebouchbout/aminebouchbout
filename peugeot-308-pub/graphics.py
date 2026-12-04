"""
Graphismes animés (Pillow) pour la pub : moteur 1.6 HDi, vue de dessus (caméra + radars),
compteur "vue 360°", logo. Chaque fonction écrit une image PNG transparente par frame.
"""
import math, os
from PIL import Image, ImageDraw, ImageFont
from build import (FPS, SS, F_BOLD, F_SEMI, F_LIGHT, F_THIN, hexrgb, phase, ease,
                   tracked_size, draw_tracked, save_layer)


def _fade(t, dur, a=0.0, b=0.5):
    return phase(t, a, b) * (1.0 - phase(t, dur - 0.5, dur))


def _header(d, W, H, s, theme, kicker, title, t, g, y):
    """Sur-titre bleu + titre fin centrés."""
    f_k = ImageFont.truetype(F_SEMI, int(24 * s * SS))
    f_t = ImageFont.truetype(F_THIN, int(64 * s * SS))
    pk, pt = phase(t, 0.0, 0.7), phase(t, 0.15, 1.0)
    kw, kh = tracked_size(f_k, kicker, 7 * s * SS)
    tw, th = tracked_size(f_t, title, 10 * s * SS)
    Y = H * SS * y
    draw_tracked(d, ((W * SS - kw) / 2, Y), kicker, f_k, hexrgb(theme.accent, 255 * pk * g), 7 * s * SS)
    draw_tracked(d, ((W * SS - tw) / 2, Y + kh + 14 * s * SS + (1 - pt) * 16 * s * SS), title, f_t,
                 hexrgb(theme.white, 255 * pt * g), 10 * s * SS)


def _label(d, s, theme, x, y, text, sub, a, align="left"):
    f_l = ImageFont.truetype(F_BOLD, int(26 * s * SS))
    f_s = ImageFont.truetype(F_LIGHT, int(22 * s * SS))
    lw, lh = tracked_size(f_l, text, 4 * s * SS)
    sw, _ = tracked_size(f_s, sub, 1 * s * SS) if sub else (0, 0)
    X = x * SS - (max(lw, sw) if align == "right" else 0)
    draw_tracked(d, (X, y * SS - lh), text, f_l, hexrgb(theme.white, 255 * a), 4 * s * SS)
    if sub:
        draw_tracked(d, (X, y * SS + 6 * s * SS), sub, f_s, hexrgb(theme.dim, 230 * a), 1 * s * SS)


# ------------------------------------------------------------------ moteur
def render_engine(outdir, W, H, ti, dur, theme, s):
    """Écorché animé d'un 4 cylindres en ligne turbo diesel (pistons, vilebrequin, turbo, injection)."""
    n = int(round(dur * FPS))
    cx, cy = W / 2, H * ti.get("y", 0.43)
    k = s * 0.78
    rpm = ti.get("rev_per_s", 1.1)
    cyl_w, gap = 118 * k, 34 * k
    x_first = cx - 1.5 * (cyl_w + gap) - 105 * k
    top, bot = cy - 150 * k, cy + 60 * k
    crank_y, r_crank, rod = cy + 175 * k, 34 * k, 150 * k
    order_phase = {0: 0.0, 2: math.pi, 3: 2 * math.pi, 1: 3 * math.pi}  # ordre d'allumage 1-3-4-2
    f_big = ImageFont.truetype(F_BOLD, int(120 * s * SS))
    f_row = ImageFont.truetype(F_LIGHT, int(34 * s * SS))
    f_tag = ImageFont.truetype(F_SEMI, int(18 * s * SS))
    rows = ti.get("rows", ["4 cylindres en ligne", "Turbo Diesel · Injection directe", "1560 cm³"])
    for i in range(n):
        t = i / FPS
        g = 1.0 - phase(t, dur - 0.5, dur)
        img = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        P = lambda x, y: (x * SS, y * SS)
        lw = max(2, int(2.4 * s * SS))
        _header(d, W, H, s, theme, ti.get("kicker", "SOUS LE CAPOT"), ti.get("title", "Le moteur"), t, g, 0.12)
        pa = phase(t, 0.3, 1.2) * g          # apparition du schéma
        if pa > 0:
            # grille "blueprint"
            gx0, gx1, gy0, gy1 = cx - 470 * k, cx + 470 * k, top - 120 * k, crank_y + 90 * k
            step = 40 * k
            yy = gy0
            while yy <= gy1:
                d.line([P(gx0, yy), P(gx1, yy)], fill=hexrgb(theme.accent, 22 * pa), width=1)
                yy += step
            xx = gx0
            while xx <= gx1:
                d.line([P(xx, gy0), P(xx, gy1)], fill=hexrgb(theme.accent, 22 * pa), width=1)
                xx += step
            W_ = hexrgb(theme.white, 235 * pa)
            # bloc + culasse
            bx0, bx1 = x_first - 40 * k, x_first + 4 * cyl_w + 3 * gap + 40 * k
            d.rounded_rectangle([P(bx0, top - 70 * k), P(bx1, crank_y + 60 * k)], radius=int(26 * k * SS),
                                outline=W_, width=lw)
            d.line([P(bx0, top - 10 * k), P(bx1, top - 10 * k)], fill=W_, width=lw)
            # rampe d'injection (common rail)
            d.line([P(bx0 + 20 * k, top - 48 * k), P(bx1 - 20 * k, top - 48 * k)], fill=hexrgb(theme.accent, 255 * pa), width=lw * 2)
            theta = 2 * math.pi * rpm * t
            for c in range(4):
                x0 = x_first + c * (cyl_w + gap)
                xm = x0 + cyl_w / 2
                d.rectangle([P(x0, top), P(x0 + cyl_w, bot)], outline=W_, width=lw)
                # injecteur
                d.line([P(xm, top - 48 * k), P(xm, top - 4 * k)], fill=hexrgb(theme.accent, 255 * pa), width=lw)
                ph = theta + (0 if c in (0, 3) else math.pi)
                pin_x, pin_y = xm + r_crank * math.sin(ph), crank_y - r_crank * math.cos(ph)
                piston_y = pin_y - math.sqrt(max(1.0, rod ** 2 - (pin_x - xm) ** 2)) - 18 * k
                # combustion (lueur au PMH du cylindre qui s'allume)
                cyc = (2 * theta) % (4 * math.pi) / 2  # cycle 4 temps (0..2π de vilebrequin = 720°/2)
                fire = (theta - order_phase[c] / 2) % (2 * math.pi)
                glow = math.exp(-fire * 2.0) if fire < 2.5 else 0
                if glow > 0.25:
                    gh = (piston_y - 20 * k) - top
                    d.rectangle([P(x0 + 4 * k, top + 4 * k), P(x0 + cyl_w - 4 * k, top + max(6 * k, gh))],
                                fill=hexrgb("#FF8A2A", 230 * glow * pa))
                d.rounded_rectangle([P(x0 + 8 * k, piston_y - 20 * k), P(x0 + cyl_w - 8 * k, piston_y + 26 * k)],
                                    radius=int(6 * k * SS), fill=hexrgb(theme.white, 200 * pa))
                d.line([P(xm, piston_y + 10 * k), P(pin_x, pin_y)], fill=W_, width=lw * 2)
                d.ellipse([P(pin_x - 9 * k, pin_y - 9 * k), P(pin_x + 9 * k, pin_y + 9 * k)], fill=hexrgb(theme.accent, 255 * pa))
                d.ellipse([P(xm - r_crank, crank_y - r_crank), P(xm + r_crank, crank_y + r_crank)],
                          outline=hexrgb(theme.white, 90 * pa), width=max(1, lw // 2))
            d.line([P(bx0 + 10 * k, crank_y), P(bx1 - 10 * k, crank_y)], fill=hexrgb(theme.white, 120 * pa), width=lw)
            # turbo
            tx, ty, tr = bx1 + 95 * k, top + 40 * k, 62 * k
            d.ellipse([P(tx - tr, ty - tr), P(tx + tr, ty + tr)], outline=W_, width=lw)
            d.ellipse([P(tx - 12 * k, ty - 12 * k), P(tx + 12 * k, ty + 12 * k)], fill=hexrgb(theme.accent, 255 * pa))
            spin = t * 2 * math.pi * 2.2
            for b in range(7):
                a = spin + b * 2 * math.pi / 7
                d.line([P(tx + 14 * k * math.cos(a), ty + 14 * k * math.sin(a)),
                        P(tx + (tr - 10 * k) * math.cos(a + 0.5), ty + (tr - 10 * k) * math.sin(a + 0.5))], fill=W_, width=lw)
            d.line([P(bx1, top + 40 * k), P(tx - tr, ty)], fill=W_, width=lw)
            # étiquettes techniques
            pl = phase(t, 1.0, 1.6) * g
            draw_tracked(d, P(tx - 50 * k, ty + tr + 16 * k), "TURBO", f_tag, hexrgb(theme.dim, 255 * pl), 4 * s * SS)
            draw_tracked(d, P(bx0 + 20 * k, top - 100 * k), "COMMON RAIL", f_tag, hexrgb(theme.accent, 255 * pl), 4 * s * SS)
        # titre + caractéristiques
        pb = phase(t, 0.8, 1.6)
        big = ti.get("big", "1.6 HDi")
        bw, bh = tracked_size(f_big, big, 4 * s * SS)
        by = (crank_y + 150 * k) * SS
        draw_tracked(d, ((W * SS - bw) / 2, by + (1 - pb) * 20 * s * SS), big, f_big, hexrgb(theme.white, 255 * pb * g), 4 * s * SS)
        y = by + bh + 30 * s * SS
        for r_, row in enumerate(rows):
            pr = phase(t, 1.3 + 0.25 * r_, 1.9 + 0.25 * r_)
            rw, rh = tracked_size(f_row, row, 2 * s * SS)
            draw_tracked(d, ((W * SS - rw) / 2, y), row, f_row, hexrgb(theme.dim, 255 * pr * g), 2 * s * SS)
            y += rh + 14 * s * SS
        save_layer(img, W, H, os.path.join(outdir, f"{i:04d}.png"))


# ------------------------------------------------------------------ vue de dessus
def render_topview(outdir, W, H, ti, dur, theme, s):
    """Voiture vue de dessus : champ de la caméra de recul + ondes des radars arrière."""
    s = s * ti.get("scale", 0.78)
    n = int(round(dur * FPS))
    cx, cy = W / 2, H * ti.get("y", 0.45)
    L, Wd = 860 * s, 380 * s          # longueur / largeur de la carrosserie
    fy, ry = cy - L / 2, cy + L / 2   # avant (haut) / arrière (bas)
    for i in range(n):
        t = i / FPS
        g = 1.0 - phase(t, dur - 0.5, dur)
        img = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        P = lambda x, y: (x * SS, y * SS)
        lw = max(2, int(2.6 * s * SS))
        _header(d, W, H, s, theme, ti.get("kicker", "VUE DE DESSUS"), ti.get("title", "Aides au parking"), t, g, 0.07)
        pc = phase(t, 0.2, 1.0) * g
        Wc = hexrgb(theme.white, 235 * pc)
        # champ caméra (sous la voiture : éventail vers l'arrière)
        pf = phase(t, 1.0, 1.8) * g
        if pf > 0:
            R = 520 * s * pf
            fov = ti.get("fov", 140)
            a0, a1 = 90 - fov / 2, 90 + fov / 2
            for j in range(10, 0, -1):
                rr = R * j / 10
                d.pieslice([P(cx - rr, ry - rr), P(cx + rr, ry + rr)], a0, a1,
                           fill=hexrgb(theme.accent, (8 + 3 * (10 - j)) * pf))
            sweep = a0 + (a1 - a0) * (0.5 + 0.5 * math.sin(t * 1.8))
            d.line([P(cx, ry), P(cx + R * math.cos(math.radians(sweep)), ry + R * math.sin(math.radians(sweep)))],
                   fill=hexrgb(theme.accent, 200 * pf), width=lw)
            for a in (a0, a1):
                d.line([P(cx, ry), P(cx + R * math.cos(math.radians(a)), ry + R * math.sin(math.radians(a)))],
                       fill=hexrgb(theme.accent, 140 * pf), width=max(1, lw // 2))
        # caméra avant (derrière le rétroviseur) : cône étroit vers l'avant
        if ti.get("front_camera", True):
            pfc = phase(t, 2.6, 3.3) * g
            if pfc > 0:
                fcx, fcy = cx, fy + 0.31 * L
                R2 = 560 * s * pfc
                for j in range(8, 0, -1):
                    rr = R2 * j / 8
                    d.pieslice([P(fcx - rr, fcy - rr), P(fcx + rr, fcy + rr)], 245, 295,
                               fill=hexrgb(theme.accent, (6 + 4 * (8 - j)) * pfc))
                d.ellipse([P(fcx - 9 * s, fcy - 9 * s), P(fcx + 9 * s, fcy + 9 * s)], fill=hexrgb(theme.accent, 255 * pfc))
        # radars : capteurs sur le bouclier + ondes
        pr = phase(t, 1.6, 2.2) * g
        sensors = [(-0.36, 0.0), (-0.13, 0.03), (0.13, 0.03), (0.36, 0.0)]
        if pr > 0:
            for sx, sy in sensors:
                px, py = cx + sx * Wd, ry - 6 * s + sy * 40 * s
                for w_ in range(3):
                    ph = ((t * 0.9 + w_ / 3) % 1.0)
                    rr = (30 + 150 * ph) * s
                    d.arc([P(px - rr, py - rr), P(px + rr, py + rr)], 45, 135,
                          fill=hexrgb("#FFFFFF", 200 * (1 - ph) * pr), width=lw)
                d.ellipse([P(px - 7 * s, py - 7 * s), P(px + 7 * s, py + 7 * s)], fill=hexrgb(theme.accent, 255 * pr))
        # carrosserie
        if pc > 0:
            body = [P(cx - Wd / 2, fy), P(cx + Wd / 2, ry)]
            d.rounded_rectangle(body, radius=int(130 * s * SS), fill=hexrgb("#0B0F16", 200 * pc), outline=Wc, width=lw)
            # roues
            for wx in (-1, 1):
                for wy in (fy + 0.2 * L, ry - 0.2 * L):
                    d.rounded_rectangle([P(cx + wx * Wd / 2 - 16 * s, wy - 55 * s), P(cx + wx * Wd / 2 + 16 * s, wy + 55 * s)],
                                        radius=int(8 * s * SS), fill=hexrgb("#1B222D", 255 * pc), outline=Wc, width=max(1, lw // 2))
            # pare-brise, toit, lunette
            ws = [P(cx - Wd * 0.40, fy + 0.30 * L), P(cx + Wd * 0.40, fy + 0.30 * L),
                  P(cx + Wd * 0.34, fy + 0.40 * L), P(cx - Wd * 0.34, fy + 0.40 * L)]
            d.polygon(ws, fill=hexrgb(theme.accent, 60 * pc), outline=Wc)
            d.rounded_rectangle([P(cx - Wd * 0.36, fy + 0.40 * L), P(cx + Wd * 0.36, ry - 0.20 * L)],
                                radius=int(30 * s * SS), outline=hexrgb(theme.white, 150 * pc), width=max(1, lw // 2))
            rw_ = [P(cx - Wd * 0.34, ry - 0.20 * L), P(cx + Wd * 0.34, ry - 0.20 * L),
                   P(cx + Wd * 0.38, ry - 0.11 * L), P(cx - Wd * 0.38, ry - 0.11 * L)]
            d.polygon(rw_, fill=hexrgb(theme.accent, 60 * pc), outline=Wc)
            # rétroviseurs
            for sx in (-1, 1):
                mx = cx + sx * (Wd / 2 + 22 * s)
                d.ellipse([P(mx - 24 * s, fy + 0.31 * L - 14 * s), P(mx + 24 * s, fy + 0.31 * L + 14 * s)], outline=Wc, width=max(1, lw // 2))
            # capot : nervures
            for sx in (-0.22, 0.22):
                d.line([P(cx + sx * Wd, fy + 0.06 * L), P(cx + sx * Wd * 1.2, fy + 0.29 * L)], fill=hexrgb(theme.white, 90 * pc), width=max(1, lw // 2))
            # caméra
            d.ellipse([P(cx - 10 * s, ry - 22 * s), P(cx + 10 * s, ry - 2 * s)], fill=hexrgb(theme.accent, 255 * pc))
        # étiquettes
        p1 = phase(t, 1.5, 2.1) * g
        if p1 > 0:
            lx = cx + Wd / 2 + 60 * s
            d.line([P(cx + 12 * s, ry - 12 * s), P(lx - 10 * s, ry - 120 * s)], fill=hexrgb(theme.white, 220 * p1), width=lw)
            d.line([P(lx - 10 * s, ry - 120 * s), P(W - 40 * s, ry - 120 * s)], fill=hexrgb(theme.white, 220 * p1), width=lw)
            _label(d, s, theme, lx, ry - 130 * s, "CAMÉRA", "de recul", p1)
        p2 = phase(t, 2.2, 2.8) * g
        if p2 > 0:
            lx = cx - Wd / 2 - 60 * s
            sx = cx + sensors[0][0] * Wd
            d.line([P(sx, ry - 6 * s), P(lx + 10 * s, ry - 120 * s)], fill=hexrgb(theme.white, 220 * p2), width=lw)
            d.line([P(lx + 10 * s, ry - 120 * s), P(40 * s, ry - 120 * s)], fill=hexrgb(theme.white, 220 * p2), width=lw)
            _label(d, s, theme, lx, ry - 130 * s, "RADARS", "de recul", p2, align="right")
        p3 = phase(t, 3.0, 3.6) * g
        if p3 > 0 and ti.get("front_camera", True):
            fcx, fcy = cx, fy + 0.31 * L
            lx = cx + Wd / 2 + 60 * s
            d.line([P(fcx + 10 * s, fcy - 6 * s), P(lx - 10 * s, fcy - 140 * s)], fill=hexrgb(theme.white, 220 * p3), width=lw)
            d.line([P(lx - 10 * s, fcy - 140 * s), P(W - 40 * s, fcy - 140 * s)], fill=hexrgb(theme.white, 220 * p3), width=lw)
            _label(d, s, theme, lx, fcy - 150 * s, "CAMÉRA", "avant", p3)
        save_layer(img, W, H, os.path.join(outdir, f"{i:04d}.png"))


# ------------------------------------------------------------------ compteur 360°
def render_orbit(outdir, W, H, ti, dur, theme, s):
    n = int(round(dur * FPS))
    cx, cy, R = W / 2, H * ti.get("y", 0.86), 70 * s
    a0, a1 = ti.get("from", 0), ti.get("to", 180)
    f_num = ImageFont.truetype(F_LIGHT, int(34 * s * SS))
    f_lab = ImageFont.truetype(F_SEMI, int(20 * s * SS))
    label = ti.get("label", "VUE 360°")
    for i in range(n):
        t = i / FPS
        g = _fade(t, dur)
        img = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        P = lambda x, y: (x * SS, y * SS)
        lw = max(2, int(3 * s * SS))
        ang = a0 + (a1 - a0) * min(1.0, t / max(0.1, dur - 0.5))
        box = [P(cx - R, cy - R), P(cx + R, cy + R)]
        d.ellipse(box, outline=hexrgb(theme.white, 70 * g), width=lw)
        for tick in range(0, 360, 30):
            a = math.radians(tick - 90)
            d.line([P(cx + (R + 8 * s) * math.cos(a), cy + (R + 8 * s) * math.sin(a)),
                    P(cx + (R + 16 * s) * math.cos(a), cy + (R + 16 * s) * math.sin(a))],
                   fill=hexrgb(theme.white, 110 * g), width=max(1, lw // 2))
        d.arc(box, -90, -90 + ang, fill=hexrgb(theme.accent, 255 * g), width=lw * 2)
        a = math.radians(ang - 90)
        d.ellipse([P(cx + R * math.cos(a) - 8 * s, cy + R * math.sin(a) - 8 * s),
                   P(cx + R * math.cos(a) + 8 * s, cy + R * math.sin(a) + 8 * s)], fill=hexrgb(theme.white, 255 * g))
        num = f"{int(ang) % 361}°"
        nw, nh = tracked_size(f_num, num, 1 * s * SS)
        draw_tracked(d, (cx * SS - nw / 2, cy * SS - nh / 2 - 4 * s * SS), num, f_num, hexrgb(theme.white, 255 * g), 1 * s * SS)
        lw_, _ = tracked_size(f_lab, label, 6 * s * SS)
        draw_tracked(d, (cx * SS - lw_ / 2, (cy + R + 34 * s) * SS), label, f_lab, hexrgb(theme.white, 235 * g), 6 * s * SS)
        save_layer(img, W, H, os.path.join(outdir, f"{i:04d}.png"))


# ------------------------------------------------------------------ logo / image
def render_image(outdir, W, H, ti, dur, theme, s):
    n = int(round(dur * FPS))
    path = ti["file"]
    if not os.path.isabs(path):
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), path)
    logo = Image.open(path).convert("RGBA")
    w = int(ti.get("width", 0.3) * W)
    logo = logo.resize((w, int(logo.height * w / logo.width)), Image.LANCZOS)
    x, y = int(ti.get("x", 0.5) * W - logo.width / 2), int(ti.get("y", 0.2) * H - logo.height / 2)
    for i in range(n):
        t = i / FPS
        g = _fade(t, dur, 0.0, 0.8)
        frame = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        lg = logo.copy()
        lg.putalpha(lg.getchannel("A").point(lambda v: int(v * g)))
        sc = 0.94 + 0.06 * ease(t / 1.2)
        if sc < 1:
            lg = lg.resize((max(1, int(lg.width * sc)), max(1, int(lg.height * sc))), Image.LANCZOS)
        frame.alpha_composite(lg, (x + (logo.width - lg.width) // 2, y + (logo.height - lg.height) // 2))
        frame.save(os.path.join(outdir, f"{i:04d}.png"), compress_level=1)

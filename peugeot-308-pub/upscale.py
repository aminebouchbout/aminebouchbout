#!/usr/bin/env python3
"""
Upscaling IA (Real-ESRGAN, modèle realesr-general-x4v3) d'une vidéo, image par image, sur CPU.
Les poids se téléchargent ici :
  https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesr-general-x4v3.pth

Usage : python3 upscale.py entree.mp4 sortie.mp4 --weights realesr-general-x4v3.pth [--width 1080]
"""
import argparse, json, subprocess, sys, time
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

class SRVGGNetCompact(nn.Module):
    def __init__(self, num_in_ch=3, num_out_ch=3, num_feat=64, num_conv=32, upscale=4):
        super().__init__()
        self.upscale = upscale
        self.body = nn.ModuleList()
        self.body.append(nn.Conv2d(num_in_ch, num_feat, 3, 1, 1))
        self.body.append(nn.PReLU(num_parameters=num_feat))
        for _ in range(num_conv):
            self.body.append(nn.Conv2d(num_feat, num_feat, 3, 1, 1))
            self.body.append(nn.PReLU(num_parameters=num_feat))
        self.body.append(nn.Conv2d(num_feat, num_out_ch * upscale * upscale, 3, 1, 1))
        self.upsampler = nn.PixelShuffle(upscale)

    def forward(self, x):
        out = x
        for m in self.body:
            out = m(out)
        out = self.upsampler(out)
        return out + F.interpolate(x, scale_factor=self.upscale, mode="nearest")

def probe(path):
    d = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v:0",
        "-show_entries", "stream=width,height,avg_frame_rate", "-of", "json", path]))["streams"][0]
    n, m = d["avg_frame_rate"].split("/")
    return int(d["width"]), int(d["height"]), f"{n}/{m}"

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src"); ap.add_argument("dst")
    ap.add_argument("--weights", required=True)
    ap.add_argument("--width", type=int, default=1080, help="largeur finale (hauteur proportionnelle)")
    args = ap.parse_args()

    torch.set_num_threads(torch.get_num_threads())
    net = SRVGGNetCompact()
    sd = torch.load(args.weights, map_location="cpu")
    sd = sd.get("params_ema", sd.get("params", sd))
    net.load_state_dict(sd, strict=True); net.eval()
    w, h, fps = probe(args.src)
    ow = args.width; oh = int(round(h * ow / w / 2) * 2)
    dec = subprocess.Popen(["ffmpeg", "-v", "error", "-i", args.src, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                           stdout=subprocess.PIPE)
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
                            "-s", f"{ow}x{oh}", "-r", fps, "-i", "-", "-i", args.src,
                            "-map", "0:v", "-map", "1:a?", "-c:a", "copy",
                            "-c:v", "libx264", "-preset", "slow", "-crf", "12", "-pix_fmt", "yuv420p", args.dst],
                           stdin=subprocess.PIPE)
    fs = w * h * 3; i = 0; t0 = time.time()
    with torch.inference_mode():
        while True:
            buf = dec.stdout.read(fs)
            if len(buf) < fs:
                break
            x = torch.from_numpy(np.frombuffer(buf, np.uint8).reshape(h, w, 3).copy()).permute(2, 0, 1)[None].float() / 255
            y = net(x).clamp(0, 1)
            y = F.interpolate(y, size=(oh, ow), mode="bicubic", align_corners=False, antialias=True).clamp(0, 1)
            enc.stdin.write((y[0].permute(1, 2, 0).numpy() * 255 + 0.5).astype(np.uint8).tobytes())
            i += 1
            if i % 30 == 0:
                print(f"  {i} images  ({(time.time()-t0)/i:.2f} s/image)", flush=True)
    enc.stdin.close(); enc.wait(); dec.wait()
    print(f"OK {args.dst} : {i} images, {ow}x{oh}")

if __name__ == "__main__":
    main()

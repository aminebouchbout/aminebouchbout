#!/bin/bash
# usage: mux.sh <reel_dir>
d=$1
python3 audio.py "$d" && ffmpeg -loglevel error -y -i "$d/video-only.mp4" -i "$d/audio.wav" -filter:a "loudnorm=I=-14:TP=-1.5:LRA=11" -c:v copy -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart "$d/reel.mp4" && echo "muxed $d"

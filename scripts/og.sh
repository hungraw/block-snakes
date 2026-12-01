#!/bin/sh
# Captures public/og.png from the running dev server (npm run dev).
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu-sandbox --use-angle=swiftshader --enable-unsafe-swiftshader \
  --hide-scrollbars --window-size=1200,630 --virtual-time-budget=6000 \
  --screenshot="$(dirname "$0")/../public/og.png" "http://127.0.0.1:5191/?w=0&s=4&og"

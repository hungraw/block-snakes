#!/bin/sh
# Captures public/og.png from the running dev server (npm run dev): a boss shot with the title card on top.
cd "$(dirname "$0")"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
"$CHROME" --headless=new --use-angle=swiftshader --enable-unsafe-swiftshader --autoplay-policy=no-user-gesture-required --hide-scrollbars --window-size=1200,630 \
  --virtual-time-budget=12000 --screenshot=.og-plain.png "http://127.0.0.1:5191/?w=0&s=boss&og"
"$CHROME" --headless=new --allow-file-access-from-files --hide-scrollbars --window-size=1200,630 \
  --virtual-time-budget=2000 --screenshot=../public/og.png "file://$PWD/og-card.html"
rm .og-plain.png

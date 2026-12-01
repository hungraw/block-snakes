# Block Snakes

A free typing game for kids who are just starting out. You ride a wooden toy train around a playroom and knock the letter blocks off wooden snakes by typing the letters.

Play it at https://block-snakes.pages.dev

Made for [poidh bounty #1573](https://poidh.xyz/base/bounty/1573).

![Block Snakes: a wooden snake carrying the word dad beside the toy track](public/og.png)

## How it plays

- Each snake carries a letter or a word as alphabet blocks. Type them to knock the blocks off.
- The game starts with only `f` and `j`, then adds a few keys at a time: the home row, the top row, the bottom row and the space bar.
- Every world ends with a boss in three stages: knock off its armor, type its words, then stop its dash toward the train.
- A wrong key never costs a life. The snake hisses and the right key stays lit on the screen keyboard.
- A voice reads every letter and word, and names the finger to use, so kids who cannot read yet can still play.
- The on-screen keyboard and hands are colored by finger. After two misses in a row, or a few seconds without typing, the game shows the key and the finger again.
- Each stop gives up to three stars. Fewer mistakes mean more stars, and progress is saved on the device.

## Grown-ups panel

Turn sound, voice and music on or off, slow down the bosses, switch to capital letters, hide the finger guide, open every stop or start again. There are no ads, no accounts and no tracking. Nothing leaves the device.

## Run it locally

```sh
npm install
npm run dev
```

`npm run build` writes a static site to `dist/`.

## How it is made

- [three.js](https://threejs.org) for the 3D scene, with every model built in code. There are no image or model files besides the font.
- Sound effects and the music box are synthesized with the Web Audio API.
- The voice lines were recorded with ElevenLabs and are stored in `public/voice/`. `npm run voice` makes any missing lines and needs an ElevenLabs API key in `~/.config/elevenlabs/api_key`.
- `npm run og` captures the share image from the running dev server with headless Chrome.
- The font is [ABeeZee](https://fonts.google.com/specimen/ABeeZee) (SIL Open Font License).

## License

MIT

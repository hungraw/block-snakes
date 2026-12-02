<p align="center">
  <img src="public/og.png" alt="Block Snakes: a green boss snake with letter blocks on its back beside a wooden toy train track" width="720">
</p>

<h1 align="center">Block Snakes</h1>

<p align="center">
  A typing game for kids aged 5 to 7. Snakes have taken over the playroom, and the only way to stop them is the keyboard.<br>
  <a href="https://block-snakes.pages.dev"><b>Play it here</b></a> · made for <a href="https://poidh.xyz/base/bounty/1573">poidh bounty #1573</a>
</p>

## How it plays

You ride a toy train around a playroom. Each snake carries a letter or a word as alphabet blocks, and every correct key fires a block from the cannon and knocks one off. The snake flinches, the blocks fly, and the snake eventually gives up and goes home.

- **Starts with `f` and `j`.** New keys arrive a few at a time: the home row, the top row, the bottom row, then the space bar.
- **A boss in every world.** Knock off its armor, type its words, then stop it before it reaches the train.
- **No lives to lose.** A wrong key only makes the snake hiss, and the right key stays lit.
- **It talks.** A voice reads every letter and word and names the finger to use, so kids who cannot read yet can still play. Every line also shows on screen.
- **Stars, not scores.** Up to three per stop, saved on the device.

Grown-ups get a small panel to turn sound, voice and music on or off, slow the bosses down, switch to capital letters or start again. No ads, no accounts, no tracking. Esc pauses.

## Run it

```sh
npm install
npm run dev     # http://127.0.0.1:5191
npm run build   # static site in dist/
```

## How it is made

- [three.js](https://threejs.org) for the 3D scene. Every model, from the snakes to the furniture, is built in code. There are no image or model files besides the font.
- Sound effects and the music box are synthesized with the Web Audio API.
- Voice lines were recorded with ElevenLabs and live in `public/voice/`. `npm run voice` makes any missing lines (needs a key in `~/.config/elevenlabs/api_key`).
- `npm run og` captures the share image from the running dev server.
- Font: [ABeeZee](https://fonts.google.com/specimen/ABeeZee) (SIL Open Font License).

MIT licensed. No snakes were harmed.

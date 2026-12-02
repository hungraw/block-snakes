// Generates the game's voice clips with ElevenLabs: a narrator, the talking snakes and the bosses.
// Skips clips that already exist. Writes src/pools.json with how many clips each random pool has.
// Usage: node scripts/voice.mjs [--dry]
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { WORLDS, FINGER_NAME } from '../src/levels.js';

const VOICE = 'cgSgspJ2msm6clMCkdW9'; // Jessica: playful, bright, warm
const OUT = new URL('../public/voice/', import.meta.url);
mkdirSync(OUT, { recursive: true });

const cap = (s) => s[0].toUpperCase() + s.slice(1);
export const lines = {};
// a, e, g and y alone get misread (as 'ah', 'yeah'), so they are named in full
for (const k of 'abcdefghijklmnopqrstuvwxyz') lines[`l_${k}`] = 'aegy'.includes(k) ? `Letter ${k.toUpperCase()}.` : 'nk'.includes(k) ? `${k.toUpperCase()}!` : `${k.toUpperCase()}.`;
const words = new Set();
for (const w of WORLDS) {
  for (const s of w.stops) s.items.filter((x) => x.length > 1).forEach((x) => words.add(x));
  w.boss.words.forEach((x) => words.add(x));
  lines[`world_${w.id}`] = `${w.name}!`;
  lines[`boss_${w.id}`] = `Uh oh! It's ${w.boss.name}!`;
}
for (const x of words) lines[`w_${x.replace(/ /g, '_')}`] = `${cap(x)}.`;
FINGER_NAME.forEach((n, i) => (lines[`fg_${i}`] = i === 8 ? 'Use your thumb on the space bar.' : `Use your ${n}.`));
Object.assign(lines, {
  p_0: 'Yes!', p_1: 'Great job!', p_2: 'Super!', p_3: 'Wow!', p_4: 'You got it!', p_5: 'Nice one!',
  m_0: 'Oops! Find the bright key.', m_1: 'Try again!',
  hello: 'Hi! Press the letter on the snake!',
  armour: 'Knock off its blocks!', bosswords: 'Now type its words!', dash: "It's coming! Quick!",
  bosswin: 'You beat it! Hooray!', stopdone: 'All done! Choo choo!', combo: 'Full steam ahead!',
});

// Random pools: more ways to say the same thing, so the game does not repeat itself.
const pool = (id, list, start = 0) => list.forEach((t, i) => (lines[`${id}_${i + start}`] = t));
pool('p', ['Amazing!', 'Brilliant!', 'Look at you go!', 'Awesome typing!', 'Bonk!', 'High five!', 'So fast!', 'Woo hoo!', 'Bullseye!', 'Keep it up!'], 6);
pool('m', ['Almost!', 'Not that one.', 'So close!', 'Have another go!', 'Look for the glowing key.'], 2);
const SHORT = ['Left little finger!', 'Left ring finger!', 'Left middle finger!', 'Left pointer finger!', 'Right pointer finger!', 'Right middle finger!', 'Right ring finger!', 'Right little finger!', 'Thumb on the space bar!'];
pool('fgb', SHORT);
pool('go', ['Here come the snakes!', 'All aboard!', 'Snakes ahead!', 'Next stop!']);
pool('row', ['Five in a row!', 'On a roll!', 'Ten in a row!']);
Object.assign(lines, { bossarmour: 'Its blocks are gone!', bosslast: 'One more!' });

// Talking snakes and bosses: silly and cheeky, never scary.
const SNAKE = { voice: 'FGY2WhTYpPnrIDTdsKH5', stability: 0.3, style: 0.8 }; // Laura: quirky
const BOSS = { voice: 'SOYHLrjzK2X1ezoPC6cr', stability: 0.35, style: 0.7 }; // Harry: animated warrior
const voiced = {};
const spool = (id, list, who) => list.forEach((t, i) => { lines[`${id}_${i}`] = t; voiced[`${id}_${i}`] = who; });
spool('sn', ['Hiss! Can you catch me?', 'Hello! What letter am I?', 'Bet you can\'t type me!', 'Ssslither slither!', 'Peekaboo!', 'Here I come!'], SNAKE);
spool('sh', ['Ow!', 'Hey!', 'Eek!', 'Oof!', 'My block!', 'Wobble!'], SNAKE);
spool('sm', ['Hee hee! Missed me!', 'Nope! Not that one!', 'Ssso close!'], SNAKE);
spool('sg', ['You got me!', 'Oh no, my blocks!', 'Too fast for me!', 'Bye bye!', 'I\'m all wobbly!'], SNAKE);
spool('sy', ['Yawn... I\'m waiting!', 'Hello? Are you there?'], SNAKE);
for (const w of WORLDS) {
  const n = w.boss.name;
  spool(`bi_${w.id}`, [`I am ${n}! Hissss!`], BOSS);
}
spool('bh', ['Hey! My armour!', 'Ouch!', 'Grrr!'], BOSS);
spool('bg', ['Noooo! You beat me!', 'Hiss! Next time!'], BOSS);

// make clips that are missing or whose text changed; bump VOICE_V in src/audio.js after
const old = existsSync(new URL('lines.json', OUT)) ? JSON.parse(readFileSync(new URL('lines.json', OUT), 'utf8')) : {};
const todo = Object.entries(lines).filter(([id, t]) => !existsSync(new URL(`${id}.mp3`, OUT)) || old[id] !== t);
const chars = todo.reduce((a, [, t]) => a + t.length, 0);
console.log(`${Object.keys(lines).length} lines, ${todo.length} to make, ${chars} characters`);
if (process.argv.includes('--dry')) process.exit(0);

const key = readFileSync(`${homedir()}/.config/elevenlabs/api_key`, 'utf8').trim();
for (const [id, text] of todo) {
  const who = voiced[id] || { voice: VOICE, stability: 0.45, style: 0.45 };
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${who.voice}?output_format=mp3_44100_64`, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, model_id: 'eleven_multilingual_v2', voice_settings: { stability: who.stability, similarity_boost: 0.8, style: who.style, use_speaker_boost: true } }),
  });
  if (!res.ok) { console.error(id, res.status, await res.text()); process.exit(1); }
  writeFileSync(new URL(`${id}.mp3`, OUT), Buffer.from(await res.arrayBuffer()));
  process.stdout.write('.');
}
writeFileSync(new URL('lines.json', OUT), JSON.stringify(lines, null, 1));
const pools = {};
// pools count the clips that exist, so a missing clip is never asked for
for (const id of readdirSync(OUT).filter((f) => f.endsWith('.mp3')).map((f) => f.slice(0, -4))) { const m = id.match(/^(.*)_(\d+)$/); if (m && !/^(fg|l|w)$/.test(m[1])) pools[m[1]] = Math.max(pools[m[1]] || 0, +m[2] + 1); }
writeFileSync(new URL('../src/pools.json', import.meta.url), JSON.stringify(pools));
console.log('\ndone');

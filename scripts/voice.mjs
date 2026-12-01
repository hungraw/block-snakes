// Generates the game's voice clips with ElevenLabs. Skips clips that already exist.
// Usage: node scripts/voice.mjs [--dry]
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { WORLDS, LETTER_SAY, FINGER_NAME } from '../src/levels.js';

const VOICE = 'cgSgspJ2msm6clMCkdW9'; // Jessica: playful, bright, warm
const OUT = new URL('../public/voice/', import.meta.url);
mkdirSync(OUT, { recursive: true });

const cap = (s) => s[0].toUpperCase() + s.slice(1);
export const lines = {};
for (const [k, say] of Object.entries(LETTER_SAY)) lines[`l_${k}`] = `${cap(say)}.`;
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

const todo = Object.entries(lines).filter(([id]) => !existsSync(new URL(`${id}.mp3`, OUT)));
const chars = todo.reduce((a, [, t]) => a + t.length, 0);
console.log(`${Object.keys(lines).length} lines, ${todo.length} to make, ${chars} characters`);
if (process.argv.includes('--dry')) process.exit(0);

const key = readFileSync(`${homedir()}/.config/elevenlabs/api_key`, 'utf8').trim();
for (const [id, text] of todo) {
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}?output_format=mp3_44100_64`, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, model_id: 'eleven_multilingual_v2', voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.45, use_speaker_boost: true } }),
  });
  if (!res.ok) { console.error(id, res.status, await res.text()); process.exit(1); }
  writeFileSync(new URL(`${id}.mp3`, OUT), Buffer.from(await res.arrayBuffer()));
  process.stdout.write('.');
}
writeFileSync(new URL('lines.json', OUT), JSON.stringify(lines, null, 1));
console.log('\ndone');

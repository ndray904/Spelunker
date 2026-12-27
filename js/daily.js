// The Daily Run: one twist a day, the same for everyone, with one attempt that counts.
import { rng, hash } from './dungeon.js';

// good and bad are shown on the briefing screen. fx is read by the game; anything left out keeps its normal value.
export const TWISTS = [
  { id: 'endless', name: 'The Endless Trance', good: 'Your Trance never fades, and wounds do not cost you any.', bad: 'You carry only three flames.', fx: { hp: 3, noFade: 1 } },
  { id: 'trials', name: 'The Gauntlet', good: 'Every Trial leaves you a gift.', bad: 'Every chamber is a Trial, except the one that holds the well.', fx: { trials: 1 } },
  { id: 'glass', name: 'The Glass Pick', good: 'Your strikes hit twice as hard.', bad: 'Every wound costs you two flames.', fx: { strike: 2, wound: 2 } },
  { id: 'dark', name: 'The Dying Lamp', good: 'You strike 30% harder in the dark.', bad: 'Your lamp reaches about half as far.', fx: { lamp: .52, strike: 1.3 } },
  { id: 'dashes', name: 'Four Winds', good: 'You can dash four times before you need to rest.', bad: 'Your strikes are 25% weaker.', fx: { dash: 4, strike: .75 } },
  { id: 'pauper', name: 'The Empty Altar', good: 'Every altar adds one more flame to carry, and lights it.', bad: 'The gods are silent. There are no gifts today.', fx: { altar: 'flame' } },
  { id: 'sun', name: 'The Second Sun', good: 'Your flare starts full and charges four times as fast.', bad: 'Your strikes are half as strong.', fx: { flare: 4, strike: .5, full: 1 } },
  { id: 'swarm', name: 'The Swarm', good: 'Regular foes have about half their usual health.', bad: 'There are about twice as many of them.', fx: { crowd: 2, foeHp: .55 } },
  { id: 'slip', name: 'The Slipstream', good: 'Slipping through an attack gives back a dash and twice the Trance.', bad: 'Enemy shots fly 35% faster.', fx: { slip: 1, shots: 1.35 } },
  { id: 'souls', name: 'The Lost Procession', good: 'You start with two gifts.', bad: 'Foes from all three worlds wander every floor.', fx: { souls: 1, start: 2 } },
  { id: 'heir', name: 'The Inheritance', good: 'You start with five gifts.', bad: 'You find no more. Altars only relight two flames.', fx: { start: 5, altar: 'heal' } },
  { id: 'quick', name: 'The Quickening', good: 'You move, strike, and dash 20% faster.', bad: 'So does everything else.', fx: { time: 1.2 } },
];

const pad = n => String(n).padStart(2, '0');
export const keyOf = d => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`; // local date, so it turns over at midnight where you are
const dayNo = d => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
const order = c => { const r = rng(hash('twist', c)); return r.shuffle(TWISTS.map((_, i) => i)); };

// Every twist comes up once before any repeats, and never two days running
export function today(now = new Date()) {
  const n = dayNo(now), c = Math.floor(n / TWISTS.length), o = order(c); if (o[0] === order(c - 1)[TWISTS.length - 1]) o.push(o.shift());
  const y = new Date(now); y.setDate(y.getDate() - 1); const end = new Date(now); end.setHours(24, 0, 0, 0); const left = Math.max(1, Math.ceil((end - now) / 6e4));
  return { key: keyOf(now), prev: keyOf(y), seed: +keyOf(now), twist: TWISTS[o[n % TWISTS.length]], date: now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }), left: left >= 60 ? `${left / 60 | 0} hr ${left % 60} min` : `${left} min` };
}
export const clock = t => `${t / 60 | 0}:${pad(t % 60 | 0)}`;
export function shareText(e) {
  const d = new Date(+e.key.slice(0, 4), +e.key.slice(4, 6) - 1, +e.key.slice(6)), url = /github\.io$/.test(location.hostname) ? '\n' + location.origin + location.pathname : '';
  return `Spelunker Daily Run, ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}\nTwist: ${e.twist}\nScore: ${e.score.toLocaleString('en-US')}\n${e.won ? 'Reached the bottom' : `Fell at depth ${e.depth} of 9${e.by ? ` to ${e.by}` : ''}`} in ${clock(e.t)}\nCan you go deeper?${url}`;
}

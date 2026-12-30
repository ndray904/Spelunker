// Everything you would tune or rewrite without touching the engine:
// acts and palettes, creatures, gifts, lanterns, and the story.

export const ACTS = [
  { name: 'The Labyrinth', line: 'Someone built this to keep a child in.', line2: 'The marks on the wall are yours.',
    cols: ['#1a2be0', '#d11fae', '#ffab14'], root: 45, scale: [0, 1, 4, 5, 7, 8, 10],
    foes: ['shade', 'calf', 'gorgon'], boss: 'asterion', others: ['talos', 'ariadne'] },
  { name: 'Xibalba', line: 'The lords of this place enjoy a game.', line2: 'They have already placed their bets.',
    cols: ['#00b894', '#5a1bd6', '#c9f52a'], root: 43, scale: [0, 2, 3, 5, 7, 8, 11],
    foes: ['bat', 'owl', 'skull', 'knife'], boss: 'camazotz', others: ['lords', 'macaw'] },
  { name: 'The Duat', line: 'The sun passes through here every night, afraid.', line2: 'The rope has started to hum.',
    cols: ['#0a4dff', '#ffc21a', '#f048c8'], root: 40, scale: [0, 1, 4, 5, 7, 8, 11],
    foes: ['jackal', 'eye', 'scarab', 'mummy'], boss: 'apep', others: ['ammit', 'ferryman'] },
];

// ai is the behaviour, everything else is tuning. cost is spawn budget.
export const FOES = {
  shade:   { name: 'a shade', ai: 'lunge', hp: 24, r: .45, sp: 3.4, cost: 1, wind: .46, reach: 3.3, dash: 14, rest: .7 },
  calf:    { name: 'a bronze calf', ai: 'charge', hp: 42, r: .6, sp: 2.4, cost: 2, wind: .62, dash: 16, rest: .9 },
  gorgon:  { name: 'a gorgon', ai: 'shoot', hp: 28, r: .5, sp: 2.2, cost: 2, wind: .7, fan: 3, spread: .3, bs: 5.9, every: 2.6 },
  bat:     { name: 'a bat', ai: 'swoop', hp: 13, r: .4, sp: 5.2, cost: 1, wind: .32, dash: 13, rest: .35, fly: 1 },
  owl:     { name: 'a messenger owl', ai: 'shoot', hp: 30, r: .5, sp: 3, cost: 2, wind: .6, fan: 1, burst: 4, spread: .1, bs: 7.8, every: 2.6, fly: 1 },
  skull:   { name: 'a skull', ai: 'ring', hp: 44, r: .6, sp: 1.6, cost: 3, wind: .65, fan: 12, bs: 4.8, every: 2.7 },
  knife:   { name: 'the House of Knives', ai: 'bounce', hp: 34, r: .55, sp: 5.6, cost: 2, wind: 0 },
  jackal:  { name: 'a jackal', ai: 'lunge', hp: 38, r: .5, sp: 5, cost: 2, wind: .34, reach: 4.4, dash: 18, rest: .5 },
  eye:     { name: 'an unblinking eye', ai: 'beam', hp: 36, r: .55, sp: 1.8, cost: 3, wind: .95, every: 2.3, fly: 1 },
  scarab:  { name: 'a scarab', ai: 'charge', hp: 50, r: .6, sp: 3.2, cost: 2, wind: .5, dash: 19, rest: .7 },
  mummy:   { name: 'the wrapped dead', ai: 'slam', hp: 70, r: .65, sp: 2.1, cost: 3, wind: .75, rest: .8, split: 'bat' },
  asterion:{ name: 'Asterion', title: 'Asterion, who was only a boy', sub: 'He was only a boy.', boss: 1, hp: 950, r: 1.25, sp: 3.2 },
  camazotz:{ name: 'Camazotz', title: 'Camazotz, who takes heads', sub: 'He takes heads.', boss: 1, hp: 1650, r: 1.15, sp: 5, fly: 1 },
  lost:    { name: 'someone who forgot', model: 'mirror', ai: 'lunge', hp: 34, r: .45, sp: 4.2, cost: 2, wind: .5, reach: 4, dash: 15, rest: .75 },
  lethe:   { name: 'Lethe', title: 'Lethe, the river you drank from', boss: 1, hp: 6200, r: 1, sp: 3.4, fly: 1 },
  echo:    { name: 'yourself', model: 'mirror', boss: 1, hp: 430, r: .5, sp: 5.2 },
  talos:   { name: 'Talos', title: 'Talos, who ran hot', sub: 'Bronze all the way through, but for one vein.', boss: 1, hp: 820, r: 1.3, sp: 2.5 },
  lords:   { name: 'One Death and Seven Death', title: 'One Death and Seven Death', sub: 'They enjoy a joke.', model: 'lord', boss: 1, hp: 1500, r: .95, sp: 4 },
  ariadne: { name: 'Ariadne', title: 'Ariadne, who held the thread', sub: 'She was the one left behind.', boss: 1, hp: 1150, r: 1, sp: 3.6 },
  macaw:   { name: 'Vucub Caquix', title: 'Vucub Caquix, who said he was the sun', sub: 'It was still dark then, so who could argue?', boss: 1, hp: 2000, r: 1.15, sp: 4.6, fly: 1 },
  ferryman: { name: 'The Ferryman', title: 'The Ferryman, who faces backward', sub: 'He asks for your name. He already knows it.', boss: 1, hp: 3700, r: 1.25, sp: 3.4 },
  queen:   { name: 'Ereshkigal', title: 'Ereshkigal, queen of the Great Below', sub: 'Seven gates. She keeps something at each one.', boss: 1, hp: 3800, r: 1.15, sp: 3.4 },
  ammit:   { name: 'Ammit', title: 'Ammit, who eats the heart', sub: 'She eats what the scales reject.', boss: 1, hp: 2900, r: 1.35, sp: 4.6 },
  apep:    { name: 'Apep', title: 'Apep, who swallows the light', sub: 'It swallows the light.', boss: 1, hp: 2900, r: 1.05, sp: 6.2 },
};

// A gift's colour is its kind, and it never changes with level or position.
export const CATS = {
  strike: ['Strike', '#ffc93a', '#0a0612'], dash: ['Dash', '#2cbcc8', '#0a0612'], flare: ['Flare', '#ff8426', '#0a0612'],
  flame: ['Flame', '#d92f55', '#ffffff'], ally: ['Ally', '#6ccb58', '#0a0612'], trance: ['Trance', '#8a5cf5', '#ffffff'], memory: ['Memory', '#e4e9ff', '#1a1140'],
};

// Memories come only from beating an Echo, once all twelve inscriptions are found.
export const MEMORIES = {
  lamp:   { name: 'The Dented Lamp', d: 'You carry one more flame, and two relight now.', p: 'M8 9h8v9H8zM6 18h12M9 9c0-4 6-4 6 0M12 3v2M11 12l2 2' },
  hand:   { name: 'The Other Hand', d: 'Each strike is repeated a moment later at half strength.', p: 'M4 19L13 9M11 5c4 0 6 3 6 6M8 21l9-10M15 7c4 0 6 3 6 6' },
  step:   { name: 'A Familiar Step', d: 'Each dash leaves an echo that bursts for 24.', p: 'M4 12h7M8 8l4 4-4 4M17 12h.1M17 6v2M17 16v2M21 9l-1 1M21 15l-1-1' },
  calm:   { name: 'The Long Breath', d: 'Losing a flame no longer costs you any Trance.', p: 'M3 9c4-4 8 4 12 0 2-2 5-2 6 0M3 15c4-4 8 4 12 0 2-2 5-2 6 0' },
  grudge: { name: 'An Old Grudge', d: 'You deal 35% more damage to bosses and Echoes.', p: 'M12 3l3 7h6l-5 4 2 7-6-4-6 4 2-7-5-4h6z' },
  slack:  { name: 'Slack in the Rope', d: 'The first wound on each floor costs you nothing.', p: 'M5 3v6c0 8 14 2 14 10a3 3 0 0 1-6 0c0-3 3-4 6-4' },
};

// max = how many times it can be taken. d(rank) describes what the next copy gives.
export const GIFTS = {
  thread:  { cat: 'dash', who: 'Ariadne', name: 'Red Thread', max: 3, d: r => `Your dash leaves a thread that cuts for ${14 * r}.`, p: 'M4 18c4-9 6 5 9-4s4-7 7-8M4 18a2 2 0 1 0 .1 0' },
  sandals: { cat: 'dash', who: 'Hermes', name: 'Stolen Sandals', max: 2, d: r => `${r > 1 ? 'Two more dashes' : 'One more dash'} before you need to rest.`, p: 'M4 15h11c3 0 5 1 5 3H4zM7 15V9M11 15c0-5-2-7-6-9 6 0 10 3 10 9' },
  gaze:    { cat: 'strike', who: 'Medusa', name: 'Borrowed Gaze', max: 3, d: r => `Your third strike turns foes to stone for ${(.8 * r).toFixed(1)}s.`, p: 'M3 12s4-6 9-6 9 6 9 6-4 6-9 6-9-6-9-6zM12 9v6M12 3v2M6 4l1 2M18 4l-1 2' },
  torches: { cat: 'ally', who: 'Hekate', name: 'Twin Torches', max: 3, d: r => `${r + 1} flames circle you and burn what they touch.`, p: 'M7 21V11M17 21V11M7 11c-3-3 0-5 0-8 3 3 3 6 0 8zM17 11c-3-3 0-5 0-8 3 3 3 6 0 8z' },
  seeds:   { cat: 'flame', who: 'Persephone', name: 'Six Seeds', max: 3, d: r => r === 3 ? 'Every cleared chamber relights one flame.' : `Every ${r === 1 ? 'third' : 'second'} cleared chamber relights one flame.`, p: 'M12 6c5 0 7 3 7 7a7 7 0 0 1-14 0c0-4 2-7 7-7zM12 6V3M9 3l3 3 3-3M10 12v2M14 12v2M12 15v2' },
  lyre:    { cat: 'strike', who: 'Orpheus', name: 'The Last Song', max: 3, d: r => `Your third strike sends out a note that hits for ${16 * r}.`, p: 'M7 4c-3 6-2 12 5 16 7-4 8-10 5-16M6 7h12M10 7v10M14 7v10' },
  ball:    { cat: 'ally', who: 'Hunahpu', name: 'The Ball Game', max: 3, d: r => `Each kill launches a seeking ball that hits for ${14 * r}.`, p: 'M12 8a5 5 0 1 0 .1 0M4 4l3 3M12 2v3M20 4l-3 3' },
  twin:    { cat: 'strike', who: 'Xbalanque', name: 'Jaguar Skin', max: 3, d: r => `Your strikes hit ${20 * r}% harder.`, p: 'M5 5l3 3h8l3-3v9c0 4-3 6-7 6s-7-2-7-6zM9 12h.1M15 12h.1M10 16h4' },
  axe:     { cat: 'strike', who: "K'awiil", name: 'Lightning Axe', max: 3, d: r => `Strikes arc to a second foe for ${6 * r}.`, p: 'M13 2L6 13h5l-2 9 9-12h-6z' },
  rain:    { cat: 'flare', who: 'Ixchel', name: 'Jar of Rain', max: 2, d: r => `Your Flare charges ${40 * r}% faster.`, p: 'M8 4h8M9 4c0 3-4 4-4 9s3 7 7 7 7-2 7-7-4-6-4-9M9 13v2M12 12v4M15 13v2' },
  feather: { cat: 'dash', who: "Ma'at", name: 'Feather of Truth', max: 3, d: r => `After a slip, your next strike hits ${1.5 + .5 * r} times as hard.`, p: 'M6 21C6 12 9 5 18 3c1 8-3 13-10 13M6 21l8-11' },
  hunger:  { cat: 'flame', who: 'Sekhmet', name: "Lion's Hunger", max: 3, d: r => `Every ${22 - 4 * r} kills relight one flame.`, p: 'M4 8l4-4 4 3 4-3 4 4-2 9-6 4-6-4zM9 12h.1M15 12h.1M10 16l2 1 2-1' },
  dawn:    { cat: 'flame', who: 'Khepri', name: 'Rolled Dawn', max: 1, d: () => 'Once, when your last flame goes out, three relight.', p: 'M12 5a4 4 0 1 0 .1 0M7 21c0-5 2-7 5-7s5 2 5 7zM4 14l4 2M20 14l-4 2M12 14v7' },
  ibis:    { cat: 'trance', who: 'Thoth', name: 'Perfect Count', max: 1, d: () => 'Trance fades half as fast, and a wound costs a quarter of it instead of half.', p: 'M5 5h14M7 5v14h10V5M10 9h4M10 12h4M10 15h2' },
  scale:   { cat: 'strike', who: 'Anubis', name: 'The Other Pan', max: 3, d: r => `Any harm you do finishes a lesser foe below ${10 + 10 * r}% life.`, p: 'M12 3v17M6 20h12M4 7h16M4 7l-2 6h5zM20 7l-3 6h5z' },
  paws:    { cat: 'strike', who: 'Bastet', name: 'Soft Paws', max: 3, d: r => `You strike ${14 * r}% faster and walk ${5 * r}% faster.`, p: 'M12 12c4 0 6 3 6 5s-2 3-3 3-2-1-3-1-2 1-3 1-3-1-3-3 2-5 6-5zM6 9h.1M10 6h.1M14 6h.1M18 9h.1' },
  barque:  { cat: 'flare', who: 'Ra', name: 'Night Boat', max: 2, d: r => `Your Flare reaches ${25 * r}% further and burns ${50 * r}% hotter.`, p: 'M3 14c3 6 15 6 18 0M3 14l-1-4M21 14l1-4M5 15h14M12 5a3 3 0 1 0 .1 0' },
};

// Trance: each level keeps the bonuses below it. Losing a flame costs half your meter.
export const TRANCE = [
  { name: 'Awake', d: 'No bonus yet.' },
  { name: 'Heavy Hands', d: 'Strikes hit harder, and harder again at each level.' },
  { name: 'Long Reach', d: 'Strikes reach 25% further.' },
  { name: 'Quick Hands', d: 'You strike 20% faster, and dashes recharge 40% faster.' },
  { name: 'Lamplight', d: 'Every third strike throws a bolt of light through your foes.' },
];

export const LANTERNS = [
  { id: 'carbide', name: 'Carbide Lamp', d: 'Six flames. Nothing strange about it.', need: '', hp: 6 },
  { id: 'bone', name: 'Bone Lantern', d: 'Four flames. Your Trance never drops below ×3, so you always hit harder and reach further.', need: 'Reach Xibalba', hp: 4 },
  { id: 'spool', name: 'Spool of Thread', d: 'Five flames. You start with one gift.', need: 'Find six inscriptions', hp: 5 },
  { id: 'sun', name: 'Sun Disk', d: 'Five flames. Your Flare starts full and fills twice as fast.', need: 'Reach the bottom', hp: 5 },
  { id: 'gates', name: 'Seven Gates', d: 'Five flames. Every altar offers four gifts instead of three.', need: 'She will give it to you', hp: 5 },
];

// Inscriptions are found in order and kept forever, so every run moves the mystery forward.
// They read both ways: found 1 to 12 going down, carved 12 to 1 going up. Change one only if both meanings survive.
export const TABLETS = [
  'The rope was already tied to me when I woke. Good knots. My knots.',
  'Someone is on the other end of the rope. They never answer, and they never let go.',
  'There is a lamp on the steps, still warm. It has the same dent as mine.',
  'The bull did not charge at first. It looked at my rope, and it backed away.',
  'The walls only move where I shine the light. I think they are trying to be remembered.',
  'There are tally marks beside the well. I counted four hundred and eleven. The last one is in my handwriting.',
  'The lords asked my name, so I gave it. They laughed and showed me the others who had given it.',
  'I followed the rope with my lamp. It goes up, and across, and then it comes back down for me.',
  'They weighed my heart and the pan flew up. There was nothing in it. I must have left something below.',
  'The serpent does not guard the bottom. It keeps the bottom from getting out.',
  'I feel tugs on the line now: two short, one long. That is our signal for "pull me up." It is coming from below.',
  'There is someone at the bottom, holding a rope. I know what to say to them now.',
];

export const INTRO = [
  'You wake on a rope, in the dark, going down.',
  'You do not remember tying it.',
  'Somebody up there is letting you go, slowly, hand over hand.',
];

export const DEATHS = [
  'The rope goes taut. Somebody begins to pull.',
  'Your lamp goes out. Another is lit, not far away.',
  'There is a new mark beside the well.',
  'Above you, a voice counts one higher.',
  'The cave closes over you gently, the way it has before.',
  'The knot holds. It always holds.',
];

export const ENDINGS = {
  take: { b: 'Take the rope', t: 'It is heavier than you thought. Far below, a lamp is swinging. You let the line out slowly, hand over hand. They call up to you. You find that you cannot answer.' },
  cut:  { b: 'Cut the rope', t: 'It parts without a sound. You wait for a cry, a splash, anything. Then the slack end comes down out of the dark above you, and the knot around your waist is empty.' },
  name: { b: 'Say your name', t: 'They turn around. They have your face, and they have been crying. "You remembered," they say, and put down the rope. For the first time, the walls are still. There are stairs. There were always stairs.' },
};

// Spelunker: simulation, input, interface. Fixed 120 Hz step so dodges are exact.
import { ACTS, FOES, GIFTS, CATS, MEMORIES, LANTERNS, TRANCE, TABLETS, INTRO, DEATHS, ENDINGS } from './content.js';
import { genFloor, genClimb, genTop, genMeadow, rng, hash } from './dungeon.js';
import { today, clock, shareText } from './daily.js';
import { GRIP, setDawn, buildSteps, buildStairs, buildBeam, inked, THREE, U, DANGER, ripple, setAct, buildCave, buildMeadow, buildHero, creature, retire, warm, Shots, Sparks, Motes, Shadows, Marks, Thread, buildShaft, Post } from './gfx.js';
import { A, start as audioStart, sleep as audioSleep, mute, sfx } from './audio.js';

const $ = id => document.getElementById(id), hyp = Math.hypot, PI = Math.PI, clamp = (v, a, b) => v < a ? a : v > b ? b : v, R = Math.random;
const adiff = (a, b) => { let d = (a - b) % (2 * PI); if (d > PI) d -= 2 * PI; if (d < -PI) d += 2 * PI; return d; };
const LAMP = '#ffc93a', CORAL = '#ff3a22', GOLD = '#ffd27a';

/* ---------- profile: what survives death ---------- */
const PRO = Object.assign({ frag: 0, best: 0, deep: 0, wins: 0, runs: 0, lantern: 0, auto: false, detail: 'auto', fps: false, calm: matchMedia('(prefers-reduced-motion:reduce)').matches, mute: false, omen: 0, omenMax: 0, taught: 0, ends: [], past: [], echoes: 0, daily: {}, dBest: 0, dStreak: 0, dTop: 0, dLast: '', met: [] },
  (() => { try { return JSON.parse(localStorage.getItem('spelunker') || '{}'); } catch { return {}; } })());
const save = () => { try { localStorage.setItem('spelunker', JSON.stringify(PRO)); } catch {} };
const unlocked = i => [true, PRO.deep >= 3, PRO.frag >= 6, PRO.wins > 0][i];

/* ---------- renderer ---------- */
const canvas = $('gl'), coarse = matchMedia('(pointer:coarse)').matches;
const gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
gl.outputColorSpace = THREE.LinearSRGBColorSpace; gl.setClearColor(0x050209, 1);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, 1, 1, 90), post = new Post(gl), shaft = buildShaft();
const shots = new Shots(scene), sparks = new Sparks(scene), marks = new Marks(scene), motes = new Motes(scene), pads = new Shadows(scene), thread = new Thread(scene);
let land = false, W = 1, H = 1, tier = 0, camD = 22;
const TIERS = coarse ? [1.5, 1.2, 1, .75] : [1.75, 1.35, 1, .75];
function resize() {
  W = innerWidth; H = innerHeight; const pr = Math.min(devicePixelRatio || 1, TIERS[tier]);
  gl.setPixelRatio(pr); gl.setSize(W, H, false); post.size(Math.round(W * pr), Math.round(H * pr), tier < 2 && pr < 1.5 ? 4 : 0);
  cam.aspect = shaft.cam.aspect = W / H; cam.updateProjectionMatrix(); shaft.cam.updateProjectionMatrix(); shaft.u.uAsp.value = W / H;
  land = W > H; const near = land && H < 520 ? (F && (F.kind === 'boss' || F.kind === 'top') ? 19 : 16.2) : 20.5; camD = clamp(10.8 / (.688 * W / H), near, 31); document.body.classList.toggle('land', land); sparks.u.uPx.value = motes.u.uPx.value = H * pr / (.688 * camD); detail(); }
function detail() { const on = PRO.detail === 'low' || (PRO.detail !== 'high' && tier >= 2) ? 0 : 1; U.uDetail.value = on; motes.m.visible = !!on; if (cave) cave.userData.deco.visible = !!on; } // drops out by itself if the phone struggles
addEventListener('resize', resize);
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (S.mode === 'play') pause(); });

/* ---------- state ---------- */
const S = { mode: 'title', t: 0, freeze: 0, slow: 0, shake: 0, pulse: 0, hurt: 0, fade: 1, fallT: 0 };
let run = null, F = null, cave = null, P = null, foes = [], bul = [], things = [], pend = [], cuts = [], seals = [], cur = null, boss = null, lampTo = 7;
const rig = buildHero(), hero = rig.g, { body, pick } = rig; scene.add(hero); hero.scale.setScalar(1.18);
const shade = new THREE.Mesh(new THREE.CircleGeometry(.54, 20).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0x030106, transparent: true, opacity: .55, depthWrite: false })); shade.renderOrder = 1; scene.add(shade);
const orbs = [0, 1, 2, 3].map(() => { const m = creature('flame'); m.visible = false; scene.add(m); return m; });
const camP = new THREE.Vector3(), tmp = new THREE.Vector3();

const solid = (x, y) => x < 0 || y < 0 || x >= F.w || y >= F.h || F.grid[y * F.w + x] !== 1 || (seals.length && seals.some(s => s.set.has(y * F.w + x)));
function push(o, r) { // circle against tiles, slides round corners
  let hit = false;
  for (let k = 0; k < 2; k++) { const cx = Math.round(o.x), cy = Math.round(o.z);
    for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) { if (!solid(x, y)) continue;
      const nx = clamp(o.x, x - .5, x + .5), ny = clamp(o.z, y - .5, y + .5); let dx = o.x - nx, dy = o.z - ny, d = hyp(dx, dy);
      if (d >= r) continue; hit = true; if (d < 1e-5) { dx = o.x - x || .01; dy = o.z - y; d = hyp(dx, dy); o.x += dx / d * .1; o.z += dy / d * .1; } else { o.x += dx / d * (r - d); o.z += dy / d * (r - d); } } }
  return hit; }
const move = (o, dx, dz, r) => { const n = Math.max(1, Math.ceil(hyp(dx, dz) / .3)); let h = false; for (let i = 0; i < n; i++) { o.x += dx / n; o.z += dz / n; h = push(o, r) || h; } return h; };
const wallDist = (x, z, a, max = 24) => { const sx = Math.sin(a), cz = Math.cos(a); for (let d = .4; d < max; d += .25) if (solid(Math.round(x + sx * d), Math.round(z + cz * d))) return d; return max; };

/* ---------- run ---------- */
// Each world has two bosses. Until your first win you meet the old ones; after that, any new one you have not met comes first. A Daily Run is the same for everyone
const pickBosses = (seed, daily) => ACTS.map((a, i) => daily ? rng(hash(seed, 'boss', i)).pick([a.boss, a.other]) : !PRO.wins ? a.boss : !PRO.met.includes(a.other) ? a.other : rng(hash(seed, 'boss', i)).pick([a.boss, a.other]));
function newRun(seed, daily, asc) {
  audioStart(); const lan = LANTERNS[daily || asc ? 0 : PRO.lantern], fx = daily ? daily.twist.fx : {}; if (!asc) { PRO.runs++; save(); }
  run = { bosses: pickBosses(seed, daily), mem: {}, had: LANTERNS.map((_, i) => unlocked(i)), seed, daily, fx, dr: rng(hash(seed, 'drops')), depth: 0, score: 0, kills: 0, gifts: {}, omen: daily || asc ? 0 : PRO.omen, wait: daily || asc || !PRO.left ? null : [...PRO.left], t: 0, best: 0, pity: 0, cleared: 0, lan: lan.id, frags: 0, r: rng(hash(seed, 'gifts')), taught: PRO.taught };
  P = { x: 0, z: 0, vx: 0, vz: 0, face: 0, hp: fx.hp || lan.hp, max: fx.hp || lan.hp, dash: fx.dash || 2, dashMax: fx.dash || 2, dashT: 0, dashCd: 0, inv: 0, atk: null, combo: 0, comboT: 0, flare: lan.id === 'sun' || fx.full ? 100 : 0, tr: 0, grace: 0, feather: 0, dawn: 0, hunger: 0, bS: 0, bD: 0, bF: 0, step: 0 };
  if (fx.start) run.r.shuffle(Object.keys(GIFTS)).slice(0, fx.start).forEach(give);
  if (asc) return; if (daily) mark();
  if (lan.id === 'spool') { const k = run.r.pick(Object.keys(GIFTS)); give(k); }
  if (!PRO.runs || PRO.runs === 1) return intro(0); fall(); }
function intro(i) { S.mode = 'card'; hud(false); $('title').hidden = true; show(`<p class="ins">${INTRO[i]}</p><div class="acts"><button class="main" id="nx">${i < 2 ? 'Go on' : 'Let go'}</button></div>`, false); $('nx').onclick = () => { sfx.tap(); i < 2 ? intro(i + 1) : fall(); }; }
const kindOf = d => d >= 9 ? 'bottom' : d % 3 === 2 ? 'boss' : 'floor';
function fall() { hide(); $('title').hidden = true; hud(false); S.mode = 'fall'; S.fallT = 0; S.built = false; setAct(run.asc ? WORLD[run.flight] : Math.min(2, run.depth / 3 | 0)); if (run.asc) setDawn(dawn, WORLD[run.flight]); A.act = U.uAct.value; A.heat = -1; A.boss = false; css(); sfx.fall(); }
const css = () => ACTS[U.uAct.value].cols.forEach((c, i) => document.documentElement.style.setProperty('--' + 'abc'[i], c));

function clearFloor() { day = null; thread.m.visible = true; $('cut').classList.remove('on'); for (const m of rig.all) m.material.uniforms.uGhost.value = 0; if (beam) { scene.remove(beam); beam = null; } if (flight) { scene.remove(flight); flight = null; } for (const f of friends) scene.remove(f); friends = []; if (cave) { scene.remove(cave); cave.userData.dispose(); } for (const e of foes) killMesh(e); for (const t of things) { scene.remove(t.mesh); if (t.mesh.isMesh) retire(t.mesh); if (t.mark) t.mark.visible = false; } marks.clear(); foes = []; bul = []; things = []; pend = []; cuts = []; seals = []; boss = null; cur = null; $('boss').hidden = true; }
let ghosts = [];
function killMesh(e) { scene.remove(e.m); retire(e.m); if (e.segs) for (const s of e.segs) { scene.remove(s.m); retire(s.m); } if (e.gnat) { scene.remove(e.gnat); retire(e.gnat); } if (e.tele) { e.tele.visible = false; e.tele = null; } if (e.drops) for (const q of e.drops) q.m.visible = false; }
function build() {
  clearFloor(); const d = run.depth; F = run.asc ? (run.flight > TOP ? genMeadow() : run.flight === TOP ? genTop() : genClimb(run.seed, run.flight, STONES[run.flight])) : genFloor(run.seed, d, kindOf(d)); if (run.fx.trials) for (const o of F.rooms) if (o.type === 'fight') o.type = 'elite';
  const sunny = F.kind === 'meadow'; cave = sunny ? buildMeadow(F) : buildCave(F); U.uDay.value = post.o.uSun.value = sunny ? 1 : 0; A.day = sunny; document.body.classList.toggle('day', sunny); scene.add(cave); resize();
  const s = F.rooms[0]; if (F.kind === 'boss') for (const k of [-2, 2]) thing('flame', s.x + k, s.y, s); P.x = s.x; P.z = s.y; P.vx = P.vz = 0; P.atk = P.leap = null; P.lw = 0; P.dashT = 0; P.inv = 1; P.dash = P.dashMax; ghosts = []; run.slack = !!run.mem.slack; s.state = 2; thread.reset(P.x, P.z);
  camP.set(P.x, 0, P.z); run.rs = rng(hash(run.seed, d, 'spawn')); lampTo = 7; U.uLamp.value = 2;
  for (const o of F.rooms) { if (o.type === 'shrine') thing('altar', o.x, o.y, o); if (o.type === 'tablet') thing('stele', o.x, o.y - 1, o);
    if (o.type === 'bottom') { const t = thing('mirror', o.x, o.y - 2, o); t.mesh.scale.setScalar(1.18); t.mesh.rotation.y = PI; } }
  const wide = F.kind === 'boss' || F.kind === 'top'; U.uCell.value.set(wide ? 24 : 20, wide ? 20 : 18); reveal(s); const a = ACTS[U.uAct.value];
  cam.position.set(P.x, 20, P.z + 10); cam.lookAt(P.x, 0, P.z); cam.updateMatrixWorld(); warm(gl, scene, cam, post.main, [...new Set([...(run.asc ? [...(run.flight === TOP ? ['mirror', 'lethe'] : CLIMBERS[run.flight]), ...(PRACTICE[run.flight] || []), 'hero', ...(run.flight === 3 ? ['asterion'] : [])] : run.fx.souls ? ACTS.flatMap(q => q.foes) : a.foes), 'mirror', 'pick', 'altar', 'stele', 'flame', 'bat', ...(F.kind === 'boss' ? [FOES[bossKey()].model || bossKey(), 'shade', 'gnat', 'mirror', ...(bossKey() === 'apep' ? ['apepseg'] : [])] : [])])], marks, shots, P); hud(true); drawHud(true);
  if (F.kind === 'boss') say(FOES[bossKey()].name, FOES[bossKey()].sub); else if (F.kind === 'bottom') say('The bottom', 'The rope ends here. Or it starts here.'); else if (run.asc) ascBuild(); else if (run.daily && !d) say(run.daily.twist.name, run.daily.practice ? 'Practice. This one does not count.' : 'This is the one that counts.'); else say(a.name, d % 3 ? a.line2 : a.line);
}
const thing = (k, x, z, room) => { const mesh = creature(k); mesh.position.set(x, 0, z); scene.add(mesh); const t = { k, x, z, room, mesh, t: 0 }; things.push(t); return t; };
const reveal = o => cave.userData.reveal(o.x - o.hw - 6, o.y - o.hh - 6, o.x + o.hw + 6, o.y + o.hh + 6, P.x, P.z);
const inRoom = (o, m = 0) => Math.abs(P.x - o.x) <= o.hw + m && Math.abs(P.z - o.y) <= o.hh + m;

function rooms(dt) {
  const o = F.rooms.find(o => inRoom(o, .4)); if (o && o !== cur) { cur = o; reveal(o); if (!o.state && !isFight(o)) o.state = 2; drawMap(); }
  if (S.t * 5 % 1 < dt * 5) cave.userData.reveal(Math.round(P.x) - 5, Math.round(P.z) - 5, Math.round(P.x) + 5, Math.round(P.z) + 5, P.x, P.z);
  if (cur && !cur.state && isFight(cur) && inRoom(cur, -.7)) lock(cur);
  if (cur && cur.bull) ascBull(cur, dt);
  if (cur && cur.state === 1 && !foes.length && !pend.length) { if (cur.waves > 0) { cur.waves--; wave(cur); } else unlock(cur); } }
const isFight = o => ['fight', 'elite', 'well', 'boss'].includes(o.type);
function lock(o) {
  o.state = 1; sfx.seal(); ripple(P.x, P.z, .7);
  for (const d of o.doors) { const set = new Set(); for (let k = -1; k <= 1; k++) set.add((d.y + d.dx * k) * F.w + d.x + d.dy * k); seals.push({ set, m: marks.get(6, d.x, d.y, 1.6, .42, d.dx ? PI / 2 : 0, '#fff', 1, { hold: 1, v: 1, y: .5 }) }); }
  if (o.type === 'boss') { o.waves = 0; pend.push({ t: 1, k: run.asc ? 'lethe' : bossKey(), x: o.x, z: o.y - 3, m: marks.get(5, o.x, o.y - 3, 2.4, 2.4, 0, '#fff', 1, { v: 1, hold: 1 }) }); A.boss = true; }
  else if (o.echo) { o.waves = 0; pend.push({ t: 1.1, k: 'echo', x: o.x, z: o.y - 2.5, m: marks.get(5, o.x, o.y - 2.5, 1.6, 1.6, 0, '#fff', 1, { v: 1, hold: 1 }) }); A.boss = true; }
  else { o.waves = o.type === 'elite' ? (run.fx.trials ? 1 : 2) : run.depth === 0 && o.dist < 2 ? 0 : 1; wave(o); if (!run.taught) tip(run.cleared ? 'Dash through attacks. Nothing can touch you mid-dash, and a close call feeds your Trance.' : coarseNow() ? 'Drag on the left to move. Hold the pick to strike.' : 'WASD to move. Click or J to strike.', 6); } }
function wave(o) {
  if (run.fresh) { const L = run.fresh; run.fresh = null; for (const k of L) { let x = o.x, z = o.y; for (let i = 0; i < 40; i++) { x = o.x + run.rs.int(-o.hw + 1, o.hw - 1); z = o.y + run.rs.int(-o.hh + 1, o.hh - 1); if (!solid(x, z) && hyp(x - P.x, z - P.z) > 4) break; } pendAt(k, x, z); } return; }
  const r = run.rs, d = run.depth, act = ACTS[U.uAct.value]; let b = 3 + d * .75 + run.omen * .8 + (o.type === 'elite' ? 2 : 0) + (run.asc ? run.flight * .5 : 0); b *= run.fx.crowd || 1;
  const pool = run.asc ? CLIMBERS[run.flight] : run.fx.souls ? ACTS.flatMap(q => q.foes).filter(k => d || FOES[k].cost < 3) : d === 0 && o.dist < 2 ? ['shade'] : act.foes.slice(0, d % 3 ? 4 : 2 + (o.dist > 2 || o.type === 'elite' ? 1 : 0)); let n = 0;
  const count = {}; while (b >= 1 && n++ < (run.fx.crowd ? 15 : 10)) { const can = pool.filter(k => FOES[k].cost <= b && !(FOES[k].ai === 'shoot' && (count[k] || 0) >= (d ? 2 : 1))), k = run.asc && run.flight && n === 1 ? r.pick(['gorgon', 'owl', 'skull']) : r.pick(can); if (!k) break; b -= FOES[k].cost; count[k] = (count[k] || 0) + 1;
    let x = o.x, z = o.y; for (let i = 0; i < 40; i++) { x = o.x + r.int(-o.hw + 1, o.hw - 1); z = o.y + r.int(-o.hh + 1, o.hh - 1); if (!solid(x, z) && hyp(x - P.x, z - P.z) > 4.2) break; }
    if (solid(x, z)) { x = o.x; z = o.y; }
    pend.push({ t: .75 + n * .07, k, x, z, gild: o.type === 'elite' && n === 1 && o.waves === 0, m: marks.get(5, x, z, .95, .95, 0, '#fff', 1, { v: 1, hold: 1 }) }); } }
function unlock(o) {
  o.state = 2; seals.forEach(s => s.m.visible = false); seals = []; sfx.clear(); S.slow = .35; run.cleared++; mark(); bul = bul.filter(b => b.mine); drawMap(); ripple(o.x, o.y, .8);
  const s = rank('seeds'); if (s && run.cleared % (4 - s) === 0) heal(1);
  if (run.asc && o.type === 'elite') { heal(2); tip('The Trial relights two flames.', 3); }
  else if (run.asc && o.type === 'well') openStairs(o);
  else if (o.echo) { PRO.echoes++; save(); thing('altar', o.x, o.y, o).mem = 1; say('', 'It hands you something, and lets go.'); }
  else if (o.type === 'elite') { thing('altar', o.x, o.y, o); tip('Something was left for you.', 3); }
  else if (o.type === 'well') openWell(o); else if (o.type === 'boss' && run.asc) { heal(3); lastStone(o); } else if (o.type === 'boss') { heal(2); thing('altar', o.x, o.y + 2, o); openWell({ x: o.x, y: o.y - 3 }); }
  else if (run.dr() < .22 + run.pity) { run.pity = 0; thing('flame', o.x, o.y, o); } else run.pity += .16;
  if (!PRO.taught && run.cleared >= 2) { PRO.taught = run.taught = 1; save(); } }
function openWell(o) { const t = { k: 'well', x: o.x, z: o.y, mesh: new THREE.Object3D(), t: 0, room: o }; t.mark = marks.get(5, o.x, o.y, 1.7, 1.7, 0, '#fff', 1, { hold: 1, v: 1 }); things.push(t); tip('The well is open. Step in when you are ready.', 4); }

/* ---------- gifts ---------- */
const rank = k => run.gifts[k] || 0;
function give(k) { run.gifts[k] = rank(k) + 1; if (k === 'sandals') { P.dashMax++; P.dash = P.dashMax; } if (k === 'dawn') P.dawn = 1; orbs.forEach((o, i) => o.visible = !!rank('torches') && i <= rank('torches')); }
function offer() { const alt = run.fx.altar; if (alt) { if (alt === 'flame') { P.max = Math.min(14, P.max + 1); heal(1); num('One more flame', P.x, P.z, 1); } else heal(2); sfx.gift(); ripple(P.x, P.z, 1.2); drawHud(true); return; }
  const r = run.r, to = {}; let can = r.shuffle(Object.keys(GIFTS).filter(k => rank(k) < GIFTS[k].max)).slice(0, 3);
  if (run.wait?.length) { // left at a gate on the way up: each one waits at the level you left it
    const q = run.wait.splice(0, 3).map(v => typeof v === 'string' ? [v, 1] : v).filter(([k]) => GIFTS[k] && rank(k) < GIFTS[k].max); for (const [k, n] of q) to[k] = Math.min(GIFTS[k].max, Math.max(n, rank(k) + 1));
    can = [...q.map(v => v[0]), ...can.filter(k => !to[k])].slice(0, 3); PRO.left = null; save(); }
  if (!can.length) { heal(2); return; } const lv = k => to[k] || rank(k) + 1;
  S.mode = 'card';
  show(`<h2>Take one.</h2><p class="lead">${Object.keys(to).length ? 'They are right where you left them.' : 'The dead have no use for these.'}</p>` + can.map(k => { const g = GIFTS[k], n = lv(k); return card(k, g.name + (n > 1 ? ' ' + 'I'.repeat(n) : ''), g.cat, `from ${to[k] ? 'yourself' : g.who}${g.max > 1 ? `, level ${n} of ${g.max}` : ''}`, g.d(n), g.p); }).join('')); choose(k => { for (let i = lv(k) - rank(k); i > 0; i--) give(k); }); }
const card = (k, name, cat, sub, d, p) => `<button class="gift" data-k="${k}" style="--k:${CATS[cat][1]};--q:${CATS[cat][2]}"><span class="s"><svg viewBox="0 0 24 24"><path d="${p}"/></svg></span><span class="x"><b>${name}</b><em><i>${CATS[cat][0]}</i> ${sub}</em><p>${d}</p></span></button>`;
const choose = f => { const at = performance.now(); for (const b of $('card').querySelectorAll('.gift')) b.onclick = () => { if (performance.now() - at < 350) return; f(b.dataset.k); sfx.gift(); ripple(P.x, P.z, 1.4); play(); drawHud(true); }; };
function recall() { const can = run.r.shuffle(Object.keys(MEMORIES).filter(k => !run.mem[k])).slice(0, 3); if (!can.length) { heal(3); return; } S.mode = 'card';
  show(`<h2>Remember one.</h2><p class="lead">These were yours, once.</p>` + can.map(k => card(k, MEMORIES[k].name, 'memory', 'from yourself', MEMORIES[k].d, MEMORIES[k].p)).join(''));
  choose(k => { run.mem[k] = 1; if (k === 'lamp') { P.max++; P.hp = Math.min(P.max, P.hp + 2); } if (k === 'slack') run.slack = true; }); }
const heal = n => { if (P.hp < P.max) { P.hp = Math.min(P.max, P.hp + n); sfx.pick(); sparks.burst(P.x, 1, P.z, 14, '#ff8a4a', 3, .2, .7, 5); } drawHud(true); };

/* ---------- combat ---------- */
const tierOf = () => Math.min(4, P.tr / 20 | 0);
const trance = n => { const t0 = tierOf(); P.tr = Math.min(100, P.tr + n); const t1 = tierOf(); if (t1 > t0 && S.t - (run.up?.[t1] ?? -99) > 6) { (run.up ||= {})[t1] = S.t; num(TRANCE[t1].name, P.x, P.z - 1, 1); sfx.pick(); ripple(P.x, P.z, .8); } P.grace = 2.6; run.best = Math.max(run.best, tierOf() + 1); };
const flare = n => { P.flare = Math.min(100, P.flare + n * (1 + .4 * rank('rain')) * (run.lan === 'sun' ? 2 : 1) * (run.fx.flare || 1)); };
function hit(e, dmg, a, o = {}) {
  if (e.dead || e.under) return; if (o.part === -1) return wood(e);
  if (e.k === 'talos' && e.st !== 'daze' && facing(e) < 1.75) { dmg *= .1; sfx.clang(); sparks.burst(e.x + Math.sin(e.a) * 1.1, 1.4, e.z + Math.cos(e.a) * 1.1, 8, '#ffe0a0', 9, .2, .3, 3); if (!run.tt && (run.clk = (run.clk || 0) + 1) > 3) { run.tt = 1; tip('Bronze. Get behind him and strike the vein.', 4); } }
  let d = dmg * (1 + tierOf() * .12) * (o.part || 1) * (e.boss && run.mem.grudge ? 1.35 : 1); e.hp -= d; e.flash = 1; const big = o.big;
  if (!e.boss) { const k = (o.kb ?? 7) / (e.r * 1.8); e.kx = Math.sin(a) * k; e.kz = Math.cos(a) * k; if ((e.st === 'wind' && big) || (o.strike && e.ai === 'shoot' && (e.st === 'wind' || e.st === 'fire'))) { e.st = 'rest'; e.t = .3; tele(e); } }
  if (!e.boss && o.strike && rank('scale') && e.hp < e.max * (.1 + .1 * rank('scale'))) e.hp = 0;
  num(Math.round(d), e.x, e.z, big); const hx = e.x - Math.sin(a) * e.r * .6, hz = e.z - Math.cos(a) * e.r * .6;
  sparks.burst(hx, 1, hz, big ? 12 : 7, '#fff2cc', 7, .2, .35); if (e.hp <= 0) die(e, a); else if (e.boss) drawBoss(); }
function die(e, a) {
  e.dead = true; const act = ACTS[U.uAct.value]; run.kills++; run.score += Math.round((e.k === 'echo' ? 600 : e.boss ? 1500 : e.cost * 25) * (tierOf() + 1) * (1 + run.omen * .2)); trance(e.boss ? 30 : 7); flare(8);
  sparks.burst(e.x, 1, e.z, e.boss ? 90 : 22, act.cols[2], e.boss ? 14 : 8, .3, e.boss ? 1.4 : .6, 6); sparks.burst(e.x, 1, e.z, e.boss ? 60 : 10, act.cols[1], 6, .36, .7, 5); marks.get(3, e.x, e.z, e.r * 4.4, e.r * 4.4, 0, act.cols[2], .35); ripple(e.x, e.z, e.boss ? 2 : .8);
  sfx.kill(); S.freeze = Math.max(S.freeze, e.boss ? .22 : .05); shake(e.boss ? .9 : .22);
  const h = rank('hunger'); if (h && ++P.hunger >= 22 - 4 * h) { P.hunger = 0; heal(1); }
  if (rank('ball')) bul.push({ x: e.x, z: e.z, vx: Math.sin(a) * 9, vz: Math.cos(a) * 9, r: .26, t: 2.4, mine: 14 * rank('ball'), home: 1, col: ballC, old: 0, hits: new Set([e]) });
  if (e.split && !e.boss) for (const s of [-1, 1]) spawn(e.split, e.x + s * .5, e.z);
  if (e.boss) { S.slow = 1.6; S.pulse = 1; for (const f of foes) if (f !== e && !f.dead) die(f, 0); bul = []; $('boss').hidden = true; boss = null; A.boss = false; lampTo = 7; sfx.flare(); } }
const ballC = new THREE.Color(LAMP), waveC = new THREE.Color('#ffdf6e');
const shake = v => { S.shake = Math.min(1, S.shake + v); };
function hurt(by) {
  if (P.dashT > 0) { if (!P.slipped) slip(); return false; } if (P.inv > 0 || S.mode !== 'play') return false;
  if (run.slack) { run.slack = false; P.inv = 1.1; S.pulse = .8; sfx.slip(); ripple(P.x, P.z, 1.2); num('Slack', P.x, P.z, 1); return true; }
  P.hp = Math.max(0, P.hp - (run.fx.wound || 1)); P.inv = 1.1; S.freeze = .1; S.hurt = 1; shake(.7); sfx.hurt(); if (navigator.vibrate) try { navigator.vibrate(50); } catch {}
  if (!run.mem.calm && !run.fx.noFade) P.tr *= rank('ibis') ? .75 : .5; ripple(P.x, P.z, 1); sparks.burst(P.x, 1, P.z, 24, CORAL, 8, .26, .6);
  for (const b of bul) if (!b.mine && hyp(b.x - P.x, b.z - P.z) < 2.5) b.t = 0; drawHud(true);
  if (P.hp <= 0) { if (P.dawn) { P.dawn = 0; P.hp = 3; P.inv = 2.5; blast(6, 60); say('Dawn', 'Khepri rolls it back up.'); drawHud(true); } else if (run.asc) ascFall(by); else dead(by); } return true; }
function slip() { P.slipped = true; S.slow = .32; trance(run.fx.slip ? 28 : 14); if (run.fx.slip || can('eyes')) P.dash = Math.min(P.dashMax, P.dash + 1); if (can('eyes')) P.feather = Math.max(P.feather, 3); flare(10); sfx.slip(); S.pulse = Math.max(S.pulse, .55); ripple(P.x, P.z, .9); num('Slip', P.x, P.z, 1); run.score += 20 * (tierOf() + 1); if (rank('feather')) P.feather = 1.5 + .5 * rank('feather'); }
function blast(r, dmg) { marks.get(3, P.x, P.z, r, r, 0, GOLD, .5); S.pulse = 1; ripple(P.x, P.z, 2); shake(.6); sfx.flare(); S.freeze = .08; sparks.burst(P.x, 1, P.z, 50, GOLD, 13, .3, .7);
  for (const b of bul) if (!b.mine && hyp(b.x - P.x, b.z - P.z) < r + 2) { b.t = 0; sparks.burst(b.x, .8, b.z, 2, '#ff9a7a', 3); }
  for (const e of [...foes]) { const n = near(e, P.x, P.z); if (n.d < r + e.r) { hit(e, dmg, Math.atan2(e.x - P.x, e.z - P.z), { big: 1, kb: 14, part: n.part < 0 ? -1 : 1 }); if (!e.boss) e.stun = 1.1; } } }
const near = (e, x, z) => { let d = hyp(e.x - x, e.z - z), part = 1, px = e.x, pz = e.z; if (e.segs) for (const s of e.segs) { const q = hyp(s.x - x, s.z - z); if (q < d - .5) { d = q; part = e.k === 'lords' ? -1 : .4; px = s.x; pz = s.z; } } return { d, part, x: px, z: pz }; };

function aim() { // assist: nearest foe, weighted toward where you are pushing
  if (IN.mouse && !coarseNow()) { const p = groundAt(IN.mx, IN.my); return Math.atan2(p.x - P.x, p.z - P.z); }
  let best = null, bs = 1e9; const want = IN.len > .2 ? Math.atan2(IN.x, IN.z) : P.face;
  for (const e of foes) { if (e.dead) continue; const n = near(e, P.x, P.z), a = Math.atan2(n.x - P.x, n.z - P.z), s = n.d + Math.abs(adiff(a, want)) * 1.1; if (n.d < 4.6 + e.r && s < bs) { bs = s; best = a; } }
  if (best === null && run.asc) { const q = blankNear(4.6); if (q) best = Math.atan2(q.x - P.x, q.z - P.z); }
  return best ?? want; }
// untied: a strike out of a dash carries on to the foe it was pointed at
function leapTo(tap) { const w = IN.mouse && !coarseNow() ? aim() : IN.len > .3 ? Math.atan2(IN.x, IN.z) : P.da; let best = null, bs = 99; for (const e of foes) { if (e.dead || e.under) continue; const n = near(e, P.x, P.z), d = n.d - e.r, off = Math.abs(adiff(Math.atan2(n.x - P.x, n.z - P.z), w)); if (d > 1.5 && d < 8 && off < (tap ? .9 : .45) && d + off * 4 < bs) { bs = d + off * 4; best = e; } }
  P.lw = 0; if (!best) return false; P.leap = { e: best, t: .3 }; run.leaps = (run.leaps || 0) + 1; sfx.dash(); sfx.slip(); ripple(P.x, P.z, .9); sparks.burst(P.x, .6, P.z, 14, LAMP, 6, .4, .4, 3); return true; }
function leapStep(dt) { const q = P.leap, n = near(q.e, P.x, P.z), a = Math.atan2(n.x - P.x, n.z - P.z); q.t -= dt; P.face = a; P.inv = Math.max(P.inv, .1); P.vx = Math.sin(a) * 34; P.vz = Math.cos(a) * 34; for (let i = 0; i < 3; i++) sparks.burst(P.x + (R() - .5) * .5, .3 + R() * .9, P.z + (R() - .5) * .5, 1, i ? LAMP : '#ffffff', .5, .5, .42, .3);
  if (q.e.dead || q.t <= 0 || n.d < q.e.r + 1.15) { P.leap = null; P.vx *= .2; P.vz *= .2; P.inv = Math.max(P.inv, .3); ripple(P.x, P.z, 1.2); shake(.12); sparks.burst(n.x, .8, n.z, 16, LAMP, 8, .45, .4, 4); strike(true, q.e.dead ? undefined : a); } }
// A swing steps you into reach and no further. Bosses can hurt to touch, so it stops short of them
const TOUCH = .75, room = a => { let g = 9, w = 0; for (const e of foes) if (e.boss && !e.dead && !e.under) for (const q of e.segs ? [e, ...e.segs] : [e]) { const b = Math.atan2(q.x - P.x, q.z - P.z), d = hyp(q.x - P.x, q.z - P.z) - (q === e || e.k === 'lords' ? e.r + .3 : .9); if (Math.abs(adiff(b, a)) < 1.35 && d < g) { g = d; w = b; } } return { g, w }; };
function strike(dashS, at) {
  const n = dashS || can('both') ? 2 : P.comboT > 0 ? (P.combo + 1) % 3 : 0, a = at ?? aim(), lv = tierOf(), sp = (1 + .14 * rank('paws')) * (lv > 2 ? 1.2 : 1), big = n === 2, far = lv > 1 ? 1.25 : 1; P.combo = n; P.face = a;
  const dur = (big ? (can('both') ? .27 : .36) : .225) / sp; P.atk = { t: 0, dur, n, a, big, dashS, hits: new Set(), rng: (big ? 2.75 : 2.25) * far, arc: big ? 1.75 : 1.3 }; P.comboT = dur + .42; const push = Math.min(big ? 9 : 6, Math.max(0, room(a).g - TOUCH) * 10); P.vx = Math.sin(a) * push; P.vz = Math.cos(a) * push;
  const r = P.atk.rng + .15; P.atk.m = marks.get(4, P.x, P.z, r, r, a, LAMP, big ? .3 : .22, { y: .8, dir: n === 1 ? -1 : 1 }); if (can('both')) { run.sw = -(run.sw || 1); P.atk.m.material.uniforms.uD.value = run.sw; P.atk.flip = run.sw < 0; } sfx.swing(n);
  if (run.mem.hand) ghosts.push({ t: .2, x: P.x, z: P.z, a, r: P.atk.rng, arc: P.atk.arc, d: (big ? 9 : 5) * (run.fx.strike || 1) * (1 + .2 * rank('twin')), dir: n === 1 ? 1 : -1 });
  if (big && lv > 3) bul.push({ x: P.x, z: P.z, vx: Math.sin(a) * 19, vz: Math.cos(a) * 19, r: .3, t: .7, mine: 14, pierce: 1, col: ballC, old: .1, hits: new Set() });
  if (big && rank('lyre')) bul.push({ x: P.x, z: P.z, vx: Math.sin(a) * 15, vz: Math.cos(a) * 15, r: .42, t: .8, mine: 16 * rank('lyre'), pierce: 1, col: waveC, old: .1, hits: new Set() }); }
function stepAtk(dt) { const k = P.atk; k.t += dt; if (k.m) k.m.position.set(P.x, .8, P.z);
  if (k.t < .13 && run.asc) ascCarve(k); if (k.t < .17 && can('answer')) returnShots(k);
  if (k.t < .13) for (const e of [...foes]) { if (e.dead || k.hits.has(e)) continue; const n = near(e, P.x, P.z), a = Math.atan2(n.x - P.x, n.z - P.z); if (n.d > k.rng + e.r || (n.d > e.r + .5 && Math.abs(adiff(a, k.a)) > k.arc)) continue;
    k.hits.add(e); let d = (k.big ? 18 : 10) * (run.fx.strike || 1) * (1 + .2 * rank('twin')) * (k.dashS ? 1.15 : 1); if (P.feather) { d *= P.feather; }
    hit(e, d, k.a, { big: k.big, kb: k.big ? 12 : 6, part: n.part, strike: 1 }); trance(3); flare(e.boss ? 3 : 4); S.freeze = Math.max(S.freeze, k.big ? .065 : .035); shake(k.big ? .2 : .08); sfx.hit(run.kills + k.hits.size, k.big);
    if (k.big && rank('gaze') && !e.boss) e.stun = .8 * rank('gaze');
    if (rank('axe')) { const o = foes.filter(f => f !== e && !f.dead).sort((p, q) => hyp(p.x - e.x, p.z - e.z) - hyp(q.x - e.x, q.z - e.z))[0]; if (o && hyp(o.x - e.x, o.z - e.z) < 6) { const L = hyp(o.x - e.x, o.z - e.z) / 2, an = Math.atan2(o.x - e.x, o.z - e.z); marks.get(2, (o.x + e.x) / 2, (o.z + e.z) / 2, .22, L, an, LAMP, .16, { y: 1 }); hit(o, 6 * rank('axe'), an, { kb: 2 }); } } }
  if (k.t >= k.dur) { if (k.hits.size) P.feather = 0; P.atk = null; } }

function player(dt) {
  P.inv -= dt; P.comboT -= dt; P.bS -= dt; P.bD -= dt; P.bF -= dt; const spd = 7.4 * (1 + .05 * rank('paws') + tierOf() * .015);
  if (run.fx.noFade || can('awake')) P.grace = 1; if (P.grace > 0) P.grace -= dt; else P.tr = Math.max(run.lan === 'bone' ? 42 : 0, P.tr - dt * (cur && cur.state === 1 ? 7 : 4) * (rank('ibis') ? .5 : 1)); if (run.lan === 'bone') P.tr = Math.max(42, P.tr);
  if (P.dash < P.dashMax) { P.dashCd -= dt * (tierOf() > 2 ? 1.4 : 1); if (P.dashCd <= 0) { P.dash++; P.dashCd = .75; } }
  if (IN.strike || (PRO.auto && coarseNow() && foes.some(e => { if (e.dead) return false; const n = near(e, P.x, P.z); return n.part > 0 && n.d < (tierOf() > 1 ? 2.6 : 2.1) + e.r; }))) P.bS = Math.max(P.bS, .06);
  if (P.bD > 0 && P.dash > 0 && P.dashT <= .03) { P.bD = 0; if (P.dash === P.dashMax) P.dashCd = .75; P.dash--; P.dashT = .19; P.lw = 0; P.atk = P.leap = null; P.slipped = false; P.cutSet = new Set(); P.comboT = Math.max(P.comboT, .3); const a = IN.len > .2 ? Math.atan2(IN.x, IN.z) : P.face; P.face = a; P.da = a; sfx.dash(); ripple(P.x, P.z, .45); if (run.mem.step) ghosts.push({ t: .45, x: P.x, z: P.z, r: 2.3, d: 24, burst: 1 }); sparks.burst(P.x, .4, P.z, 8, '#ffe9b8', 4); P.cut = 0; }
  if (P.dashT > 0 && can('cut')) cutThrough();
  if (P.dashT > 0) { P.dashT -= dt; P.vx = Math.sin(P.da) * 23; P.vz = Math.cos(P.da) * 23; if (R() < dt * 90) sparks.burst(P.x, .7, P.z, 1, ACTS[U.uAct.value].cols[2], .6, .4, .4, .5);
    if (rank('thread') && (P.cut -= dt) <= 0) { P.cut = .035; cuts.push({ x: P.x, z: P.z, t: 1.1 }); }
    if (P.dashT <= 0) { P.inv = Math.max(P.inv, .06); P.vx *= .3; P.vz *= .3; P.lw = .32; if (P.bS > 0) { const tap = P.bS > .065; P.bS = 0; if (!can('leap') || !leapTo(tap)) strike(true); } } }
  else if (P.leap) leapStep(dt);
  else if (P.atk) { const f = Math.exp(-9 * dt); P.vx = P.vx * f + IN.x * spd * .35 * (1 - f); P.vz = P.vz * f + IN.z * spd * .35 * (1 - f); const q = room(P.atk.a); if (q.g < TOUCH) { const v = P.vx * Math.sin(q.w) + P.vz * Math.cos(q.w); if (v > 0) { P.vx -= Math.sin(q.w) * v; P.vz -= Math.cos(q.w) * v; } } } // aiming with the stick should not walk you into it either
  else { const k = 1 - Math.exp(-(IN.len > .1 ? 26 : 20) * dt); P.vx += (IN.x * spd - P.vx) * k; P.vz += (IN.z * spd - P.vz) * k; if (IN.len > .15) P.face += adiff(Math.atan2(IN.x, IN.z), P.face) * Math.min(1, dt * 22); }
  if (P.lw > 0) P.lw -= dt; // a moment after the dash still counts: on a phone one thumb does both
  if (P.bS > 0 && !P.atk && !P.leap && P.dashT <= 0) { const tap = P.bS > .065; P.bS = 0; if (!(P.lw > 0 && can('leap') && leapTo(tap))) strike(); }
  if (P.bF > 0 && P.flare >= 100) { P.bF = 0; P.flare = 0; const q = rank('barque'); blast(5.4 * (1 + .25 * q), 46 * (1 + .5 * q)); P.inv = Math.max(P.inv, .35); }
  move(P, P.vx * dt, P.vz * dt, .36); if (P.atk) stepAtk(dt); thread.step(P.x, P.z);
  for (const g of ghosts) if ((g.t -= dt) <= 0) { if (g.burst) { marks.get(3, g.x, g.z, g.r, g.r, 0, LAMP, .35); sparks.burst(g.x, .8, g.z, 16, LAMP, 7, .24, .4); } else marks.get(4, g.x, g.z, g.r, g.r, g.a, '#fff0b8', .22, { y: .7, dir: g.dir });
    for (const e of [...foes]) { if (e.dead) continue; const n = near(e, g.x, g.z), a = Math.atan2(n.x - g.x, n.z - g.z); if (n.d < g.r + e.r && (g.burst || Math.abs(adiff(a, g.a)) < g.arc)) hit(e, g.d, a, { kb: 3, part: n.part }); } }
  ghosts = ghosts.filter(g => g.t > 0);
  P.step += hyp(P.vx, P.vz) * dt;
  const n = rank('torches'); if (n) for (let i = 0; i <= n; i++) { const a = S.t * 3 + i * 2 * PI / (n + 1), x = P.x + Math.sin(a) * 1.9, z = P.z + Math.cos(a) * 1.9; orbs[i].position.set(x, .8, z); for (const e of foes) if (!e.dead && (e.burn || 0) < S.t && near(e, x, z).d < e.r + .4) { e.burn = S.t + .45; hit(e, 9, a, { kb: 2 }); } }
  for (const c of cuts) { c.t -= dt; for (const e of foes) if (!e.dead && (e.cut || 0) < S.t && hyp(e.x - c.x, e.z - c.z) < e.r + .35) { e.cut = S.t + .5; hit(e, 14 * rank('thread'), 0, { kb: 0 }); } if (R() < dt * 12) sparks.burst(c.x, .3, c.z, 1, '#ff5a3c', .5, .26, .4, 1.5); } cuts = cuts.filter(c => c.t > 0); }

/* ---------- foes ---------- */
function spawn(k, x, z, gild) {
  const f = FOES[k], m = creature(f.model || k), s = gild ? 1.35 : 1, hp = (k === 'echo' ? f.hp + run.depth * 120 : f.hp) * (f.boss ? 1 : (1 + run.depth * .1) * (run.fx.foeHp || 1)) * (1 + run.omen * .14) * (gild ? 2.2 : 1);
  const e = { ...f, k, m, x, z, r: f.r * s, s, hp, max: hp, st: 'idle', t: .3 + R() * .5, a: Math.atan2(P.x - x, P.z - z), kx: 0, kz: 0, flash: 1, stun: 0, seed: R() * 9, gild, age: 0, cd: (f.every || 0) * (.4 + R() * .5) };
  if (gild) m.material.uniforms.uTint.value.set('#ffb52e'); if (f.fly) m.material.uniforms.uFlap.value = f.boss ? 7 : 15; if (!f.boss) m.scale.setScalar(.01); scene.add(m); foes.push(e); sparks.burst(x, .5, z, 12, ACTS[U.uAct.value].cols[1], 4, .3);
  if (f.boss) { if (k !== 'echo' && !run.asc && !PRO.met.includes(k)) { PRO.met.push(k); save(); } boss = e; e.phase = 0; e.n = 0; e.t = 1.1; $('boss').hidden = false; $('boss').firstElementChild.textContent = f.title || cur.echo; if (k === 'echo') { const w = creature('pick'); w.position.set(...GRIP.p); w.rotation.set(...GRIP.r); m.add(w); } drawBoss(); shake(.6); sfx.slam(); ripple(x, z, 1.8); if (k === 'lords') { const m = creature('lord'), g = creature('gnat'); scene.add(m); g.scale.setScalar(1.5); g.material.uniforms.uFlap.value = 40; g.visible = false; scene.add(g); e.gnat = g; e.segs = [{ x, z, a: 0, m }]; e.t = .1; } if (k === 'apep') { e.trail = []; e.segs = Array.from({ length: 13 }, (_, i) => { const m = creature('apepseg'); m.scale.setScalar(1 - i * .05); scene.add(m); return { x, z, m }; }); } } return e; }
const tele = (e, m) => { if (e.tele && e.tele !== m) e.tele.visible = false; e.tele = m || null; };
const line = (e, a, len, w) => marks.get(0, e.x + Math.sin(a) * len / 2, e.z + Math.cos(a) * len / 2, w, len / 2, a, CORAL, 1, { hold: 1 });
function shoot(x, z, a, sp, r = .23, o = {}) { sp *= run.fx.shots || 1; if (bul.length < 300) bul.push({ x: x + Math.sin(a) * .5, z: z + Math.cos(a) * .5, vx: Math.sin(a) * sp, vz: Math.cos(a) * sp, r, t: 6, col: DANGER, old: 0, ...o }); }
const ring = (e, n, sp, off = 0, gap = -1, gw = 1.6) => { for (let i = 0; i < n; i++) if (gap < 0 || Math.abs(((i - gap + n + n / 2) % n) - n / 2) > gw) shoot(e.x, e.z, off + i / n * 2 * PI, sp, .23, { by: e.name }); sfx.shoot(); };
const go = (e, st, t) => { e.st = st; e.t = t; e.t0 = t; };
const onScreen = e => Math.abs(e.x - camP.x) < .344 * camD * W / H * .94 && Math.abs(e.z - camP.z) < .344 * camD;
const shooting = () => foes.filter(e => e.ai === 'shoot' && (e.st === 'wind' || e.st === 'fire')).length;
const winding = () => foes.filter(e => e.st === 'wind' && !e.boss).length;

function ai(e, dt) {
  e.age += dt; e.flash = Math.max(0, e.flash - dt * 9); const sc = e.boss ? 1 : Math.min(1, e.age * 5) * e.s; const om = 1 + run.omen * .06;
  if (!e.boss) { e.x += 0; const f = Math.exp(-9 * dt); if (Math.abs(e.kx) + Math.abs(e.kz) > .2) { move(e, e.kx * dt * 3, e.kz * dt * 3, e.r); e.kx *= f; e.kz *= f; } }
  if (e.stun > 0) { e.stun -= dt; if (e.st === 'wind') { e.st = 'rest'; e.t = .2; } tele(e); return pose(e, sc, dt); }
  const dx = P.x - e.x, dz = P.z - e.z, d = hyp(dx, dz) || .01, to = Math.atan2(dx, dz); e.t -= dt; e.cd -= dt; let mx = 0, mz = 0, turn = 7;
  const walk = (a, k = 1) => { mx = Math.sin(a) * e.sp * k * om; mz = Math.cos(a) * e.sp * k * om; };
  const touch = (r, by = e.name) => { if (hyp(P.x - e.x, P.z - e.z) < e.r + r) hurt(by); };
  if (e.boss) BOSS[e.k](e, dt, { dx, dz, d, to }); else switch (e.ai) {
    case 'lunge': if (e.st === 'idle') { walk(to + Math.sin(e.age * 2 + e.seed) * .5); if (d < e.reach && e.t < 0 && winding() < 3) { go(e, 'wind', e.wind); sfx.warn(); } }
      else if (e.st === 'wind') { if (e.t > e.wind * .4) { e.a = to; tele(e); e.tele = line(e, to, e.reach + .7, .42); } if (e.tele) e.tele.material.uniforms.uV.value = 1 - e.t / e.t0; turn = 0; if (e.t < 0) { tele(e); go(e, 'go', (e.reach + .5) / e.dash); } }
      else if (e.st === 'go') { turn = 0; mx = Math.sin(e.a) * e.dash; mz = Math.cos(e.a) * e.dash; touch(.3); if (e.t < 0) go(e, 'rest', e.rest); } else if (e.t < 0) go(e, 'idle', .2 + R() * .4); break;
    case 'charge': if (e.st === 'idle') { walk(to, d > 4 ? 1 : .3); if (d < 9.5 && e.t < 0 && winding() < 3 && onScreen(e)) { go(e, 'wind', e.wind); sfx.warn(); } }
      else if (e.st === 'wind') { if (e.t > e.wind * .35) { e.a = to; tele(e); e.tele = line(e, to, Math.min(11, wallDist(e.x, e.z, to)), e.r); } if (e.tele) e.tele.material.uniforms.uV.value = 1 - e.t / e.t0; turn = 0; if (e.t < 0) { tele(e); go(e, 'go', .75); } }
      else if (e.st === 'go') { turn = 0; touch(.32); if (R() < dt * 30) sparks.burst(e.x, .2, e.z, 1, '#cbb', 2, .3); if (move(e, Math.sin(e.a) * e.dash * dt, Math.cos(e.a) * e.dash * dt, e.r)) { e.stun = .75; shake(.2); sfx.slam(); go(e, 'rest', .1); } else if (e.t < 0) go(e, 'rest', e.rest); } else if (e.t < 0) go(e, 'idle', .3 + R() * .5); break;
    case 'shoot': if (e.st === 'wind') { turn = 0; if (e.t > .22) { e.a = to; if (!e.tele) tele(e, marks.get(7, e.x, e.z, 7, 7, to, CORAL, 1, { hold: 1, dir: (e.fan - 1) / 2 * e.spread + .07 })); } if (e.tele) { e.tele.position.set(e.x, .06, e.z); e.tele.rotation.y = e.a; e.tele.material.uniforms.uV.value = 1 - e.t / e.t0; } if (e.t < 0) { tele(e); e.left = e.burst || 1; go(e, 'fire', 0); } }
      else if (e.st === 'fire') { if (e.t < 0) { for (let i = 0; i < e.fan; i++) shoot(e.x, e.z, e.a + (i - (e.fan - 1) / 2) * e.spread, e.bs * om, .23, { by: e.name }); sfx.shoot(); turn = 0; e.a += adiff(to, e.a) * .3; e.t = .13; if (--e.left <= 0) go(e, 'idle', .3); } }
      else { const s = Math.sin(e.seed) > 0 ? 1 : -1; const seen = onScreen(e); walk(!seen || d > 7 ? to : d < 3.6 ? to + PI : to + s * PI / 2, d < 3.6 ? .7 : .75); if (e.cd < 0 && seen && shooting() < 2) { if (e.k === 'gorgon' && !PRO.gorg) { PRO.gorg = 1; save(); tip('Gorgons fire where you were standing. Sidestep, or hit them to break their stare.', 6); } e.cd = e.every; go(e, 'wind', e.wind); sfx.warn(); } } break;
    case 'ring': if (e.st === 'wind') { if (e.t < 0) { ring(e, e.fan, e.bs * om, R()); shake(.12); go(e, 'idle', .5); } } else { walk(to); if (e.cd < 0 && onScreen(e)) { e.cd = e.every; go(e, 'wind', e.wind); sfx.warn(); } } break;
    case 'swoop': if (e.st === 'idle') { const s = Math.sin(e.seed * 3) > 0 ? 1 : -1; walk(d > 5 ? to : to + s * (1.5 + Math.sin(e.age * 5) * .4), 1); if (d < 5.5 && e.t < 0 && winding() < 4) { go(e, 'wind', e.wind); e.a = to; tele(e, line(e, to, 5, .34)); sfx.warn(); } }
      else if (e.st === 'wind') { turn = 0; if (e.tele) e.tele.material.uniforms.uV.value = 1 - e.t / e.t0; if (e.t < 0) { tele(e); go(e, 'go', .38); } } else if (e.st === 'go') { turn = 0; mx = Math.sin(e.a) * e.dash; mz = Math.cos(e.a) * e.dash; touch(.28); if (e.t < 0) go(e, 'idle', .8 + R()); } break;
    case 'bounce': turn = 0; if (e.st === 'idle') { if (e.t < 0) { go(e, 'go', 9e9); e.bx = R() < .5 ? .7 : -.7; e.bz = R() < .5 ? .7 : -.7; } } else { const x = e.x, z = e.z; if (move(e, e.bx * e.sp * om * dt * 1.4, 0, e.r) ) { e.bx = -e.bx; e.x = x; sfx.tap(); } if (move(e, 0, e.bz * e.sp * om * dt * 1.4, e.r)) { e.bz = -e.bz; e.z = z; } touch(.28); } break;
    case 'beam': if (e.st === 'idle') { walk(d < 5 ? to + PI : to + PI / 2, .8); if (e.cd < 0 && winding() < 3 && onScreen(e)) { e.cd = e.every + e.wind; go(e, 'wind', e.wind); sfx.warn(); } }
      else if (e.st === 'wind') { if (e.t > .32) { e.a = to; e.len = wallDist(e.x, e.z, to); tele(e); e.tele = line(e, to, e.len, .3); } if (e.tele) e.tele.material.uniforms.uV.value = 1 - e.t / e.t0; turn = 0;
        if (e.t < 0) { tele(e); marks.get(2, e.x + Math.sin(e.a) * e.len / 2, e.z + Math.cos(e.a) * e.len / 2, .8, e.len / 2, e.a, CORAL, .34, { y: .7 }); sfx.beam(); shake(.25); go(e, 'go', .16); } }
      else { turn = 0; const f = dx * Math.sin(e.a) + dz * Math.cos(e.a), s = Math.abs(dx * Math.cos(e.a) - dz * Math.sin(e.a)); if (f > 0 && f < e.len && s < .62) hurt(e.name); if (e.t < 0) go(e, 'idle', .4); } break;
    case 'slam': if (e.st === 'idle') { walk(to); if (d < 2.6 && e.t < 0) { go(e, 'wind', e.wind); tele(e, marks.get(1, e.x, e.z, 2.7 * e.s, 2.7 * e.s, 0, CORAL, 1, { hold: 1 })); sfx.warn(); } }
      else if (e.st === 'wind') { if (e.tele) { e.tele.position.set(e.x, .06, e.z); e.tele.material.uniforms.uV.value = 1 - e.t / e.t0; } if (e.t < 0) { tele(e); marks.get(3, e.x, e.z, 3.2, 3.2, 0, CORAL, .35); sfx.slam(); shake(.3); if (d < 2.7 * e.s + .2) hurt(e.name); go(e, 'rest', e.rest); } } else if (e.t < 0) go(e, 'idle', .2); break; }
  if (!e.boss) { for (const o of foes) if (o !== e && !o.boss && e.st !== 'go') { const ox = e.x - o.x, oz = e.z - o.z, q = hyp(ox, oz); if (q < e.r + o.r + .25 && q > .01) { mx += ox / q * 3; mz += oz / q * 3; } } if (mx || mz) move(e, mx * dt, mz * dt, e.r); if (turn) e.a += adiff(to, e.a) * Math.min(1, dt * turn); }
  pose(e, sc, dt); }
function pose(e, sc) {
  const u = e.m.material.uniforms, w = e.st === 'wind' ? 1 - e.t / e.t0 : 0, t = e.age * (e.sp * 1.6) + e.seed; u.uFlash.value = e.flash > .5 ? 1 : 0; u.uWalk.value = e.st === 'idle' ? 1 : e.st === 'go' ? 1.5 : 0; u.uStone.value = e.stun > 0 ? 1 : e.st === 'daze' ? .75 : 0; u.uWind.value = w > 0 ? .35 + .65 * w : 0;
  const mv = e.st === 'idle' || e.boss ? 1 : 0; e.m.position.set(e.x, e.sink ? .25 - e.sink * 3.4 : e.fly ? .25 + Math.sin(e.age * 4 + e.seed) * .16 : Math.abs(Math.sin(t)) * .12 * mv * (e.stun > 0 ? 0 : 1), e.z);
  e.m.rotation.set(e.st === 'go' ? .35 : -w * .3, e.ai === 'bounce' ? e.age * 11 : e.a, e.fly ? 0 : Math.sin(t) * .1 * mv); const q = 1 + e.flash * .16 + w * .1, S0 = e.boss ? 1.15 : sc * 1.12; e.m.scale.set(S0 * q, S0 / q * (1 - w * .06), S0 * q);
  if (e.hot) u.uWind.value = Math.max(u.uWind.value, e.hot); if (e.kneel) { e.m.position.y -= e.kneel * .35; e.m.rotation.x += e.kneel * .3; } if (e.hopY) e.m.position.y += e.hopY; if (e.spin) { e.m.rotation.z = e.spin; e.m.position.y += .3; } if (e.hop) e.m.position.y += e.hop * .5; }

function smash(e) { let n = 0; for (const [i, m] of cave.userData.pillars) { const x = i % F.w, y = i / F.w | 0; if (hyp(x - e.x, y - e.z) > e.r + 1.05) continue; cave.userData.pillars.delete(i); F.grid[i] = 1; cave.remove(m); m.material.dispose(); n++; sparks.burst(x, 1, y, 40, '#b79ad6', 9, .4, 1, 7); marks.get(3, x, y, 2.4, 2.4, 0, '#cbb2ea', .4); }
  if (n && !run.sm) { run.sm = 1; tip('He broke it. Each pillar saves you only once.', 3); } }
/* Bosses: each asks for one skill. Asterion: spacing. Camazotz: weaving. Apep: calm in the dark. */
const BOSS = {
  asterion(e, dt, { to, d }) {
    const mad = e.hp < e.max * .5; if (mad && !e.phase) { e.phase = 1; say('', 'He remembers what he is.'); for (const s of [-1, 1]) pendAt('shade', e.x + s * 3, e.z); shake(.6); }
    const q = mad ? .8 : 1; if (e.st === 'idle') { e.a += adiff(to, e.a) * dt * 4; if (d > 2.6) move(e, Math.sin(to) * e.sp * dt, Math.cos(to) * e.sp * dt, e.r); if (e.t < 0) { const k = e.n++ % 4; if (k === 0 || k === 2) { e.left = mad ? 3 : 2; go(e, 'wind', .84 * q); e.next = 'charge'; } else if (k === 1) { go(e, 'wind', .8 * q); e.next = 'slam'; tele(e, marks.get(1, e.x, e.z, 3.9, 3.9, 0, CORAL, 1, { hold: 1 })); } else { go(e, 'wind', .5); e.next = 'fan'; e.left = 3; } sfx.warn(); } }
    else if (e.st === 'wind') { if (e.next === 'charge' && e.t > .3) { e.a = to; tele(e); e.tele = line(e, to, wallDist(e.x, e.z, to), 1.15); } if (e.tele) e.tele.material.uniforms.uV.value = 1 - e.t / e.t0;
      if (e.t < 0) { tele(e); if (e.next === 'charge') go(e, 'go', 1.4); else if (e.next === 'slam') { if (d < 4.1) hurt(e.name); marks.get(3, e.x, e.z, 4.6, 4.6, 0, CORAL, .4); ring(e, mad ? 15 : 11, 5, R()); shake(.6); sfx.slam(); ripple(e.x, e.z, 1.5); go(e, 'idle', .8 * q); } else go(e, 'fan', 0); } }
    else if (e.st === 'go') { if (hyp(P.x - e.x, P.z - e.z) < e.r + .3) hurt(e.name); if (move(e, Math.sin(e.a) * 20 * dt, Math.cos(e.a) * 20 * dt, e.r) || e.t < 0) { smash(e); shake(.6); sfx.slam(); ripple(e.x, e.z, 1.2); ring(e, mad ? 11 : 7, 5.1, R()); if (--e.left > 0) go(e, 'wind', .7 * q); else { go(e, 'daze', mad ? 1.5 : 2); if (!run.dz) { run.dz = 1; tip('He is dazed. Hit him now.', 2); } } } }
    else if (e.st === 'fan') { e.a += adiff(to, e.a) * dt * 8; if (e.t < 0) { for (let i = -3; i <= 3; i++) shoot(e.x, e.z, to + i * .2 + (e.left % 2 ? .1 : 0), 7.6, .25, { by: e.name }); sfx.shoot(); e.t = .42; if (--e.left <= 0) go(e, 'idle', .7 * q); } }
    else if (e.t < 0) go(e, 'idle', .3); },
  echo(e, dt, { to, d }) { // it fights the way you do: dash, strike, light, flare
    const mad = e.hp < e.max * .5; if (mad && !e.phase) { e.phase = 1; say('', 'It remembers this part.'); }
    if (e.st === 'idle') { e.a += adiff(to, e.a) * dt * 9; const s = Math.sin(e.seed + (e.age * .5 | 0)) > 0 ? 1 : -1, k = d > 4.5 ? to : d < 2.8 ? to + PI : to + s * PI / 2; move(e, Math.sin(k) * e.sp * dt, Math.cos(k) * e.sp * dt, e.r);
      if (P.atk && d < 3.2 && e.cd < 0 && R() < dt * 7) { e.cd = 2.6; e.hop = to + s * 2; go(e, 'hop', .17); sfx.dash(); }
      else if (e.t < 0) { const k = e.n++ % 3; if (k === 1) { go(e, 'wind', .65); e.next = 'bolt'; } else if (k === 2 && mad) { go(e, 'wind', 1); e.next = 'flare'; tele(e, marks.get(1, e.x, e.z, 3.8, 3.8, 0, CORAL, 1, { hold: 1 })); } else { e.left = mad ? 3 : 2; go(e, 'wind', .66); e.next = 'cut'; } sfx.warn(); } }
    else if (e.st === 'hop') { move(e, Math.sin(e.hop) * 20 * dt, Math.cos(e.hop) * 20 * dt, e.r); if (e.t < 0) go(e, 'idle', .3); }
    else if (e.st === 'wind') { if (e.t > .24) { e.a = to; if (e.next === 'cut') { tele(e); e.tele = line(e, to, Math.min(5.6, wallDist(e.x, e.z, to)), .6); } else if (e.next === 'bolt' && !e.tele) tele(e, marks.get(7, e.x, e.z, 7.5, 7.5, to, CORAL, 1, { hold: 1, dir: .4 })); if (e.next === 'bolt' && e.tele) e.tele.rotation.y = to; } if (e.tele) e.tele.material.uniforms.uV.value = 1 - e.t / e.t0;
      if (e.t < 0) { tele(e); if (e.next === 'cut') { go(e, 'go', .2); sfx.dash(); } else if (e.next === 'bolt') { for (const i of [-1, 0, 1]) shoot(e.x, e.z, e.a + i * .33, 8, .26, { by: e.name }); sfx.shoot(); go(e, 'idle', mad ? .5 : .8); } else { marks.get(3, e.x, e.z, 4.4, 4.4, 0, CORAL, .4); sfx.flare(); shake(.4); ripple(e.x, e.z, 1.4); if (d < 4) hurt(e.name); ring(e, 12, 5, R()); go(e, 'daze', 1.5); } } }
    else if (e.st === 'go') { move(e, Math.sin(e.a) * 24 * dt, Math.cos(e.a) * 24 * dt, e.r); if (hyp(P.x - e.x, P.z - e.z) < e.r + .28) hurt(e.name); if (e.t < 0) { marks.get(4, e.x, e.z, 2.3, 2.3, e.a, CORAL, .24, { y: .8, dir: e.left % 2 ? 1 : -1 }); sfx.swing(2); if (hyp(P.x - e.x, P.z - e.z) < 2.1 && Math.abs(adiff(Math.atan2(P.x - e.x, P.z - e.z), e.a)) < 1.3) hurt(e.name); if (--e.left > 0) go(e, 'wind', .56); else go(e, 'daze', 1.3); } }
    else if (e.t < 0) go(e, 'idle', .5); },
  lethe(e, dt, { to, d }) { // the river. She asks you to read the whole room
    const o = cur, th = e.hp / e.max, ph = th < .33 ? 2 : th < .66 ? 1 : 0; e.drops ||= [];
    if (ph > e.phase) { e.phase = ph; say('', ph === 1 ? 'You asked me to take it from you.' : 'It was kinder not to know.'); for (const i of [-1, 1]) pendAt('lost', o.x + i * 5, o.y + 2); if (!e.under) { tele(e); go(e, 'idle', 1.4); } sfx.stone(); }
    for (const q of e.drops) { q.t -= dt; q.m.material.uniforms.uV.value = clamp(1 - q.t / q.t0, 0, 1); if (q.t <= 0) { q.m.visible = false; marks.get(3, q.x, q.z, 2.3, 2.3, 0, CORAL, .32); sparks.burst(q.x, .3, q.z, 12, '#9fe8f5', 6, .24, .5, 6); ripple(q.x, q.z, .5); if (hyp(P.x - q.x, P.z - q.z) < 1.75) hurt(e.name); if (ph) for (let i = 0; i < 4; i++) shoot(q.x, q.z, q.a + i * PI / 2, 5, .22, { by: e.name }); sfx.slam(); } } e.drops = e.drops.filter(q => q.t > 0);
    const drift = (x, z, sp) => { const a = Math.atan2(x - e.x, z - e.z), l = hyp(x - e.x, z - e.z); if (l > .3) move(e, Math.sin(a) * Math.min(sp, l * 4) * dt, Math.cos(a) * Math.min(sp, l * 4) * dt, e.r); return l; };
    e.sink = clamp((e.sink || 0) + (e.under ? dt * 3 : -dt * 5), 0, 1); if (e.st !== 'wind') e.a += adiff(to, e.a) * dt * 5;
    if (e.st === 'idle') { const a = to + PI + Math.sin(e.age * .7) * 1.2; if (d < 5) move(e, Math.sin(a) * e.sp * dt, Math.cos(a) * e.sp * dt, e.r); else drift(o.x, o.y - 2, e.sp); if (e.t < 0) { const L = ph ? ['tide', 'dive', 'spiral', 'rain', 'dive'] : ['tide', 'rain', 'dive'], k = L[e.n++ % L.length]; sfx.warn(); e.cd = .8; e.rows = 0;
        if (k === 'dive') { e.left = 1 + (ph > 0) + (ph > 1); go(e, 'under', .45); e.under = true; sfx.dash(); ripple(e.x, e.z, 1.2); } else { go(e, k, k === 'tide' ? 4.3 + ph * .5 : k === 'rain' ? 3.5 : 4.6); e.dir = R() < .5 ? 1 : -1; e.sp0 = R() * 6; if (!run['l' + k]) { run['l' + k] = 1; tip({ tide: 'Every wave has a gap.', rain: 'Keep moving.', spiral: 'It turns.' }[k], 3); } marks.get(3, e.x, e.z, 3.4, 3.4, 0, CORAL, .7); } } }
    else if (e.st === 'tide') { drift(o.x, o.y - 3, 7); if (e.cd < 0 && e.t > .9) { e.cd = 1.25 - ph * .12; const s = e.rows++ % 4, vert = s > 1, dir = s % 2 ? -1 : 1, c = clamp((vert ? P.x - o.x : P.z - o.y) + (R() - .5) * 6, -4.5, 4.5); ripple(vert ? o.x : o.x - dir * 8, vert ? o.y - dir * 7 : o.y, 1); sfx.beam();
        for (let l = vert ? -8 : -7; l <= (vert ? 8 : 7); l += .82) { if (Math.abs(l - c) < 1.45) continue; let x = vert ? o.x + l : o.x, z = vert ? o.y : o.y + l, n = 0; while (n++ < 12 && !solid(Math.round(x - (vert ? 0 : dir)), Math.round(z - (vert ? dir : 0)))) { if (vert) z -= dir; else x -= dir; } if (!solid(Math.round(x), Math.round(z))) shoot(x - (vert ? 0 : dir * .5), z - (vert ? dir * .5 : 0), vert ? (dir > 0 ? 0 : PI) : dir * PI / 2, 5.1 + ph * .4, .24, { by: e.name }); } } if (e.t < 0) go(e, 'idle', .9); }
    else if (e.st === 'rain') { drift(o.x + Math.sin(e.age) * 4, o.y - 3, 4); if (e.cd < 0 && e.t > .5) { e.cd = .5 - ph * .06; const x = P.x + P.vx * .28, z = P.z + P.vz * .28, t = .78; e.drops.push({ x, z, t, t0: t, a: R() * 2, m: marks.get(1, x, z, 1.8, 1.8, 0, CORAL, 1, { hold: 1 }) }); } if (e.t < 0) go(e, 'idle', .8); }
    else if (e.st === 'spiral') { drift(o.x, o.y, 9); const half = Math.abs(e.t - 2.1) < .35; if (e.t < 2.1 && !e.flip) { e.flip = 1; e.dir *= -1; ripple(e.x, e.z, 1); } if (e.cd < 0 && !half && e.t > .3) { e.cd = .12; e.sp0 += .25 * e.dir; const n = 2 + ph; for (let i = 0; i < n; i++) shoot(e.x, e.z, e.sp0 + i * 2 * PI / n, 4.7, .22, { by: e.name }); sfx.shoot(); } if (e.t < 0) { e.flip = 0; go(e, 'daze', 1.3); } }
    else if (e.st === 'under') { if (e.t < 0) { go(e, 'hunt', 1.9); tele(e, marks.get(1, e.x, e.z, 2.2, 2.2, 0, CORAL, 1, { hold: 1 })); } }
    else if (e.st === 'hunt') { const a = Math.atan2(P.x - e.x, P.z - e.z); if (d > .2) move(e, Math.sin(a) * (6.2 + ph * .5) * dt, Math.cos(a) * (6.2 + ph * .5) * dt, e.r); e.tele.position.set(e.x, .06, e.z); e.tele.material.uniforms.uV.value = .1 + .4 * (1 - e.t / e.t0); if (R() < dt * 26) sparks.burst(e.x, .2, e.z, 1, '#9fe8f5', 2, .24, .5, 3); if (e.t < 0) { go(e, 'rise', .6); sfx.warn(); } }
    else if (e.st === 'rise') { if (e.tele) e.tele.material.uniforms.uV.value = .5 + .5 * (1 - e.t / e.t0); if (e.t < 0) { tele(e); e.under = false; e.sink = .4; if (d < 2.35) hurt(e.name); marks.get(3, e.x, e.z, 3.2, 3.2, 0, CORAL, .4); ring(e, 12 + ph * 2, 5, R()); sparks.burst(e.x, .5, e.z, 40, '#bff6ff', 10, .3, .8, 9); shake(.5); sfx.slam(); ripple(e.x, e.z, 1.5); if (--e.left > 0) { go(e, 'gap', .55); } else go(e, 'daze', 2); } }
    else if (e.st === 'gap') { if (e.t < 0) { e.under = true; go(e, 'under', .35); } }
    else if (e.t < 0) go(e, 'idle', .5); },
  camazotz(e, dt, { to, d }) {
    const o = cur, th = e.hp / e.max; if (th < .66 - e.phase * .33) { e.phase++; for (const i of [-4, 4]) pendAt('bat', o.x + i, o.y - 4); say('', e.phase === 1 ? 'He laughs. He knows your name.' : 'The ball game is nearly over.'); }
    const q = 1 - e.phase * .12; if (e.st === 'idle') { const a = to + 1.5; e.a += adiff(to, e.a) * dt * 6; const k = d > 6 ? to : d < 3.5 ? to + PI : a; move(e, Math.sin(k) * e.sp * dt, Math.cos(k) * e.sp * dt, e.r); if (e.t < 0) { const k = e.n++ % 3; if (k === 0) { e.left = 2 + e.phase; go(e, 'wind', .8 * q); e.next = 'swoop'; } else go(e, 'home', 1.2), e.next = k === 1 ? 'spiral' : 'echo'; sfx.warn(); } }
    else if (e.st === 'wind') { if (e.t > .28) { e.a = to; tele(e); e.tele = line(e, to, Math.min(13, wallDist(e.x, e.z, to)), .95); } if (e.tele) e.tele.material.uniforms.uV.value = 1 - e.t / e.t0; if (e.t < 0) { tele(e); go(e, 'go', .52); sfx.dash(); } }
    else if (e.st === 'go') { if (hyp(P.x - e.x, P.z - e.z) < e.r + .25) hurt(e.name); if (move(e, Math.sin(e.a) * 24 * dt, Math.cos(e.a) * 24 * dt, e.r) || e.t < 0) { for (let i = -1; i <= 1; i++) shoot(e.x, e.z, to + i * .4, 5.4, .23, { by: e.name }); if (--e.left > 0) go(e, 'wind', .68 * q); else go(e, 'daze', 1.9); } }
    else if (e.st === 'home') { const a = Math.atan2(o.x - e.x, o.y - e.z), l = hyp(o.x - e.x, o.y - e.z); if (l > .3) move(e, Math.sin(a) * 11 * dt, Math.cos(a) * 11 * dt, e.r); if (l <= .4 || e.t < 0) { go(e, e.next, e.next === 'spiral' ? 3.3 : 3.5); e.cd = .75; sfx.warn(); marks.get(3, e.x, e.z, 3.4, 3.4, 0, CORAL, .7); if (!run.cz) { run.cz = 1; tip(e.next === 'spiral' ? 'Circle him in the same direction as the bullets.' : 'Every ring has a gap. Find it, or dash through.', 4); } e.sp0 = R() * 6; e.gap = R() * 24 | 0; } }
    else if (e.st === 'spiral') { e.a += dt * 5; if (e.cd < 0) { e.cd = .105; e.sp0 += .27; for (let i = 0; i < 2 + e.phase; i++) shoot(e.x, e.z, e.sp0 + i * 2 * PI / (2 + e.phase), 4.8, .22, { by: e.name }); sfx.shoot(); } if (e.t < 0) go(e, 'daze', 1.7); }
    else if (e.st === 'echo') { if (e.cd < 0) { e.cd = .98 * q; e.gap = (e.gap + 5 + R() * 5 | 0) % 26; ring(e, 26, 4.7, 0, e.gap, 2.6); ripple(e.x, e.z, .8); } if (e.t < 0) go(e, 'daze', 1.7); } else if (e.t < 0) go(e, 'idle', .5 * q); },
  apep(e, dt, { to }) {
    const o = cur, th = e.hp / e.max, ph = th < .33 ? 2 : th < .66 ? 1 : 0; if (ph > e.phase) { e.phase = ph; go(e, 'coil', 6.5); lampTo = 3.6; e.dark = 7; say('', ph === 1 ? 'It swallows the light.' : 'It has swallowed you before.'); sfx.stone(); }
    if (e.dark > 0 && (e.dark -= dt) <= 0) lampTo = 7; let want, sp = e.sp * (1 + e.phase * .14); const c = Math.atan2(e.x - o.x, e.z - o.y);
    if (e.st === 'idle') go(e, 'coil', 2.6);
    if (e.st === 'coil') { const a = c + .55; want = Math.atan2(o.x + Math.sin(a) * 6.3 - e.x, o.y + Math.cos(a) * 5.6 - e.z); if (e.cd < 0) { e.cd = 1.05 - e.phase * .2; e.sg = ((e.sg || 0) + 4) % 13; for (const i of [e.sg, (e.sg + 6) % 13]) { const s = e.segs[i]; shoot(s.x, s.z, Math.atan2(P.x - s.x, P.z - s.z), 6.4, .25, { by: e.name }); } sfx.shoot(); } if (e.t < 0) { e.left = 1 + (e.n++ % 2) + e.phase; go(e, 'wind', .62); sfx.warn(); } }
    else if (e.st === 'wind') { sp = .8; want = to; if (e.t > .2) { tele(e); e.tele = line(e, to, wallDist(e.x, e.z, to), 1.05); e.la = to; } if (e.tele) e.tele.material.uniforms.uV.value = 1 - e.t / e.t0; if (e.t < 0) { tele(e); e.a = e.la; go(e, 'go', 1.1); sfx.dash(); } }
    else if (e.st === 'go') { sp = 19; want = e.a; }
    else if (e.st === 'daze') { sp = .5; want = e.a; if (e.t < 0) go(e, 'coil', 2.6); }
    e.a += clamp(adiff(want, e.a), -dt * 4.6, dt * 4.6); const h = move(e, Math.sin(e.a) * sp * dt, Math.cos(e.a) * sp * dt, e.r);
    if (e.st === 'go' && (h || e.t < 0)) { shake(.5); sfx.slam(); ripple(e.x, e.z, 1.3); ring(e, 10 + e.phase * 3, 5.2, R()); if (--e.left > 0) go(e, 'wind', .5); else go(e, 'daze', 1.5); } else if (h) e.a += dt * 3;
    if (e.st !== 'daze' && hyp(P.x - e.x, P.z - e.z) < e.r + .25) hurt(e.name); const T = e.trail, l = T[0]; if (!l || hyp(l[0] - e.x, l[1] - e.z) > .14) { T.unshift([e.x, e.z]); if (T.length > 150) T.pop(); }
    let px = e.x, pz = e.z; e.segs.forEach((s, i) => { const p = T[Math.min(T.length - 1, 8 + i * 7)] || [e.x, e.z]; s.x += (p[0] - s.x) * Math.min(1, dt * 26); s.z += (p[1] - s.z) * Math.min(1, dt * 26); s.m.position.set(s.x, Math.sin(e.age * 3 - i * .6) * .08, s.z); s.m.rotation.y = Math.atan2(px - s.x, pz - s.z); s.m.material.uniforms.uFlash.value = e.flash > .25 ? .5 : 0; px = s.x; pz = s.z; if (e.st !== 'daze' && hyp(P.x - s.x, P.z - s.z) < .85) hurt(e.name); }); },
};

/* New bosses. Talos: get behind him. The lords: know which one is real. Ammit: three fights in one body. */
const bossKey = () => run.bosses[U.uAct.value];
// circles that land after a warning
function dropAt(e, x, z, r, t, o = {}) { (e.drops ||= []).push({ x, z, r, t, t0: t, ...o, m: marks.get(1, x, z, r, r, 0, CORAL, 1, { hold: 1 }) }); }
function drops(e, dt) { for (const q of e.drops ||= []) { q.t -= dt; q.m.position.set(q.x, .06, q.z); q.m.material.uniforms.uV.value = clamp(1 - q.t / q.t0, 0, 1); if (q.t > 0) continue; q.m.visible = false; marks.get(3, q.x, q.z, q.r * 1.3, q.r * 1.3, 0, CORAL, .32); sparks.burst(q.x, .3, q.z, 14, q.c || '#e0a577', 7, .26, .5, 7); ripple(q.x, q.z, .5); sfx.slam(); shake(.16); if (hyp(P.x - q.x, P.z - q.z) < q.r + .1) hurt(e.name); for (let i = 0; i < (q.n || 0); i++) shoot(q.x, q.z, (q.a || 0) + i * 2 * PI / q.n, 5, .22, { by: e.name }); } e.drops = e.drops.filter(q => q.t > 0); }
const facing = e => Math.abs(adiff(Math.atan2(P.x - e.x, P.z - e.z), e.a));
const turnTo = (e, a, w, dt) => { e.a += clamp(adiff(a, e.a), -w * dt, w * dt); };
const cone = (e, r, half) => tele(e, marks.get(7, e.x, e.z, r, r, e.a, CORAL, 1, { hold: 1, dir: half }));
Object.assign(BOSS, {
  talos(e, dt, { to, d }) {
    drops(e, dt); const mad = e.hp < e.max * .5, back = facing(e) > 1.7; e.behind = back && d < 4 ? (e.behind || 0) + dt : 0; e.hot = Math.max(0, (e.hot || 0) - dt * (e.st === 'burn' || e.st === 'heat' ? 0 : 1.4)); e.kneel = clamp((e.kneel || 0) + (e.st === 'daze' ? dt * 5 : -dt * 5), 0, 1);
    if (mad && !e.phase) { e.phase = 1; say('', 'The nail is loose.'); shake(.6); sfx.stone(); }
    if (R() < dt * (mad ? 14 : 5)) sparks.burst(e.x - Math.sin(e.a) * .7, .5 + R() * 2, e.z - Math.cos(e.a) * .7, 1, '#8ff7ff', 1.2, .22, .6, 1);
    if (e.st === 'idle') { turnTo(e, to, mad ? 2.1 : 1.6, dt); if (d > 2.8 && !back) move(e, Math.sin(e.a) * e.sp * dt, Math.cos(e.a) * e.sp * dt, e.r);
      if (e.t < 0) { const L = ['sweep', 'rocks', 'burn', 'sweep', 'stomp'], k = e.behind > 1.5 ? 'stomp' : L[e.n++ % L.length]; e.next = k; sfx.warn();
        if (k === 'sweep') { e.left = mad ? 2 : 1; go(e, 'wind', .8); } else if (k === 'stomp') { go(e, 'wind', .85); tele(e, marks.get(1, e.x, e.z, 3.5, 3.5, 0, CORAL, 1, { hold: 1 })); } else if (k === 'rocks') { go(e, 'rocks', mad ? 2.7 : 2.1); e.cd = .3; } else { go(e, 'heat', 1.1); if (!run.tb) { run.tb = 1; tip('He is burning. Keep away until he cools.', 3); } } } }
    else if (e.st === 'wind') { if (e.next === 'sweep') { if (e.t > .34) { turnTo(e, to, 5, dt); cone(e, 4.9, 1.35); } if (e.tele) e.tele.position.set(e.x, .06, e.z); } if (e.tele) e.tele.material.uniforms.uV.value = 1 - e.t / e.t0;
      if (e.t < 0) { tele(e); shake(.35); sfx.slam(); if (e.next === 'sweep') { marks.get(4, e.x, e.z, 5.3, 5.3, e.a, CORAL, .32, { y: .8, dir: e.left % 2 ? 1 : -1 }); sfx.swing(2); if (d < 5 && facing(e) < 1.4) hurt(e.name); if (--e.left > 0) go(e, 'wind', .72); else go(e, 'rest', .95); }
        else { marks.get(3, e.x, e.z, 4.4, 4.4, 0, CORAL, .4); ripple(e.x, e.z, 1.4); if (d < 3.6) hurt(e.name); ring(e, mad ? 16 : 12, 5, R()); smash(e); go(e, 'rest', .9); } } }
    else if (e.st === 'rocks') { turnTo(e, to, 1.2, dt); if (e.cd < 0 && e.t > .3) { e.cd = .5; dropAt(e, P.x + P.vx * .34 + (R() - .5), P.z + P.vz * .34 + (R() - .5), 1.75, .95, { n: mad ? 6 : 4, a: R() * 2 }); sfx.swing(0); } if (e.t < 0) go(e, 'rest', .5); }
    else if (e.st === 'heat') { e.hot = 1 - e.t / e.t0; turnTo(e, to, 2.4, dt); if (R() < dt * 40) sparks.burst(e.x + (R() - .5) * 2, R() * 3, e.z + (R() - .5) * 2, 1, '#ff8a3a', 1.5, .26, .6, 4); if (e.t < 0) { go(e, 'burn', mad ? 4 : 3.3); e.cd = .1; sfx.flare(); marks.get(3, e.x, e.z, 3, 3, 0, CORAL, .4); } }
    else if (e.st === 'burn') { e.hot = 1; turnTo(e, to, mad ? 3 : 2.5, dt); if (move(e, Math.sin(e.a) * 5.5 * dt, Math.cos(e.a) * 5.5 * dt, e.r)) smash(e); if (d < e.r + .5) hurt(e.name); if (R() < dt * 34) sparks.burst(e.x + (R() - .5) * 1.8, R() * 2.6, e.z + (R() - .5) * 1.8, 1, '#ff8a3a', 1.2, .28, .6, 4); if (e.cd < 0) { e.cd = .24; const s = Math.sin(e.age * 9) > 0 ? .5 : -.5; bul.push({ x: e.x - Math.sin(e.a) * 1.1 + Math.cos(e.a) * s, z: e.z - Math.cos(e.a) * 1.1 - Math.sin(e.a) * s, vx: 0, vz: 0, r: .26, t: mad ? 3 : 2.2, col: DANGER, old: 0, by: e.name }); }
      if (e.t < 0) { go(e, 'daze', mad ? 2.1 : 2.7); sfx.stone(); sparks.burst(e.x, 2, e.z, 40, '#cfd6e6', 5, .4, 1, 6); if (!run.tz) { run.tz = 1; tip('He has gone cold. Hit him anywhere.', 2.6); } } }
    else { if (e.st === 'rest') turnTo(e, to, .7, dt); if (e.t < 0) go(e, 'idle', mad ? .25 : .5); } },
  lords(e, dt, { to, d }) { // e is always the real one. The other is painted wood
    const o = cur, p = e.segs[0], ph = e.phase, th = e.hp / e.max; drops(e, dt); e.knock = Math.max(0, (e.knock || 0) - dt);
    if (th < .66 - ph * .33 && e.st !== 'mix') { e.phase++; tele(e); endBall(e); say('', e.phase === 1 ? 'They have changed places.' : 'Nobody is laughing now.'); go(e, 'daze', .8); }
    const put = (r, q = 1) => { const k = Math.min(1, dt * 14 * q), X = o.x + Math.sin(e.th) * r, Z = o.y + Math.cos(e.th) * r * .84, X2 = 2 * o.x - X, Z2 = 2 * o.y - Z; e.x += (X - e.x) * k; e.z += (Z - e.z) * k; p.x += (X2 - p.x) * k; p.z += (Z2 - p.z) * k; };
    if (p.fuse > 0 && (p.fuse -= dt) <= 0) { for (let i = 0; i < 12; i++) shoot(p.x, p.z, i / 12 * 2 * PI, 5.2, .23, { by: 'a wooden joke' }); sfx.shoot(); marks.get(3, p.x, p.z, 2.6, 2.6, 0, CORAL, .35); }
    if (e.th === undefined) { e.th = PI / 2; p.x = 2 * o.x - e.x; p.z = e.z; go(e, 'mix', 1.6); }
    if (e.st === 'idle') { go(e, 'mix', 1.25 - ph * .1); sfx.dash(); }
    if (e.st === 'mix') { const k = 1 - e.t / e.t0, r = 6.2 * Math.abs(1 - 2 * k) + .5; if (k > .5 && !e.sw) { e.sw = 1; if (R() < .5) { e.th += PI; [e.x, p.x] = [p.x, e.x]; [e.z, p.z] = [p.z, e.z]; } ripple(o.x, o.y, 1); sfx.slip(); } e.th += dt * (5.5 + ph) * (e.n % 2 ? 1 : -1); put(r, 1.4); e.under = true; if (R() < dt * 70) for (const q of [e, p]) sparks.burst(q.x + (R() - .5), .3 + R() * 2, q.z + (R() - .5), 1, R() < .5 ? '#7a30e0' : '#17b893', 2, .4, .5, 3);
      if (e.t < 0) { e.under = false; e.sw = 0; e.gn = 0; e.lean = undefined; go(e, 'sting', .95 - ph * .12); } }
    else if (e.st === 'sting') { if (!land) { const k = Math.round(e.th / PI) * PI + (e.lean ??= (R() - .5) * .9); e.th += (k - e.th) * Math.min(1, dt * 7); } put(6.2); // on a tall screen, one stands above and one below, so both can be seen
      const k = Math.min(1, (1 - e.t / e.t0) * 1.5), g = e.gnat; g.visible = true; g.position.set(o.x + (e.x - o.x) * k + Math.sin(S.t * 13) * .5 * (1 - k), 3.6 - k * .5 + Math.sin(S.t * 21) * .12, o.y + (e.z - o.y) * k + Math.cos(S.t * 11) * .5 * (1 - k)); g.rotation.y = Math.atan2(e.x - o.x, e.z - o.y); if (k >= 1 && !e.gn) { e.gn = 1; e.flash = 1; sfx.tap(); num('Ow!', e.x, e.z, 0); if (!run.tg) { run.tg = 1; tip('The mosquito only bites the real one.', 4); } }
      if (e.t < 0) { const L = ['fans', 'ball', 'beam'], q = L[e.n++ % 3]; e.dir = R() < .5 ? 1 : -1; e.sk = 0; e.cd = .3; go(e, q, { fans: 3.3 + ph * .5, ball: 99, beam: 5.2 }[q]); sfx.warn(); if (q === 'ball') { e.left = 5 + ph; e.who = 0; serve(e); if (!run.tl) { run.tl = 1; tip('It is a ball game. Strike the ball back at the real one.', 4.5); } } } }
    else if (e.st === 'fans') { put(6.2); if (e.cd < 0 && e.t > .25) { e.cd = .56 - ph * .06; const q = e.sk++ % 2 ? p : e, a = Math.atan2(P.x - q.x, P.z - q.z), n = 2 + (ph > 0); for (let i = -n; i <= n; i++) shoot(q.x, q.z, a + i * .27, 6.2, .23, { by: e.name }); q.hop = 1; sfx.shoot(); } if (e.t < 0) go(e, 'daze', .9); }
    else if (e.st === 'beam') { const live = e.t < 4.2, turn = ph && e.t < 2.4 ? -1 : 1, hold = ph && Math.abs(e.t - 2.4) < .28; if (live && !hold) e.th += dt * (.68 + ph * .12) * e.dir * turn; put(6.4); const X = e.x - p.x, Z = e.z - p.z, L = hyp(X, Z), a = Math.atan2(X, Z); if (!live) { if (!e.tele) tele(e, marks.get(0, 0, 0, .5, 1, 0, CORAL, 1, { hold: 1 })); e.tele.material.uniforms.uV.value = clamp(1 - (e.t - 4.2) / 1, 0, .99); } else if (!e.lit) { e.lit = 1; tele(e, marks.get(2, 0, 0, 1, 1, 0, CORAL, 1, { hold: 1, y: .8, v: .15 })); sfx.beam(); shake(.3); }
      const m = e.tele; m.position.set((e.x + p.x) / 2, live ? .8 : .06, (e.z + p.z) / 2); m.rotation.y = a; m.scale.set(live ? .85 + Math.sin(S.t * 40) * .1 : .4, 1, L / 2); if (live) { const f = ((P.x - p.x) * X + (P.z - p.z) * Z) / L, s = Math.abs((P.x - p.x) * Z - (P.z - p.z) * X) / L; if (f > 0 && f < L && s < .55) hurt(e.name); if (e.cd < 0) { e.cd = .4; sfx.beam(); } } if (e.t < 0) { e.lit = 0; tele(e); go(e, 'daze', 1); } }
    else if (e.st === 'ball') ballStep(e, dt);
    else if (e.st === 'daze') { put(6.2, .4); if (e.t < 0) { endBall(e); go(e, 'idle', 0); } }
    if (e.st !== 'sting' && e.gnat.visible) { const g = e.gnat; if (e.st === 'mix') g.visible = false; else g.position.set(e.x + Math.sin(S.t * 2.4) * .7, 3.7 + Math.sin(S.t * 5) * .1, e.z + Math.cos(S.t * 2.4) * .7), g.rotation.y = S.t * 2.4 + PI / 2; }
    for (const q of [e, p]) { q.a += adiff(Math.atan2(P.x - q.x, P.z - q.z), q.a || 0) * Math.min(1, dt * 8); q.hop = Math.max(0, (q.hop || 0) - dt * 4); if (e.st !== 'mix') { const l = hyp(P.x - q.x, P.z - q.z), m = e.r + .35; if (l < m && l > .01) move(P, (P.x - q.x) / l * (m - l), (P.z - q.z) / l * (m - l), .36); } } // they never hurt you just by standing there
    const u = p.m.material.uniforms, mix = e.st === 'mix' ? .55 : 1; p.m.position.set(p.x, p.hop * .5, p.z); p.m.rotation.set(p.fuse > 0 ? Math.sin(S.t * 60) * .08 : 0, p.a, 0); p.m.scale.setScalar(1.15 * (1 + (p.fl || 0) * .12)); p.fl = Math.max(0, (p.fl || 0) - dt * 6); u.uFlash.value = p.fl > .6 ? 1 : 0; u.uStone.value = e.st === 'daze' ? .75 : 0; },
  ammit(e, dt, { to, d }) {
    const o = cur, th = e.hp / e.max, ph = th < .33 ? 2 : th < .66 ? 1 : 0, bite = (r, half) => d < r && facing(e) < half; drops(e, dt); e.spin = 0; e.hopY = Math.max(0, (e.hopY || 0) - dt * 12);
    if (ph > e.phase && !['air', 'go'].includes(e.st)) { e.phase = ph; e.n = 0; tele(e); say('', ph === 1 ? 'The crocodile is full. The lion is not.' : 'Last comes the weight.'); sfx.stone(); shake(.6); toScale(e); return; }
    if (e.st === 'idle') { turnTo(e, to, 5, dt); if (d > 3) move(e, Math.sin(to) * e.sp * dt, Math.cos(to) * e.sp * dt, e.r);
      if (e.t < 0) { const L = [['snap', 'roll', 'snap', 'weigh'], ['pounce', 'roar', 'pounce', 'weigh'], ['stampede', 'quake', 'stampede', 'weigh']][e.phase], k = L[e.n++ % 4]; e.next = k; sfx.warn();
        if (k === 'weigh') toScale(e); else if (k === 'snap') { e.left = 4; go(e, 'wind', .5); } else if (k === 'roll') { e.left = 2; go(e, 'wind', .8); } else if (k === 'pounce') { e.left = 3; go(e, 'wind', .35); } else if (k === 'roar') { e.left = 3; e.cd = .75; e.gap = R() * 26 | 0; go(e, 'roar', 3.4); marks.get(3, e.x, e.z, 3.4, 3.4, 0, CORAL, .7); } else if (k === 'stampede') { e.left = 3; go(e, 'wind', .75); } else { e.left = 3; e.cd = 0; go(e, 'quake', 2.6); } } }
    else if (e.st === 'wind') { const k = e.next, lock = k === 'snap' ? .2 : .28; if (e.t > lock) { if (k === 'pounce') turnTo(e, to, 8, dt); else { turnTo(e, to, 9, dt); if (k === 'snap') cone(e, 5.4, .55); else { tele(e); e.a = to; e.tele = line(e, to, wallDist(e.x, e.z, to), k === 'roll' ? 1.2 : 1.35); } } } if (e.tele) e.tele.material.uniforms.uV.value = 1 - e.t / e.t0;
      if (e.t < 0) { tele(e); if (k === 'snap') { go(e, 'snap', .19); sfx.dash(); } else if (k === 'pounce') { e.fx = e.x; e.fz = e.z; e.tx = P.x + P.vx * .22; e.tz = P.z + P.vz * .22; if (solid(Math.round(e.tx), Math.round(e.tz))) { e.tx = P.x; e.tz = P.z; } go(e, 'air', .72 - .06 * (3 - e.left)); tele(e, marks.get(1, e.tx, e.tz, 2.3, 2.3, 0, CORAL, 1, { hold: 1 })); sfx.dash(); } else { go(e, 'go', 1.5); sfx.dash(); } } }
    else if (e.st === 'snap') { move(e, Math.sin(e.a) * 17 * dt, Math.cos(e.a) * 17 * dt, e.r); if (e.t < 0) { marks.get(4, e.x, e.z, 3.4, 3.4, e.a, CORAL, .22, { y: .8, dir: e.left % 2 ? 1 : -1 }); sfx.hit(e.left, 1); shake(.2); if (bite(3.3, .8)) hurt(e.name); if (--e.left > 0) go(e, 'wind', .42); else go(e, 'daze', 1.1); } }
    else if (e.st === 'go') { const roll = e.next === 'roll', v = roll ? 16 : 20; if (roll) e.spin = e.age * 14; if (hyp(P.x - e.x, P.z - e.z) < e.r + .3) hurt(e.name); if (R() < dt * 40) sparks.burst(e.x, .3, e.z, 1, '#d9c08a', 3, .35, .5, 3); if (move(e, Math.sin(e.a) * v * dt, Math.cos(e.a) * v * dt, e.r) || e.t < 0) { smash(e); shake(.6); sfx.slam(); ripple(e.x, e.z, 1.3); ring(e, roll ? 14 : 9, 5.2, R()); if (--e.left > 0) go(e, 'wind', .5); else go(e, 'daze', 1.45); } }
    else if (e.st === 'air') { const k = 1 - e.t / e.t0; e.x = e.fx + (e.tx - e.fx) * Math.max(0, k); e.z = e.fz + (e.tz - e.fz) * Math.max(0, k); e.hopY = Math.sin(Math.min(1, k) * PI) * 3; if (e.tele) e.tele.material.uniforms.uV.value = clamp(k, 0, 1); if (e.t < 0) { tele(e); e.hopY = 0; if (hyp(P.x - e.x, P.z - e.z) < 2.45) hurt(e.name); marks.get(3, e.x, e.z, 3.4, 3.4, 0, CORAL, .4); ring(e, 9, 5.4, R()); shake(.45); sfx.slam(); ripple(e.x, e.z, 1.1); if (--e.left > 0) go(e, 'wind', .24); else go(e, 'daze', 1.3); } }
    else if (e.st === 'roar') { turnTo(e, to, 3, dt); if (e.cd < 0 && e.left > 0) { e.cd = .95; e.left--; e.gap = (e.gap + 6 + R() * 8 | 0) % 26; ring(e, 26, 5, 0, e.gap, 2.4); ripple(e.x, e.z, 1); shake(.25); sfx.beam(); } if (e.t < 0) go(e, 'daze', 1); }
    else if (e.st === 'quake') { turnTo(e, to, 4, dt); if (e.cd < 0 && e.left > 0) { e.cd = .72; e.left--; shake(.3); sfx.slam(); e.hopY = .5; for (const w of e.left % 2 ? [-.5, 0, .5] : [-.25, .25]) for (let i = 0; i < 5; i++) { const q = 2.4 + i * 2.1, x = e.x + Math.sin(to + w) * q, z = e.z + Math.cos(to + w) * q; if (!solid(Math.round(x), Math.round(z))) dropAt(e, x, z, 1.05, .6 + i * .13); } } if (e.t < 0) go(e, 'daze', 1); }
    else if (e.st === 'scale') { const a = Math.atan2(o.x - e.x, o.y - 5 - e.z), l = hyp(o.x - e.x, o.y - 5 - e.z); turnTo(e, 0, 6, dt); if (l > .3) move(e, Math.sin(a) * 13 * dt, Math.cos(a) * 13 * dt, e.r); if (l < .5 || e.t < 0) { go(e, 'weigh', 0); e.left = 3 + e.phase; e.half = null; if (!run.tw) { run.tw = 1; tip('She is weighing your heart. Get to the lighter side.', 4); } } }
    else if (e.st === 'weigh') { turnTo(e, 0, 6, dt); if (!e.half) { const vert = R() < (land ? .6 : .22), s = (vert ? P.x - o.x : P.z - o.y) > 0 ? 1 : -1, k = R() < .82 ? s : -s; e.half = { vert, s: k }; const T = 1.12 - e.phase * .1; go(e, 'weigh', T); for (let i = -2; i <= 2; i++) shoot(e.x, e.z, to + i * .3, 5.6 + e.phase * .4, .23, { by: e.name }); tele(e, vert ? marks.get(0, o.x + k * 4.75, o.y, 4.7, 8.6, 0, CORAL, 1, { hold: 1 }) : marks.get(0, o.x, o.y + k * 4.35, 4.3, 9.4, PI / 2, CORAL, 1, { hold: 1 })); sfx.warn(); }
      const h = e.half; if (R() < dt * 26 && (h.vert ? P.x - o.x : P.z - o.y) * h.s > -.4) { const x = P.x + (R() - .5) * 2, z = P.z + (R() - .5) * 2; for (let i = 0; i < 3; i++) sparks.burst(x - (h.vert ? h.s * i * .45 : 0), .25, z - (h.vert ? 0 : h.s * i * .45), 1, '#eafcff', .3, .3, .3 + i * .1, .4); } e.tele.material.uniforms.uV.value = clamp(1 - e.t / e.t0, 0, 1); if (e.t < 0) { tele(e); const v = h.vert ? P.x - o.x : P.z - o.y; if (v * h.s > -.1) hurt('the scales'); shake(.5); sfx.slam(); sfx.stone(); ripple(h.vert ? o.x + h.s * 5 : o.x, h.vert ? o.y : o.y + h.s * 4.5, 1.3); for (let i = 0; i < 26; i++) { const u = (R() - .5) * 15, w = R() * 8; sparks.burst(h.vert ? o.x + h.s * w : o.x + u, .2, h.vert ? o.y + u : o.y + h.s * w, 1, '#ffb84a', 3, .34, .6, 8); } e.half = null; if (--e.left <= 0) go(e, 'daze', 1.3); } }
    else if (e.t < 0) go(e, 'idle', .18); },
});
function toScale(e) { go(e, 'scale', 1.4); sfx.stone(); }
// the ball game
function serve(e) { const from = e.who ? e.segs[0] : e; e.b = null; e.wt = Math.max(.42, .62 - e.phase * .06); e.w0 = e.wt; from.hop = 1; }
function endBall(e) { if (e.b) e.b.t = 0; e.b = null; }
function ballStep(e, dt) { const o = cur, p = e.segs[0], from = e.who ? p : e, other = e.who ? e : p;
  if (!e.b) { // the receiver slides round to stand behind you
    const a = Math.atan2(P.x - from.x, P.z - from.z), L = Math.min(wallDist(P.x, P.z, a) - 1.3, 7), tx = P.x + Math.sin(a) * Math.max(2.6, L), tz = P.z + Math.cos(a) * Math.max(2.6, L), k = Math.min(1, dt * 8); if (!solid(Math.round(tx), Math.round(tz))) { other.x += (tx - other.x) * k; other.z += (tz - other.z) * k; }
    if (e.wt > .16) { tele(e, marks.get(0, 0, 0, .5, 1, 0, CORAL, 1, { hold: 1 })); if (e.old) e.old.visible = false; e.old = e.tele; e.ba = a; const l = hyp(other.x - from.x, other.z - from.z) / 2; e.tele.position.set(from.x + Math.sin(a) * l, .06, from.z + Math.cos(a) * l); e.tele.scale.set(.5, 1, l); e.tele.rotation.y = a; } if (e.tele) e.tele.material.uniforms.uV.value = clamp(1 - e.wt / e.w0, 0, 1);
    if ((e.wt -= dt) < 0) { tele(e); e.old = null; const v = 10.5 + e.phase + (5 - Math.min(5, e.left)) * .8; e.b = { x: from.x + Math.sin(e.ba) * 1.2, z: from.z + Math.cos(e.ba) * 1.2, vx: Math.sin(e.ba) * v, vz: Math.cos(e.ba) * v, r: .5, t: 9, col: DANGER, old: 0, by: 'the ball game', ball: 1 }; bul.push(e.b); sfx.hit(3, 1); shake(.12); } return; }
  const b = e.b, k = P.atk; if (b.t <= 0) { e.b = null; go(e, 'daze', 1.1); return; }
  if (R() < dt * 60) sparks.burst(b.x, .8, b.z, 1, b.ours ? LAMP : '#ff6a3a', 1, .34, .35);
  if (k && k.t < .16 && !b.ours && hyp(b.x - P.x, b.z - P.z) < k.rng + .75 && (hyp(b.x - P.x, b.z - P.z) < 1.1 || Math.abs(adiff(Math.atan2(b.x - P.x, b.z - P.z), k.a)) < k.arc + .3)) { // strike it, toward whoever you are pushing at
    const w = IN.mouse && !coarseNow() ? k.a : IN.len > .3 ? Math.atan2(IN.x, IN.z) : Math.atan2(-b.vx, -b.vz); let a = w, bw = 1.2; for (const q of [e, p]) { const h = Math.atan2(q.x - b.x, q.z - b.z), f = Math.abs(adiff(h, w)); if (f < bw) { bw = f; a = h; } } b.vx = Math.sin(a) * 21; b.vz = Math.cos(a) * 21; b.ours = 1; b.mine = .01; b.hits = new Set([e]); b.col = ballC; b.old = .1; S.freeze = .08; shake(.4); sfx.hit(6, 1); sfx.slip(); marks.get(3, b.x, b.z, 1.8, 1.8, 0, LAMP, .3); ripple(b.x, b.z, .8); trance(8); num('Struck!', P.x, P.z, 1); }
  if (b.ours) { for (const q of [e, p]) if (hyp(b.x - q.x, b.z - q.z) < e.r + .75) { b.t = 0; e.b = null; if (q === p) { wood(e); go(e, 'daze', .9); } else { hit(e, 110, Math.atan2(b.vx, b.vz), { big: 1 }); sparks.burst(e.x, 1.6, e.z, 50, LAMP, 11, .34, .8, 7); shake(.7); sfx.flare(); ripple(e.x, e.z, 1.6); if (!e.dead) { go(e, 'daze', 2.6); num('Point!', e.x, e.z + 1, 1); } } return; } return; }
  if (hyp(b.x - other.x, b.z - other.z) < e.r + .5) { b.t = 0; e.b = null; other.hop = 1; sfx.hit(2, 1); if (--e.left <= 0) go(e, 'daze', 1.2); else { e.who = 1 - e.who; serve(e); } } }
function wood(e) { const p = e.segs[0]; if (e.knock > 0) return; e.knock = .5; p.fl = 1; sfx.wood(); num('Wood', p.x, p.z, 0); sparks.burst(p.x, 1.4, p.z, 14, '#b98a5a', 6, .26, .5, 6); if (!(p.fuse > 0)) p.fuse = .55; if (!run.tk) { run.tk = 1; say('', 'They laugh. That one is wood.'); } }
const pendAt = (k, x, z) => { if (solid(Math.round(x), Math.round(z))) { x = cur.x; z = cur.y; } pend.push({ t: .7, k, x, z, m: marks.get(5, x, z, .95, .95, 0, '#fff', 1, { v: 1, hold: 1 }) }); };

function bullets(dt) {
  for (const b of bul) { b.t -= dt; b.old += dt;
    if (b.home) { let q = null, qd = 9; for (const e of foes) if (!e.dead && !b.hits.has(e)) { const d = hyp(e.x - b.x, e.z - b.z); if (d < qd) { qd = d; q = e; } } if (q) { const a = Math.atan2(b.vx, b.vz), w = a + clamp(adiff(Math.atan2(q.x - b.x, q.z - b.z), a), -dt * 9, dt * 9); b.vx = Math.sin(w) * 12; b.vz = Math.cos(w) * 12; } }
    b.x += b.vx * dt; b.z += b.vz * dt; const w = solid(Math.round(b.x), Math.round(b.z));
    if (w) { if (b.home && !b.bn) { b.bn = 1; b.vx *= -1; b.vz *= -1; } else { b.t = 0; sparks.burst(b.x, .7, b.z, 3, b.mine ? '#ffe9b0' : '#ff8a6a', 3, .18, .25); } }
    if (b.mine) { for (const e of foes) if (!e.dead && !b.hits.has(e)) { const n = near(e, b.x, b.z); if (n.d < e.r + b.r + .1) { b.hits.add(e); hit(e, b.mine, Math.atan2(b.vx, b.vz), { kb: 4, part: n.part }); if (!b.pierce) { b.t = 0; break; } } } }
    else if (b.t > 0 && hyp(P.x - b.x, P.z - b.z) < b.r + .24 && hurt(b.by)) b.t = 0; }
  bul = bul.filter(b => b.t > 0); }

function things_(dt) {
  for (const t of things) { t.t += dt; const d = hyp(P.x - t.x, P.z - t.z); if (t.gate || t.k === 'slab' || t.k === 'exit') { ascThing(t, dt, d); if (S.mode !== 'play') return; continue; } if (t.done) continue;
    if (t.k === 'flame') { t.mesh.position.y = .8 + Math.sin(t.t * 3) * .15; if (d < 1.1 && P.hp < P.max) { t.done = 1; scene.remove(t.mesh); heal(1); } }
    else if (t.k === 'altar') { if (d < 1.55 && t.t > .5) { t.done = 1; t.mesh.material.uniforms.uStone.value = 1; t.mem ? recall() : offer(); } else if (R() < dt * 9) sparks.burst(t.x, .8, t.z, 1, GOLD, 1, .22, 1, 5); }
    else if (t.k === 'stele') { if (d < 1.6) { t.done = 1; tablet(); } }
    else if (t.k === 'well') { t.hold = d < 1 && t.t > .8 ? (t.hold || 0) + dt : 0; if (t.hold > .22) { t.done = 1; run.depth++; if (run.depth === 3 || run.depth === 6) say(''); PRO.deep = Math.max(PRO.deep, run.depth); save(); fall(); } }
    else if (t.k === 'mirror') { if (d < 2) { t.done = 1; ending(); } }
    if (!t.gone && (t.k === 'altar' || t.k === 'stele')) { const r = t.k === 'altar' ? .95 : .7; if (d < r + .36 && d > .01) { P.x = t.x + (P.x - t.x) / d * (r + .36); P.z = t.z + (P.z - t.z) / d * (r + .36); } } } }

/* ---------- step and draw ---------- */
function step(dt) {
  S.t += dt; run.t += dt; for (const v of U.uRip.value) v.z += dt; player(dt); if (S.mode !== 'play') return;
  for (const p of pend) if ((p.t -= dt) <= 0) { p.m.visible = false; spawn(p.k, p.x, p.z, p.gild); } pend = pend.filter(p => p.t > 0);
  for (const e of foes) if (!e.dead) ai(e, dt); bullets(dt); if (foes.some(e => e.dead)) { for (const e of foes) if (e.dead) killMesh(e); foes = foes.filter(e => !e.dead); }
  sparks.step(dt); marks.step(dt); rooms(dt); things_(dt); if (day) dayStep(dt); }

let last = 0, even = .016, acc = 0, ft = 0, fn = 0;
function frame(now) {
  const real = Math.min(.1, (now - last) / 1000 || .016); last = now; even += (Math.min(.05, real) - even) * (Math.abs(real - even) > .02 ? 1 : .2); const raw = even; ft += real; if (++fn === 80) { if (PRO.fps) $('fps').textContent = `${Math.round(fn / ft)} frames a second, detail ${U.uDetail.value ? 'high' : 'low'}, step ${tier + 1}`; if (ft / fn > .0215 && tier < 3 && S.mode === 'play') { tier++; resize(); } ft = fn = 0; }
  tick(raw); draw(raw); }
function tick(raw) {
  pollPad();
  if (S.mode === 'play') { let d = raw * (run.fx.time || 1); if (S.freeze > 0) { S.freeze -= raw; d = 0; } if (S.slow > 0) { S.slow -= raw; d *= .38; } const n = Math.ceil(d * 118); for (let i = 0; i < n && S.mode === 'play'; i++) step(d / n); } // whole frames, split into short steps: no judder at any refresh rate
  else if (S.mode === 'dead') { acc = 0; sparks.step(raw * .3); marks.step(raw * .3); }
  if (S.mode === 'fall') { S.fallT += raw; if (S.fallT > 1.05 && !S.built) { S.built = true; build(); hud(false); } if (S.fallT > 1.75) { play(); if (away) pause(); } }
  S.hurt = Math.max(0, S.hurt - raw * 3.2); S.pulse = Math.max(0, S.pulse - raw * 2.2); S.shake = Math.max(0, S.shake - raw * 2.1); }
function draw(raw) {
  U.uT.value += raw; cave?.userData.grow(raw); U.uCalm.value = PRO.calm ? .25 : 1; const o = post.o; o.uT.value = U.uT.value % 100; const calm = PRO.calm ? .3 : 1, low = P && S.mode === 'play' && P.hp <= 1 ? 1 : 0;
  if (!F || S.mode === 'title' || (S.mode === 'fall' && !(S.fallT > 1.3)) || (S.mode === 'card' && !hudOn)) {
    const falling = S.mode === 'fall', k = falling ? S.fallT : 0; shaft.u.uFall.value += raw * (falling && run?.asc ? -1 : 1) * (falling ? 2 + k * k * 9 : .28); const t = U.uT.value; U.uTrance.value = falling ? .6 : .2; U.uP.value.set(0, 1, 0); U.uLamp.value = 9;
    shaft.rope.visible = !(falling && run?.asc); // no rope on the way up, and only then
    shaft.piv.rotation.set(Math.sin(t * .7) * .035, 0, Math.sin(t * .9) * .05); shaft.hang.rotation.y = t * .35; o.uH.value = (falling ? 1 : .35) * calm; o.uPulse.value = 0; o.uHurt.value = 0; o.uGray.value = 0; o.uFade.value = falling ? clamp((1.3 - k) * 5, 0, 1) : 1; o.uC.value.set(.5, .5);
    post.render(shaft.scene, shaft.cam, raw); return; }
  const tr = P.tr / 100; U.uWarp.value += (tr * calm - U.uWarp.value) * Math.min(1, raw * .7); U.uTrance.value += (tr * calm - U.uTrance.value) * Math.min(1, raw * 4); U.uLamp.value += (lampTo * (run.fx.lamp || 1) * (land ? 1.22 : 1) * (1 + tr * .15) * (low ? .9 + Math.sin(S.t * 6) * .06 : 1) - U.uLamp.value) * Math.min(1, raw * 3); U.uP.value.set(P.x, 1, P.z);
  hero.position.set(P.x, P.dashT > 0 ? .12 : Math.abs(Math.sin(P.step * 1.5)) * .1, P.z); hero.rotation.y = P.face; const v = hyp(P.vx, P.vz); body.rotation.x = P.dashT > 0 ? .75 : v * .022; body.rotation.z = Math.sin(P.step * 1.5) * .09;
  body.scale.set(P.dashT > 0 ? .8 : 1, P.dashT > 0 ? .9 : 1, P.dashT > 0 ? 1.35 : 1); hero.visible = !(P.inv > .1 && P.dashT <= 0 && S.mode === 'play' && Math.sin(S.t * 45) > .3 && P.hp < P.max); const fl = S.hurt > .75 || (P.dashT > 0 && P.slipped) ? 1 : 0; for (const m of rig.all) m.material.uniforms.uFlash.value = fl;
  const sw = Math.sin(P.step * 1.5) * Math.min(1, v / 5); rig.legs.forEach((l, i) => { l.rotation.x = P.dashT > 0 ? 1 : sw * (i ? -.95 : .95); }); rig.tail.rotation.set(clamp(-.9 + v * .13, -.9, .15) + Math.sin(S.t * 9) * .1, .25 + Math.sin(S.t * 7) * .15, 0); rig.arms.visible = !P.atk; rig.swing.visible = !!P.atk; pick.visible = !(day && day.st > 2); shade.position.set(P.x, .04, P.z);
  if (P.atk) { const k = clamp(P.atk.t / P.atk.dur * 1.6, 0, 1), s = P.atk.n === 1 || P.atk.flip ? -1 : 1; pick.position.set(0, .72, .2); pick.rotation.set(0, s * (-1.5 + 3 * k * (2 - k)), 0); pick.scale.setScalar(1.3); rig.swing.position.copy(pick.position); rig.swing.rotation.copy(pick.rotation); body.rotation.y = pick.rotation.y * .5; } else { body.rotation.y = 0; pick.position.set(...GRIP.p); pick.rotation.set(...GRIP.r); pick.scale.setScalar(1); }
  // borrowed light: wells, altars, big bullets
  const L = U.uLt.value; let n = 0; for (const t of things) if (n < 6 && !t.done && hyp(t.x - P.x, t.z - P.z) < 18) { L[n].set(t.x, t.z, 0, (t.k === 'well' ? .9 : .6) * clamp((18 - hyp(t.x - P.x, t.z - P.z)) / 6, 0, 1)); U.uLc.value[n++].set(t.k === 'stele' ? '#8fd8ff' : t.k === 'well' ? ACTS[U.uAct.value].cols[1] : '#ffb452'); }
  if (boss && n < 6) { L[n].set(boss.x, boss.z, 0, .6); U.uLc.value[n++].copy(DANGER); } if (U.uDetail.value && n < 6) { const fl = .5 + Math.sin(S.t * 11) * .05 + Math.sin(S.t * 17) * .04, near2 = cave.userData.fires.map(q => [hyp(q[0] - P.x, q[1] - P.z), q]).filter(q => q[0] < 12).sort((a, b) => a[0] - b[0]); for (const [dq, q] of near2) { if (n >= 6) break; { const k = clamp((12 - dq) / 5, 0, 1); L[n].set(q[0], q[1], 0, fl * k * k * (3 - 2 * k)); } U.uLc.value[n++].set('#ff8f3a'); } } for (; n < 6; n++) L[n].w = 0;
  if (run?.asc) { dawn += (dawnTo - dawn) * Math.min(1, raw * .8); setDawn(dawn, WORLD[run.flight]); U.uWarp.value *= 1 - dawn * .6; if (run.light > 6) U.uCalm.value = .04; }
  if (day) dayDraw(raw); else dayZoom = 1;
  shots.draw(bul); pads.draw([...foes, ...friends.map(m => ({ x: m.position.x, z: m.position.z, r: .38, age: 1 }))]);
  const tall = H > W ? 2.3 : .5, look = S.mode === 'play' ? .12 : 0; const bx = boss ? clamp((boss.x - P.x) * .4, -3, 3) : 0, bz = boss ? clamp((boss.z - P.z) * .45, -4, 3) : 0; // keep the boss in frame
  camP.x += (P.x + bx + P.vx * look - camP.x) * Math.min(1, raw * 9); camP.z += (P.z + bz + P.vz * look + tall - camP.z) * Math.min(1, raw * 9);
  const q = S.shake * S.shake * .55 * calm, sx = (R() - .5) * q, sz = (R() - .5) * q; const pit = land ? .98 : 1.06, D = camD * dayZoom * (S.mode === 'dead' ? .8 : 1); cam.position.set(camP.x + sx, D * Math.sin(pit), camP.z + D * Math.cos(pit) + sz); cam.lookAt(camP.x + sx, 0, camP.z + sz);
  tmp.set(P.x, .8, P.z).project(cam); o.uC.value.set(tmp.x * .5 + .5, tmp.y * .5 + .5); o.uH.value = tr * calm; o.uHurt.value = S.hurt * .8; o.uPulse.value = S.pulse * calm; o.uGray.value += ((S.mode === 'dead' ? .85 : 0) - o.uGray.value) * Math.min(1, raw * 3); o.uFade.value = S.mode === 'fall' ? clamp((S.fallT - 1.3) * 2.6, 0, 1) : S.mode === 'dead' ? .75 : 1;
  post.render(scene, cam, raw); nums(raw); drawHud(); A.heat = S.mode !== 'play' ? 0 : cur && cur.state === 1 ? 1 + Math.min(3, tierOf()) : 0; }

/* ---------- interface ---------- */
let hudOn = false; const hud = v => { hudOn = v; $('hud').hidden = !v; };
const show = (h, solid) => { $('say').classList.remove('on'); $('pad').hidden = true; $('card').innerHTML = h; $('veil').hidden = false; $('veil').classList.toggle('solid', !!solid); $('veil').scrollTop = 0; }, hide = () => { $('veil').hidden = true; $('pad').hidden = false; };
function play() { hide(); hud(true); S.mode = 'play'; acc = 0; IN.strike = IN.sp = 0; if (A.lp) A.lp.frequency.value = 9000; }
let sayT, tipT; const say = (h, p = '') => { const s = $('say'); s.children[0].textContent = h; s.children[1].textContent = p; s.classList.toggle('on', !!(h || p)); clearTimeout(sayT); sayT = setTimeout(() => s.classList.remove('on'), 2900); };
const tip = (t, s) => { $('tip').textContent = t; $('tip').classList.add('on'); clearTimeout(tipT); tipT = setTimeout(() => $('tip').classList.remove('on'), s * 1000); };
const FL = '<svg viewBox="0 0 22 28" class="@"><path d="M11 1c1 6 8 9 8 17a8 8 0 0 1-16 0c0-4 2-6 4-8 0 2 1 3 2 3 2-3 1-8 2-12z"/></svg>'; let hk = {};
const once = (k, v, f) => { if (hk[k] !== v) { hk[k] = v; f(v); } };
function drawHud(all) { if (all) hk = {}; const n = tierOf();
  once('hp', P.hp + '/' + P.max, () => $('hp').style.setProperty('--f', `${Math.min(22, Math.max(170, W * .46) / P.max - 3)}px`) || ($('hp').innerHTML = Array.from({ length: P.max }, (_, i) => FL.replace('@', i < P.hp ? '' : 'off')).join('')));
  once('tr', P.tr | 0, v => $('trb').firstElementChild.style.transform = `scaleX(${v / 100})`); once('sc', run.score + '|' + n, () => { $('trn').innerHTML = `<b>Trance ×${n + 1}</b><span>${run.score.toLocaleString()}</span>`; $('prk').textContent = n ? TRANCE[n].name : ''; });
  once('ds', P.dash + '/' + P.dashMax, () => { $('pips').innerHTML = $('kp').innerHTML = Array.from({ length: P.dashMax }, (_, i) => `<i class="${i < P.dash ? '' : 'off'}"></i>`).join(''); });
  once('fl', P.flare | 0, v => { $('kf').firstElementChild.style.transform = `scaleX(${v / 100})`; $('bF').classList.toggle('full', v >= 100); $('bF').style.background = `conic-gradient(var(--c) ${v * 3.6}deg,#0a061299 0)`; $('bF').firstElementChild.style.stroke = v >= 100 ? '#0a0612' : ''; if (v >= 100 && !run.fl) { run.fl = 1; tip(coarseNow() ? 'Flare is ready. It burns everything near you, bullets too.' : 'Flare is ready: right click or E. It burns bullets too.', 5); } }); if (all) drawMap(); }
const drawBoss = () => { if (boss) $('boss').querySelector('i').style.transform = `scaleX(${clamp(boss.hp / boss.max, 0, 1)})`; };
// Map key: shape and colour are fixed in every world. Outline = not visited yet, filled = visited, white ring = you are here
const ROOM = { gate: ['di', '#ffc93a'], slab: ['st', '#7fd4ff'], start: ['sq', '#b9a9cf'], fight: ['sq', '#b9a9cf'], shrine: ['di', '#ffc93a'], elite: ['di', '#ff5238'], tablet: ['st', '#7fd4ff'], well: ['ci', '#4fe39a'], stairs: ['up', '#4fe39a'], bull: ['up', '#4fe39a'] };
const shapeOf = (k, r) => k === 'up' ? `M0 ${-r * 1.15}L${r * 1.15} ${r * .9}H${-r * 1.15}z` : k === 'ci' ? `M${-r} 0a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z` : k === 'di' ? `M0 ${-r * 1.25}L${r * 1.25} 0L0 ${r * 1.25}L${-r * 1.25} 0z` : k === 'st' ? `M${-r * .8} ${r}V${-r * .3}a${r * .8} ${r * .8} 0 0 1 ${r * 1.6} 0V${r}z` : `M${-r} ${-r * .85}H${r}V${r * .85}H${-r}z`;
const key = (t, full = 1) => `<svg viewBox="-12 -12 24 24" width="24" height="24" aria-hidden="true"><path d="${shapeOf(ROOM[t][0], 7)}" fill="${full ? ROOM[t][1] : 'none'}" stroke="${ROOM[t][1]}" stroke-width="2"/></svg>`;
function drawMap() { const c = $('map').getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 336, 276); if (!F || F.kind !== 'floor') return; const X = F.rooms.map(o => o.gx), Y = F.rooms.map(o => o.gy), x0 = Math.min(...X), y0 = Math.min(...Y), nx = Math.max(...X) - x0 + 1, ny = Math.max(...Y) - y0 + 1, s = Math.min(62, 320 / nx, 260 / ny), r = s * .27, cx = o => 328 - (nx - (o.gx - x0) - .5) * s, cy = o => 8 + (o.gy - y0 + .5) * s;
  for (const [w, col] of [[12, '#0a0612aa'], [5, '#d8cbe6aa']]) { c.lineWidth = w; c.strokeStyle = col; for (const o of F.rooms) if (o.state) for (const b of o.links) { c.beginPath(); c.moveTo(cx(o), cy(o)); c.lineTo(cx(F.rooms[b]), cy(F.rooms[b])); c.stroke(); } }
  for (const o of F.rooms) { if (!o.state && !o.links.some(b => F.rooms[b].state) && o !== cur) continue; const [k, col] = ROOM[run.asc && o.type === 'well' ? 'stairs' : o.type]; c.setTransform(1, 0, 0, 1, cx(o), cy(o)); const p = new Path2D(shapeOf(k, r));
    if (o === cur) { c.lineWidth = 17; c.strokeStyle = '#0a0612'; c.stroke(p); c.lineWidth = 12; c.strokeStyle = '#fff'; c.stroke(p); } c.lineWidth = o === cur ? 5 : 10; c.strokeStyle = '#0a0612'; c.stroke(p); c.fillStyle = o.state || o === cur ? col : '#0a0612'; c.fill(p); if (!o.state && o !== cur) { c.lineWidth = 5; c.strokeStyle = col; c.stroke(p); } } }
const N = Array.from({ length: 16 }, () => { const d = document.createElement('div'); d.className = 'num'; $('hud').append(d); return { d, t: 0 }; }); let ni = 0;
function num(v, x, z, big) { const n = N[ni++ % 16]; n.t = .6; n.x = x + (R() - .5) * .7; n.z = z; n.d.textContent = v; n.d.style.fontSize = big ? '32px' : '22px'; n.d.style.color = big ? '#ffe08a' : '#fff'; }
function nums(dt) { for (const n of N) if (n.t > 0) { n.t -= dt; tmp.set(n.x, 1.7 + (.6 - n.t) * 2.2, n.z).project(cam); n.d.style.transform = `translate(${(tmp.x * .5 + .5) * W}px,${(-tmp.y * .5 + .5) * H}px) translate(-50%,-50%)`; n.d.style.opacity = n.t > 0 ? Math.min(1, n.t * 4) : 0; } }

function tablet() { S.mode = 'card'; sfx.stone(); if (PRO.frag < TABLETS.length) { PRO.frag++; run.frags++; save(); const last = PRO.frag === TABLETS.length; show(`<p class="lead">Inscription ${PRO.frag} of ${TABLETS.length}, scratched into the stone.</p><p class="ins">${TABLETS[PRO.frag - 1]}</p>${last ? '<p class="lead">You know that handwriting. You know whose name to say.</p><p class="lead" style="color:var(--c)">The Daily Run is now open on the title screen.</p>' : ''}<div class="acts"><button class="main" id="nx">Keep going</button></div>`); }
  else return echo();
  $('nx').onclick = () => { play(); flare(40); }; }
function echo() { // the stones have nothing left to say, so they start giving back the ones who wrote on them
  const p = PRO.past.length ? PRO.past[R() * PRO.past.length | 0] : null, who = p ? `You, ended by ${p.by} at depth ${p.depth}` : 'You, from a descent you do not remember';
  show(`<p class="lead">The stone is blank. Then a line appears on it, in your handwriting.</p><p class="ins">${who}.</p><p class="lead">Beat your Echo and you take back a Memory, which is stronger than any gift.</p><div class="acts"><button class="main" id="wk">Wake it</button><button class="sub" id="nx">Let it rest, and relight one flame</button></div>`);
  $('nx').onclick = () => { play(); heal(1); flare(40); };
  $('wk').onclick = () => { sfx.slam(); play(); const t = things.find(t => t.k === 'stele' && t.room === cur); if (t) { t.gone = 1; scene.remove(t.mesh); sparks.burst(t.x, 1, t.z, 50, '#bfe9ff', 9, .35, 1, 7); } cur.echo = who; shake(.5); lock(cur); }; }
// one row for anything you carry: its colour, its name, its level. Tap it for what it does
const row = (cat, name, tag, d) => `<button class="it" aria-expanded="false"><i style="background:${CATS[cat][1]}"></i><span>${name}</span><b>${tag}</b><small>${d}</small></button>`;
function carrying(g) { const own = g.map(k => row(GIFTS[k].cat, GIFTS[k].name, GIFTS[k].max > 1 ? `Level ${rank(k)} of ${GIFTS[k].max}` : GIFTS[k].who, GIFTS[k].d(rank(k)))).join('') + Object.keys(run.mem).map(k => row('memory', MEMORIES[k].name, 'Memory', MEMORIES[k].d)).join(''), got = LIGHT.slice(0, run.light || 0).map((l, i) => row(l.cat, l.n, `Gate ${i + 1}`, l.d)).join('');
  return own || got ? `<p class="lead" style="margin-bottom:8px">${coarseNow() ? 'Tap' : 'Click'} a name to see what it does.</p>${got ? `<h3>Learned</h3><div class="its">${got}</div>` : ''}${own ? `${run.asc ? '<h3>Still Carrying</h3>' : ''}<div class="its">${own}</div>` : ''}` : ''; }
function pause() { if (S.mode !== 'play') return; S.mode = 'card'; if (A.lp) A.lp.frequency.value = 500; const g = Object.keys(run.gifts).filter(k => rank(k)); show(`<h2>Held</h2><p class="lead">${run.daily ? `Daily Run, depth ${run.depth + 1} of 9` : run.asc ? `The Ascent, floor ${Math.min(7, run.flight + 1)} of 7. Your climb is saved at the start of each floor.` : `Seed ${run.seed}, depth ${run.depth + 1}`}</p>${run.daily ? `<div class="twist"><h3>${run.daily.twist.name}</h3><p><b class="up">For you</b>${run.daily.twist.good}</p><p><b class="dn">Against you</b>${run.daily.twist.bad}</p></div>` : ''}${carrying(g)}${setHtml()}<div class="acts"><button class="main" id="nx">Resume</button><button class="sub" id="hw">How to Play</button><button class="sub" id="qt">${run.asc ? 'Rest Here' : 'Give Up This Run'}</button></div>`); bindSet(); for (const b of $('card').querySelectorAll('.it')) b.onclick = () => b.setAttribute('aria-expanded', b.getAttribute('aria-expanded') !== 'true'); $('hw').onclick = () => guide(() => { S.mode = 'play'; pause(); }); $('nx').onclick = play; $('qt').onclick = () => { if (run.asc) return title(); if (run.daily && !run.daily.practice && !$('qt').dataset.sure) { $('qt').dataset.sure = 1; $('qt').textContent = 'Tap again to end your scored attempt.'; return; } P.hp = 0; dead('the dark, by choice'); }; }
const DN = { auto: 'Auto', high: 'High', low: 'Low' };
const setHtml = () => `<button class="set" id="sM"><span>Sound</span><b>${PRO.mute ? 'Off' : 'On'}</b></button><button class="set" id="sD"><span>Detail<small>Auto lowers detail if your device slows down.</small></span><b>${DN[PRO.detail]}</b></button><button class="set" id="sF"><span>Frame Rate<small>Shows how smoothly the game is running.</small></span><b>${PRO.fps ? 'Shown' : 'Hidden'}</b></button><button class="set" id="sC"><span>Visual Intensity<small>Calm softens the warping, trails, and shake.</small></span><b>${PRO.calm ? 'Calm' : 'Full'}</b></button>${coarseNow() ? `<button class="set" id="sA"><span>Auto Strike<small>You swing by yourself when a foe is in reach.</small></span><b>${PRO.auto ? 'On' : 'Off'}</b></button>` : ''}`;
function bindSet() { $('sD').onclick = () => { PRO.detail = { auto: 'high', high: 'low', low: 'auto' }[PRO.detail] || 'auto'; save(); detail(); $('sD').lastElementChild.textContent = DN[PRO.detail]; }; $('sF').onclick = () => { PRO.fps = !PRO.fps; save(); $('fps').textContent = ''; $('sF').lastElementChild.textContent = PRO.fps ? 'Shown' : 'Hidden'; }; $('sM').onclick = () => { PRO.mute = !PRO.mute; mute(PRO.mute); save(); $('sM').lastElementChild.textContent = PRO.mute ? 'Off' : 'On'; }; $('sC').onclick = () => { PRO.calm = !PRO.calm; save(); $('sC').lastElementChild.textContent = PRO.calm ? 'Calm' : 'Full'; }; if ($('sA')) $('sA').onclick = () => { PRO.auto = !PRO.auto; save(); $('sA').lastElementChild.textContent = PRO.auto ? 'On' : 'Off'; }; }
function mark(end = {}) { // the counted attempt is saved after every chamber, so closing the app never loses it
  const d = run.daily; if (!d || d.practice) return; const fresh = !PRO.daily[d.key];
  if (fresh) { PRO.dStreak = PRO.dLast === d.prev ? PRO.dStreak + 1 : 1; PRO.dLast = d.key; PRO.dTop = Math.max(PRO.dTop, PRO.dStreak); }
  PRO.daily[d.key] = { key: d.key, twist: d.twist.name, score: run.score, depth: Math.min(9, run.depth + 1), t: Math.round(run.t), ...end };
  for (const k of Object.keys(PRO.daily).sort().slice(0, -60)) delete PRO.daily[k]; if (end.done && run.score > PRO.dBest) PRO.dBest = run.score; save(); }
const streakNow = d => PRO.dLast === d.key || PRO.dLast === d.prev ? PRO.dStreak : 0;
const days = n => `${n} ${n === 1 ? 'day' : 'days'}`;
const dailyOpen = () => PRO.frag >= TABLETS.length; // everyone who plays it has found every inscription, so everyone has the same tools
function briefing() { // everything about today's rules, before the rope moves
  if (!dailyOpen()) { const n = TABLETS.length - PRO.frag; show(`<h2>Daily Run</h2><p class="lead">Locked. Find all twelve inscriptions to open it.</p><p class="ins">${PRO.frag} of ${TABLETS.length} found</p><p class="lead">The Daily Run is one shared descent with a new twist each day and a single scored attempt. It opens once the cave has told you everything, so everyone starts even. ${n === 1 ? 'One stone is' : `${n} stones are`} still waiting. Look for the blue stone on your map.</p><div class="acts"><button class="main" id="nx">Back</button></div>`, 1); $('nx').onclick = hide; return; }
  const d = today(), e = PRO.daily[d.key], w = d.twist; if (e && !e.done && e.score > PRO.dBest) { PRO.dBest = e.score; save(); }
  show(`<h2>Daily Run</h2><p class="lead">${d.date}</p><div class="twist"><h3>${w.name}</h3><p><b class="up">For you</b>${w.good}</p><p><b class="dn">Against you</b>${w.bad}</p></div>
  <h3>Every Daily Run</h3><ul class="rules"><li>You carry the Carbide Lamp${w.fx.hp ? '' : ', with six flames'}. Your own lantern and Omen are set aside.</li><li>Everyone gets the same floors and the same twist today.</li><li><b>Only your first attempt is scored.</b> Giving up ends it. If the game closes, you keep the score from the last chamber you cleared.</li><li>You can practice as often as you like afterward.</li></ul>
  ${e ? `<h3>Your result today</h3><dl class="tab"><dt>Score</dt><dd>${e.score.toLocaleString()}</dd><dt>${e.won ? 'Finish' : 'Depth'}</dt><dd>${e.won ? 'Reached the bottom' : `${e.depth} of 9`}</dd><dt>${e.done ? (e.won ? 'Time' : 'Ended by') : 'Ended by'}</dt><dd>${e.done ? (e.won ? clock(e.t) : e.by) : 'Leaving early'}</dd></dl>` : ''}
  <dl class="tab"><dt>Best Daily score</dt><dd>${PRO.dBest ? PRO.dBest.toLocaleString() : 'None yet'}</dd><dt>Streak</dt><dd>${days(streakNow(d))}${PRO.dTop > streakNow(d) ? `, longest ${days(PRO.dTop)}` : ''}</dd><dt>New twist in</dt><dd>${d.left}</dd></dl>
  <div class="acts"><button class="main" id="gd">${e ? 'Practice' : 'Lower the Rope'}</button>${e ? '<button class="sub" id="cp">Copy Result</button>' : ''}<button class="sub" id="nx">Back</button></div>`, 1);
  $('nx').onclick = () => { hide(); title(); }; if (e) $('cp').onclick = () => copyResult(d.key);
  $('gd').onclick = () => { sfx.tap(); const n = today(); if (n.key !== d.key) return briefing(); newRun(d.seed, { ...d, practice: !!e }); }; }
function copyResult(key) { const t = shareText(PRO.daily[key]), b = $('cp'), fail = () => { if ($('ct')) return; const a = document.createElement('textarea'); a.id = 'ct'; a.readOnly = true; a.rows = 6; a.value = t; a.setAttribute('aria-label', 'Your result, ready to copy'); b.after(a); b.textContent = 'Press and hold to copy.'; a.focus(); a.select(); };
  try { navigator.clipboard.writeText(t).then(() => { b.textContent = 'Copied'; }, fail); } catch { fail(); } }
function record() { if (run.daily) { PRO.deep = Math.max(PRO.deep, run.depth); save(); return false; } const b = run.score > PRO.best; if (b) PRO.best = run.score; PRO.deep = Math.max(PRO.deep, run.depth); save(); return b; }
function dead(by) {
  S.mode = 'dead'; S.freeze = 0; sfx.die(); say(''); if (!by.includes('choice')) { PRO.past.push({ by, depth: run.depth + 1 }); PRO.past = PRO.past.slice(-20); } mark({ done: 1, by }); const b = record(); sparks.burst(P.x, 1, P.z, 60, '#ffd27a', 9, .3, 2); marks.clear(); hero.visible = true;
  setTimeout(() => { if (S.mode !== 'dead') return; hud(false); const m = run.t / 60 | 0, s = String(run.t % 60 | 0).padStart(2, '0'), got = LANTERNS.filter((_, i) => unlocked(i) && !run.had[i]);
    show(`<h2>${run.depth < 9 ? ACTS[run.depth / 3 | 0].name + ' keeps you.' : 'You let go.'}</h2><p class="lead">${DEATHS[(PRO.runs + run.kills) % DEATHS.length]}</p><dl class="tab"><dt>Ended by</dt><dd>${by}</dd><dt>Depth</dt><dd>${run.depth + 1} of 9</dd><dt>Score</dt><dd>${run.score.toLocaleString()}${b ? ', your best' : ''}</dd><dt>Kills</dt><dd>${run.kills}</dd><dt>Highest trance</dt><dd>×${Math.max(1, run.best)}</dd><dt>Time</dt><dd>${m}:${s}</dd><dt>Inscriptions</dt><dd>${PRO.frag} of ${TABLETS.length}</dd>${run.daily ? `<dt>Daily twist</dt><dd>${run.daily.twist.name}</dd><dt>Attempt</dt><dd>${run.daily.practice ? 'Practice' : 'Scored'}</dd><dt>Streak</dt><dd>${days(PRO.dStreak)}</dd>` : `<dt>Seed</dt><dd>${run.seed}</dd>`}</dl>${got.map(l => `<p class="lead" style="color:var(--c)">You found the ${l.name}. Choose it on the title screen.</p>`).join('')}<div class="acts"><button class="main" id="nx">${run.daily ? 'Practice' : 'Go down again'}</button>${run.daily && !run.daily.practice ? '<button class="sub" id="cp">Copy Result</button>' : ''}<button class="sub" id="qt">Title</button></div>`, 1);
    $('nx').onclick = () => { sfx.tap(); run.daily ? newRun(run.seed, { ...run.daily, practice: true }) : newRun(freshSeed()); }; $('qt').onclick = title; if ($('cp')) $('cp').onclick = () => copyResult(run.daily.key); }, 1100); }
function ending() { S.mode = 'card'; const full = PRO.frag >= TABLETS.length; show(`<h2>Someone is here.</h2><p class="lead">They stand with their back to you, holding a rope. Your rope.</p><div class="acts">${Object.entries(ENDINGS).filter(([k]) => k !== 'name' || full).map(([k, e]) => `<button class="main" data-e="${k}">${e.b}</button>`).join('')}</div>${full ? '' : '<p class="lead" style="margin-top:20px">There is something else you could do here, if you could remember it.</p>'}`);
  for (const b of $('card').querySelectorAll('[data-e]')) b.onclick = () => { const k = b.dataset.e, first = !PRO.wins; sfx.stone(); run.score += 5000 * (1 + run.omen); PRO.wins++; if (!PRO.ends.includes(k)) PRO.ends.push(k); PRO.omenMax = Math.min(8, Math.max(PRO.omenMax, run.omen + 1)); mark({ done: 1, won: 1 }); if (k === 'name') { PRO.next = Object.fromEntries(Object.entries(run.gifts).filter(([, n]) => n)); save(); } const best = record(); hud(false);
    show(`<p class="ins">${ENDINGS[k].t}</p><dl class="tab"><dt>Score</dt><dd>${run.score.toLocaleString()}${best ? ', your best' : ''}</dd><dt>Endings seen</dt><dd>${PRO.ends.length} of 3</dd>${run.daily ? `<dt>Daily twist</dt><dd>${run.daily.twist.name}</dd><dt>Attempt</dt><dd>${run.daily.practice ? 'Practice' : 'Scored'}</dd>` : ''}</dl><p class="lead">${first ? 'The Sun Disk is yours. ' : ''}${run.daily && !first ? '' : `Omen ${PRO.omenMax} is open in Settings. The cave will be less kind.`}</p>${k === 'name' && PRO.climb ? '<p class="lead">Taking the stairs now starts a new climb.</p>' : ''}<div class="acts">${k === 'name' ? '<button class="main" id="up">Take the Stairs</button>' : ''}<button class="${k === 'name' ? 'sub' : 'main'}" id="nx">Wake on a rope</button>${run.daily && !run.daily.practice ? '<button class="sub" id="cp">Copy Result</button>' : ''}</div>`, 1); $('nx').onclick = title; if ($('up')) $('up').onclick = () => { sfx.tap(); ascIntro(0, true); }; if ($('cp')) $('cp').onclick = () => copyResult(run.daily.key); }; }

function title() { if (run?.asc) run = null; document.body.classList.remove('day'); U.uDay.value = post.o.uSun.value = 0; A.day = false; $('veil').classList.remove('clear'); S.mode = 'title'; clearFloor(); F = null; hide(); hud(false); $('title').hidden = false; setAct(0); if (PRO.climbs) setDawn(.42, 0); css(); A.act = 0; A.heat = 0; $('climb').hidden = !climbOpen(); $('climb').textContent = PRO.climb ? `Keep Climbing, Floor ${Math.min(7, PRO.climb.flight + 1)}` : 'The Ascent'; A.boss = false; lan(0); $('daily').classList.toggle('new', dailyOpen() && !PRO.daily[today().key]); $('daily').classList.toggle('shut', !dailyOpen()); $('keys').textContent = coarseNow() ? (PRO.best ? `Best ${PRO.best.toLocaleString()}` : 'This game is best with sound on.') : 'WASD to move, click or J to strike, Space to dash, and E to flare.'; }
function lan(d) { PRO.lantern = (PRO.lantern + d + 4) % 4; const l = LANTERNS[PRO.lantern], ok = unlocked(PRO.lantern); $('lanN').textContent = l.name; $('lanD').textContent = ok ? l.d : 'Locked. ' + l.need + '.'; $('go').disabled = !ok; $('go').style.opacity = ok ? 1 : .4; save(); }
const freshSeed = () => 1e5 + (R() * 9e5 | 0);
$('lanP').onclick = () => { sfx.tap(); lan(-1); }; $('lanX').onclick = () => { sfx.tap(); lan(1); };
$('go').onclick = () => newRun(freshSeed()); $('daily').onclick = () => { sfx.tap(); briefing(); }; $('climb').onclick = () => { sfx.tap(); audioStart(); climbCard(); };
const stones = up => { const T = TABLETS.map((t, i) => i < PRO.frag ? `<li value="${i + 1}">${t}</li>` : `<li class="no" value="${i + 1}">Not yet found</li>`); show(`<h2>Inscriptions</h2><p class="lead">${up ? 'In the order you wrote them.' : 'What the cave has let you keep.'}${PRO.echoes ? ` Echoes laid to rest: ${PRO.echoes}.` : ''}</p><ol class="t">${(up ? T.reverse() : T).join('')}</ol><div class="acts"><button class="main" id="nx">Close</button>${PRO.climbs ? `<button class="sub" id="fl">${up ? 'Read Them Going Down' : 'Read Them Going Up'}</button>` : ''}</div>`, 1); $('nx').onclick = hide; if ($('fl')) $('fl').onclick = () => { sfx.stone(); stones(!up); $('veil').scrollTop = 0; }; };
$('found').onclick = () => stones(false);
function guide(back) { const t = coarseNow(), n = P && run && S.mode !== 'title' ? tierOf() : -1; show(`<h2>How to Play</h2><dl class="how">
  <dt>Move</dt><dd>${t ? 'Drag anywhere on the left.' : 'Use WASD or the arrow keys.'}</dd><dt>Strike</dt><dd>${t ? 'Hold the pick.' : 'Click, or press J.'} Every third strike is a heavy one.</dd><dt>Dash</dt><dd>${t ? 'Tap the arrows.' : 'Press Space.'} Nothing can hurt you mid-dash. Dashing through an attack is a Slip, which slows time and feeds your Trance.</dd><dt>Flare</dt><dd>${t ? 'Tap the sun when it is full.' : 'Right click, or press E, when it is full.'} It burns everything near you, even their shots.</dd></dl>
  <h3>Trance</h3><p class="how">Trance is the bar under your flames. Strikes, kills, and Slips fill it. It fades when you stop fighting, and losing a flame costs you half. Each level keeps the bonuses below it and multiplies your score.</p><dl class="how">${TRANCE.map((q, i) => i ? `<dt${i === n ? ' class="on"' : ''}>×${i + 1}</dt><dd><b>${q.name}.</b> ${q.d}</dd>` : '').join('')}</dl>
  <h3>Map</h3><dl class="how map">${S.mode !== 'title' && run?.asc ? `<dt>${key('fight')}</dt><dd><b>Chamber.</b> A regular fight, or where you landed.</dd><dt>${key('gate')}</dt><dd><b>Gate.</b> Leave a gift, and gain something new.</dd><dt>${key('elite')}</dt><dd><b>Trial.</b> A harder fight that relights two flames.</dd><dt>${key('tablet')}</dt><dd><b>Stone.</b> Blank, until you strike it.</dd><dt>${key('stairs')}</dt><dd><b>Stairs.</b> The way up, after one last fight.</dd>` : `<dt>${key('fight')}</dt><dd><b>Chamber.</b> A regular fight, or where you landed.</dd><dt>${key('shrine')}</dt><dd><b>Gift.</b> Free to take, with no fight.</dd><dt>${key('elite')}</dt><dd><b>Trial.</b> A harder fight that ends with a gift.</dd><dt>${key('tablet')}</dt><dd><b>Stone.</b> An inscription, or an Echo once you have all twelve.</dd><dt>${key('well')}</dt><dd><b>Well.</b> The way down, after one last fight.</dd>`}</dl><p class="how">An outline is a room you haven't visited, and a filled shape is one you have. A white ring shows where you are.</p>
  <h3>Colors</h3><dl class="how"><dt style="color:#ffc93a">Yellow</dt><dd>Your strikes and shots.</dd><dt style="color:#ff5a3c">Red</dt><dd>Their shots.</dd><dt>Trails</dt><dd>Amber is aiming, red is building, and white is locked. Dash on white.</dd><dt>Gifts</dt><dd>Each kind has its own color at every level: ${Object.entries(CATS).filter(([k]) => k !== 'memory').map(([, c]) => `<b style="color:${c[1] === '#8a5cf5' ? '#b79bff' : c[1] === '#d92f55' ? '#ff6b8a' : c[1]}">${c[0]}</b>`).join(', ')}.</dd></dl><div class="acts"><button class="main" id="nx">${back ? 'Back' : 'Close'}</button></div>`, 1); $('nx').onclick = back || hide; }
$('how').onclick = () => guide();
$('opts').onclick = () => { const om = () => PRO.omen ? `Omen ${PRO.omen}` : 'None'; show(`<h2>Settings</h2><p class="lead">This game has bright, moving patterns and flashes. Choose Calm if those bother you.</p>${setHtml()}${PRO.omenMax ? `<button class="set" id="sO"><span>Omen<small>Foes are tougher, quicker, and more numerous, and your score is higher.</small></span><b>${om()}</b></button>` : ''}<div class="acts"><button class="main" id="nx">Close</button></div>`, 1); bindSet(); if ($('sO')) $('sO').onclick = () => { PRO.omen = (PRO.omen + 1) % (PRO.omenMax + 1); save(); $('sO').lastElementChild.textContent = om(); }; $('nx').onclick = hide; };
$('pause').onclick = pause; 
// Away: minimised, another tab, locked phone, or another window in front. Pause, go silent, and stop drawing when hidden
let away = false;
function leave() { away = true; IN.keys.clear(); setDir(0, 0); IN.strike = 0; pause(); audioSleep(true); if (document.hidden) gl.setAnimationLoop(null); }
function back() { if (document.hidden) return; if (away) { away = false; gl.setAnimationLoop(frame); } audioSleep(false); }
document.addEventListener('visibilitychange', () => document.hidden ? leave() : back());
document.addEventListener('freeze', leave); addEventListener('pagehide', leave); addEventListener('pageshow', back); addEventListener('blur', leave); addEventListener('focus', back);
for (const t of ['pointerdown', 'keydown']) addEventListener(t, back, true); // a tap or key always wakes it, even where focus events are missed

/* ---------- input: everything lands in IN, presses are buffered 150 ms ---------- */
const IN = { x: 0, z: 0, len: 0, strike: 0, mouse: false, mx: 0, my: 0, keys: new Set(), sp: 0 }; let touchMode = coarse; const coarseNow = () => touchMode;
document.body.classList.toggle('touch', coarse);
const setTouch = v => { if (touchMode !== v) { touchMode = v; document.body.classList.toggle('touch', v); } };
const press = k => { if (S.mode === 'play') P[k] = .15; };
const KEY = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
function dir() { let x = 0, z = 0; for (const k of IN.keys) if (KEY[k]) { x += KEY[k][0]; z += KEY[k][1]; } const l = hyp(x, z); setDir(l ? x / l : 0, l ? z / l : 0); } const setDir = (x, z) => { IN.x = x; IN.z = z; IN.len = hyp(x, z); };
addEventListener('keydown', e => { if (e.repeat || e.metaKey || e.ctrlKey) return; const c = e.code; if (c === 'Escape' || c === 'KeyP') { if (S.mode === 'play') pause(); else if ($('nx') && !$('veil').hidden && S.mode === 'card') $('nx').click(); return; }
  if (S.mode === 'card' && /^Digit[1-3]$/.test(c)) { $('card').querySelectorAll('.gift')[c[5] - 1]?.click(); return; } if (S.mode !== 'play') return; setTouch(false); if (KEY[c]) { IN.keys.add(c); dir(); } else if (c === 'KeyJ' || c === 'KeyX') { IN.mouse = false; IN.strike = 1; press('bS'); } else if (c === 'Space' || c === 'ShiftLeft' || c === 'KeyK') press('bD'); else if (c === 'KeyE' || c === 'KeyL') press('bF'); else return; e.preventDefault(); });
addEventListener('keyup', e => { if (IN.keys.delete(e.code)) dir(); if (e.code === 'KeyJ' || e.code === 'KeyX') IN.strike = 0; });
const ray = new THREE.Raycaster(), pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), v2 = new THREE.Vector2(), hitP = new THREE.Vector3(); const groundAt = (x, y) => { ray.setFromCamera(v2.set(x / W * 2 - 1, 1 - y / H * 2), cam); ray.ray.intersectPlane(pl, hitP); return hitP; };
let sid = null, ox = 0, oy = 0; const stick = $('stick');
canvas.addEventListener('pointerdown', e => { audioStart(); if (S.mode !== 'play') return; if (e.pointerType === 'mouse') { setTouch(false); IN.mouse = true; IN.mx = e.clientX; IN.my = e.clientY; if (e.button === 2) press('bF'); else { IN.strike = 1; press('bS'); } return; }
  setTouch(true); if (sid !== null) return; sid = e.pointerId; try { canvas.setPointerCapture(sid); } catch {} ox = e.clientX; oy = e.clientY; stick.hidden = false; $('rest').hidden = true; stick.style.left = ox + 'px'; stick.style.top = oy + 'px'; stick.firstElementChild.style.transform = ''; });
canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { IN.mouse = true; IN.mx = e.clientX; IN.my = e.clientY; return; } if (e.pointerId !== sid) return; let dx = e.clientX - ox, dy = e.clientY - oy; const l = hyp(dx, dy), M = 48;
  if (l > M) { ox += dx * (1 - M / l); oy += dy * (1 - M / l); stick.style.left = ox + 'px'; stick.style.top = oy + 'px'; dx *= M / l; dy *= M / l; } stick.firstElementChild.style.transform = `translate(${dx}px,${dy}px)`; const k = Math.min(1, l / 30); if (l < 7) setDir(0, 0); else setDir(dx / Math.min(l, M) * k, dy / Math.min(l, M) * k); });
const up = e => { if (e.pointerType === 'mouse') IN.strike = 0; if (e.pointerId === sid) { sid = null; setDir(0, 0); stick.hidden = true; $('rest').hidden = false; } }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('lostpointercapture', up); canvas.addEventListener('contextmenu', e => e.preventDefault());
// The whole lower right is one touch zone. A press goes to the nearest button, and a thumb can slide from one to the next.
const zone = $('zone'), BT = ['bS', 'bD', 'bF'].map(k => ({ k, el: $(k) })), held = new Map();
const pickBtn = (x, y, slide) => { let best = null, bd = 1e9; for (const b of BT) { const r = b.el.getBoundingClientRect(), d = hyp(x - r.left - r.width / 2, y - r.top - r.height / 2) - r.width / 2; if ((b.k === 'bF' && d > 14) || (slide && d > 0)) continue; if (d < bd) { bd = d; best = b; } } return best; };
const setBtn = (id, b) => { const o = held.get(id); if (o === b) return; if (o) { o.el.classList.remove('dn'); if (o.k === 'bS') IN.strike = 0; } if (b) { held.set(id, b); b.el.classList.add('dn'); press(b.k); if (b.k === 'bS') IN.strike = 1; } else held.delete(id); };
zone.addEventListener('pointerdown', e => { e.preventDefault(); setTouch(true); IN.mouse = false; try { zone.setPointerCapture(e.pointerId); } catch {} setBtn(e.pointerId, pickBtn(e.clientX, e.clientY)); });
zone.addEventListener('pointermove', e => { if (!held.has(e.pointerId)) return; const b = pickBtn(e.clientX, e.clientY, true); if (b) setBtn(e.pointerId, b); });
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => setBtn(e.pointerId, null));
document.addEventListener('touchmove', e => { if (!e.target.closest('#veil')) e.preventDefault(); }, { passive: false }); document.addEventListener('gesturestart', e => e.preventDefault());
let pb = [], padOn = false; function pollPad() { let g = null; try { g = [...(navigator.getGamepads?.() || [])].find(Boolean); } catch {} if (!g) return; const x = g.axes[0], y = g.axes[1], l = hyp(x, y), b = g.buttons.map(q => q.pressed), dn = i => b[i] && !pb[i]; if (l > .2) { setDir(x / Math.max(1, l), y / Math.max(1, l)); padOn = true; IN.mouse = false; } else if (padOn) { setDir(0, 0); padOn = false; }
  if (dn(2)) { audioStart(); IN.mouse = false; press('bS'); } if (b[2]) IN.strike = 1; else if (pb[2]) IN.strike = 0; if (dn(0) || dn(5)) { if (S.mode === 'title') $('go').click(); else if (S.mode === 'card' || S.mode === 'dead') $('nx')?.click(); else press('bD'); } if (dn(3) || dn(7)) press('bF'); if (dn(9)) pause(); if (S.mode === 'card') [14, 12, 15].forEach((k, i) => dn(k) && $('card').querySelectorAll('.gift')[i]?.click()); pb = b; }


/* ================= The Ascent =================
   Six floors up through the worlds in reverse, then the top. Each gate takes a gift and teaches a new use of the same three buttons.
   Twelve stones, carved from the last inscription to the first. */
const STONES = [2, 2, 2, 2, 2, 1], TOP = 6, WORLD = [2, 2, 1, 1, 0, 0, 0, 0], DAWNS = [0, .08, .12, .22, .3, .45, .7, 1];
const CLIMBERS = [['jackal', 'shade', 'scarab', 'eye', 'gorgon'], ['jackal', 'scarab', 'gorgon', 'owl', 'skull', 'shade'], ['bat', 'owl', 'skull', 'knife', 'jackal'], ['bat', 'owl', 'skull', 'knife', 'mummy', 'gorgon'], ['shade', 'calf', 'gorgon', 'jackal', 'owl'], ['shade', 'calf', 'gorgon', 'skull', 'scarab', 'knife', 'jackal'], ['lost'], []];
const LIGHT = [
  { k: 'leap', cat: 'dash', n: 'Untied', d: 'Dash toward a foe, then strike. You leap the rest of the way to it, and nothing can touch you.', t: 'Stand back. Dash toward one of them, then strike.' },
  { k: 'eyes', cat: 'strike', n: 'Clear Eyes', d: 'A Slip gives back the dash, and your next strike hits three times as hard.', t: 'Dash as they reach you, then strike.' },
  { k: 'cut', cat: 'dash', n: 'Passing Through', d: 'Dashing through a foe cuts it.', t: 'Dash through them, not away from them.' },
  { k: 'both', cat: 'strike', n: 'Both Hands', d: 'Every strike is a heavy strike, and none of them are slow.', t: 'No more light taps. Swing.' },
  { k: 'day', cat: 'flare', n: 'Daylight', d: 'You put down the lamp. You can see the whole room without it.', t: 'It is still warm. Somebody will find it.' },
  { k: 'awake', cat: 'trance', n: 'Wide Awake', d: 'Your Trance no longer fades. Only a wound can cost you any.', t: 'You are wide awake now. Stay that way.' },
  { k: 'answer', cat: 'strike', n: 'The Answer', d: 'Your strikes knock enemy shots back at them.', t: 'Strike the shots. They go back.' },
];
const can = k => run.light > LIGHT.findIndex(l => l.k === k); // which gates have been passed
const SAID = [
  'You do not have to carry all of it. Leave some here, where they can find it.',
  'You used to fall asleep on the rope. I let it out as slowly as I could.',
  'I counted, you know. Every time you went down. Somebody had to.',
  'I called back once. You had already stopped listening. I was so afraid you would let go.',
  'Look at you. I had forgotten you walk like that.',
  'I can smell grass. Tell me that is grass.',
  'That is the last of it. Your hands are empty. How does it feel?',
];
const PRACTICE = [['gorgon', 'shade', 'shade', 'jackal'], ['jackal', 'jackal', 'shade', 'bat'], ['bat', 'bat', 'shade', 'shade', 'shade'], ['calf', 'calf', 'mummy'], ['shade', 'shade', 'jackal', 'jackal', 'calf'], ['calf', 'mummy', 'jackal', 'jackal', 'gorgon']]; // the first wave after each gate suits what it gave you
const FLOORS = [['The Ascent', 'Seven gifts, and a long way up.'], ['The Second Flight', 'It is warmer here.'], ['Xibalba', 'The lords have gone quiet.'], ['The Fourth Flight', 'You can hear water, or wind.'], ['The Labyrinth', 'You know the way now.'], ['The Sixth Flight', 'The walls are slowing down.'], ['The Top', 'Water. It was water.'], ['Daylight', 'And grass. And a well.']];
let beam = null, flight = null, friends = [], dawn = 0, dawnTo = 0;
function ascIntro(i = 0, short, again) { S.mode = 'card'; hud(false); $('title').hidden = true; const T = ['The rope is on the ground. Neither of you picks it up.', 'There are stairs. There were always stairs.', 'You have everything the descent gave you. It is heavier than you remember.'];
  show(`<p class="ins">${T[i]}</p><div class="acts"><button class="main" id="nx">${i < 2 ? 'Go on' : 'Climb'}</button></div>`); $('nx').onclick = () => { sfx.tap(); i < 2 ? ascIntro(short ? 2 : i + 1, 0, again) : ascStart(again); }; }
function ascStart(again, seed = freshSeed()) { if (!again && PRO.next) { PRO.pack = PRO.next; PRO.next = null; } dawn = dawnTo = 0; newRun(seed, null, true); Object.assign(run, { asc: true, depth: 6, flight: 0, light: 0, falls: 0, carved: 0, back: 0, cuts: 0, ftime: [] });
  const q = rng(hash(seed, 'carried')), had = PRO.pack || {}, own = q.shuffle(Object.keys(GIFTS).filter(k => had[k])).sort((a, b) => had[b] - had[a]).slice(0, 7);
  for (const k of own) for (let i = had[k]; i > 0; i--) give(k); keepClimb(); fall(); } // only what the run that got you here gave you, one for each gate at most
// progress is kept at the start of every floor, so the climb can be spread over several sittings
const KEEP = ['seed', 'flight', 'light', 'falls', 'carved', 'back', 'cuts', 'leaps', 'ftime', 'gifts', 'left', 't', 'score'];
function keepClimb() { PRO.climb = { ...Object.fromEntries(KEEP.map(k => [k, run[k]])), hp: P.hp, dawn: P.dawn }; save(); }
function ascResume() { const c = JSON.parse(JSON.stringify(PRO.climb)); newRun(c.seed, null, true); Object.assign(run, { asc: true, depth: 6 }, c); run.gifts = {}; for (const k in c.gifts) for (let i = 0; i < c.gifts[k]; i++) give(k); P.dawn = c.dawn; P.hp = Math.max(3, c.hp); dawn = dawnTo = DAWNS[run.flight]; fall(); }
const climbOpen = () => !!(PRO.climb || PRO.next); // a climb starts from an ending, never from nothing
function climbCard() { const c = PRO.climb; if (!c) return ascIntro(); show(`<h2>The Ascent</h2><p class="lead">You are resting on floor ${Math.min(7, c.flight + 1)} of 7, with ${c.carved} of 12 stones written.</p><div class="acts"><button class="main" id="gd">Keep Climbing</button><button class="sub" id="so">Start From the Bottom</button><button class="sub" id="nx">Back</button></div>`);
  $('nx').onclick = hide; $('gd').onclick = () => { sfx.tap(); ascResume(); }; $('so').onclick = () => { if (!$('so').dataset.sure) { $('so').dataset.sure = 1; $('so').textContent = 'Tap again to lose this climb.'; return; } sfx.tap(); ascIntro(0, false, true); }; }
function ascBuild() { if (F.kind === 'meadow') return dayBuild(); run.f0 = run.t; dawnTo = DAWNS[run.flight]; lampTo = can('day') ? 24 : 7;
  for (const o of F.rooms) { if (o.type === 'gate') { const t = thing('altar', o.x, o.y, o); t.gate = run.flight + 1; const m = inked('twin'); m.scale.setScalar(1.15); m.position.set(o.x + 1.9, 0, o.y - .7); scene.add(m); friends.push(m); t.friend = m; }
    if (o.type === 'slab') { const m = creature('stele'); m.position.set(o.x, 0, o.y - 1); m.scale.setScalar(1.35); m.material.uniforms.uStone.value = 1; m.material.uniforms.uBlank.value = 2; scene.add(m); things.push({ k: 'slab', x: o.x, z: o.y - 1, room: o, mesh: m, t: 0, cut: 0 }); }
    if (o.type === 'well' && run.flight === 3) { const m = creature('asterion'); m.scale.setScalar(1.15); m.position.set(o.x, 0, o.y - .6); m.rotation.y = PI; m.material.uniforms.uMark.value = 0; scene.add(m); friends.push(m); o.bull = m; o.type = 'bull'; } }
  $('cut').textContent = ''; $('cut').classList.remove('on'); thread.m.visible = false; say(...(run.flight ? FLOORS[run.flight] : [FLOORS[0][0], `${['Empty hands', 'One gift', 'Two gifts', 'Three gifts', 'Four gifts', 'Five gifts', 'Six gifts', 'Seven gifts'][Object.keys(run.gifts).filter(rank).length]}, and a long way up.`])); if (!run.flight) tip('Your other self is waiting at the gate. Look for the gold diamond.', 5); }
// the one who used to charge. He looks for the rope
function ascBull(o, dt) { const m = o.bull, t = o.bt = (o.bt || 0) + dt, a = Math.atan2(P.x - m.position.x, P.z - m.position.z); if (t < 5) m.rotation.y += adiff(a, m.rotation.y) * Math.min(1, dt * 2.2);
  if (!o.b1 && t > .5) { o.b1 = 1; say('Asterion', 'He looks for the rope.'); sfx.stone(); } if (!o.b2 && t > 3.9) { o.b2 = 1; say('', 'There is no rope.'); }
  if (t > 5.4) { const x = o.x + 4.3, k = x - m.position.x; if (k > .06) { m.rotation.y += adiff(PI / 2, m.rotation.y) * Math.min(1, dt * 5); m.position.x += Math.min(k, dt * 2.1); m.position.y = Math.abs(Math.sin(t * 5)) * .1; if (Math.sin(t * 5) * Math.sin((t - dt) * 5) < 0) { shake(.12); sfx.slam(); } } else { m.position.y = 0; m.rotation.y += adiff(a, m.rotation.y) * Math.min(1, dt * 2); if (!o.b3) { o.b3 = 1; say('', 'He lets you pass.'); openStairs(o); } } }
  const d = hyp(P.x - m.position.x, P.z - m.position.z); if (d < 1.7 && d > .01) { P.x = m.position.x + (P.x - m.position.x) / d * 1.7; P.z = m.position.z + (P.z - m.position.z) / d * 1.7; } }
const blankNear = m => things.filter(t => t.k === 'slab' && !t.done && !(t.last && t.t < 2) && hyp(t.x - P.x, t.z - P.z) < m)[0];
function lastStone(o) { const m = creature('stele'), x = o.x + 3.6, z = o.y - 1.4; m.position.set(x, -3, z); m.scale.setScalar(1.35); m.rotation.y = -.18; m.material.uniforms.uStone.value = 1; m.material.uniforms.uBlank.value = 2; scene.add(m); things.push({ k: 'slab', x, z, room: o, mesh: m, t: 0, cut: 0, last: 1 }); run.told = 1; }
function openStairs(o) { flight = buildStairs(); flight.position.set(o.x, 0, o.y); flight.scale.y = .01; scene.add(flight); beam = buildBeam(); beam.position.set(o.x, 0, o.y - 2.6); scene.add(beam); things.push({ k: 'exit', x: o.x, z: o.y - .9, mesh: new THREE.Object3D(), t: 0, room: o }); sfx.stone(); shake(.35); ripple(o.x, o.y, 1.2);
  const left = things.filter(t => t.k === 'slab' && !t.done).length; tip(left ? `The stairs are open. ${left === 1 ? 'One stone on this floor is' : 'Two stones on this floor are'} still blank.` : 'The stairs are open.', 5); }
function ascThing(t, dt, d) {
  if (t.last) { if (t.t < 2) { if (t.t > .5) { if (!t.up) { t.up = 1; sfx.stone(); ripple(t.x, t.z, 1.3); tip('She was keeping one stone. It is blank.', 6); } const k = Math.min(1, (t.t - .5) / 1.4); t.mesh.position.y = -3 * (1 - k) * (1 - k); shake(.06); if (R() < dt * 40) sparks.burst(t.x + (R() - .5) * 1.6, .2, t.z + (R() - .5), 1, '#9fe8f5', 3, .24, .6, 5); } } else { t.mesh.position.y = 0; if (t.done && !t.open && (t.gone = (t.gone || 0) + dt) > 3.4) { t.open = 1; openStairs(t.room); } } }
  if (t.friend) { const a = Math.atan2(P.x - t.friend.position.x, P.z - t.friend.position.z); t.friend.rotation.y += adiff(a, t.friend.rotation.y) * Math.min(1, dt * 4); t.friend.position.y = Math.abs(Math.sin(S.t * 1.7 + t.x)) * .04; }
  if (t.gate) { if (t.gift) { t.gift.rotation.y += dt * 1.5; t.gift.position.y = 1.25 + Math.sin(S.t * 2) * .1; } if (!t.done) { if (R() < dt * 9) sparks.burst(t.x, .8, t.z, 1, GOLD, 1, .22, 1, 5); if (d < 1.9 || (cur === t.room && inRoom(t.room, -1.4))) { t.done = 1; gate(t); return; } } }
  if (t.k === 'exit') { flight.scale.y = Math.min(1, t.t * 1.3); if (!t.done && d < 1.1 && t.t > .9) { if (things.some(q => q.k === 'slab' && !q.done)) { if (!(t.nag > S.t)) { t.nag = S.t + 4; tip('There is still a blank stone on this floor. Look for the blue shape on your map.', 4); } return; } t.done = 1; run.ftime.push(run.t - run.f0); run.flight++; keepClimb(); fall(); } return; }
  if (d < 1.31 && d > .01) { P.x = t.x + (P.x - t.x) / d * 1.31; P.z = t.z + (P.z - t.z) / d * 1.31; }
  if (t.k === 'slab' && !t.done && !run.told && d < 4.5) { run.told = 1; tip('The stone is blank. Strike it.', 5); } }
function gate(t) { S.mode = 'card'; const i = t.gate - 1, own = run.r.shuffle(Object.keys(run.gifts).filter(k => rank(k))).slice(0, 3), L = LIGHT[i];
  show(`<p class="ins" style="margin-bottom:12px">"${SAID[i]}"</p><div class="twist"><p><b class="up">You gain ${L.n}</b>${L.d}</p></div><h2 style="font-size:34px;margin-bottom:10px">${own.length > 1 ? 'Leave one behind.' : own.length ? 'Leave the last one.' : 'You have nothing left to leave.'}</h2>` + own.map(k => { const g = GIFTS[k], n = rank(k); return card(k, g.name + (n > 1 ? ' ' + 'I'.repeat(n) : ''), g.cat, g.max > 1 ? `level ${n} of ${g.max}` : '', g.d(n), g.p); }).join(''));
  const at = performance.now(), leave = k => { if (k) { if (k === 'sandals') { P.dashMax -= rank(k); P.dash = Math.min(P.dash, P.dashMax); } (run.left ||= []).push([k, rank(k)]); run.gifts[k] = 0; orbs.forEach((o, j) => o.visible = !!rank('torches') && j <= rank('torches')); const m = creature('orb'); m.material.uniforms.uTint.value.set(CATS[GIFTS[k].cat][1]); m.position.set(t.x, 1.25, t.z); scene.add(m); t.gift = m; things.push({ k: 'none', x: -99, z: -99, mesh: m, t: 0, done: 1 }); }
    run.light++; run.fresh = PRACTICE[i]; dawnTo = Math.min(1, DAWNS[run.flight] + .06); if (run.light > 6) dawnTo = 1; if (L.k === 'day') { lampTo = 24; const l = creature('flame'); l.position.set(t.x - 1.6, .35, t.z + .7); l.scale.setScalar(.8); scene.add(l); friends.push(l); } heal(1); setTimeout(() => { if (S.mode !== 'play') return; say(L.n, L.d); tip(L.t, 7); S.pulse = .8; sfx.slip(); }, 60); }; if (own.length) choose(leave); else { $('card').insertAdjacentHTML('beforeend', '<div class="acts"><button class="main" id="nx">Go on</button></div>'); $('nx').onclick = () => { if (performance.now() - at < 350) return; leave(); sfx.gift(); ripple(P.x, P.z, 1.4); play(); drawHud(true); }; } }
// a strike turns shots round
function returnShots(k) { for (const b of bul) { if (b.mine || b.t <= 0) continue; const d = hyp(b.x - P.x, b.z - P.z); if (d > k.rng + .55 || (d > .9 && Math.abs(adiff(Math.atan2(b.x - P.x, b.z - P.z), k.a)) > k.arc + .15)) continue;
    const h = Math.atan2(-b.vx, -b.vz); let a = h, best = 1.1; for (const e of foes) if (!e.dead) { const q = Math.atan2(e.x - b.x, e.z - b.z), w = Math.abs(adiff(q, h)); if (w < best) { best = w; a = q; } }
    const v = hyp(b.vx, b.vz) * 1.9 + 4; Object.assign(b, { vx: Math.sin(a) * v, vz: Math.cos(a) * v, mine: 24, col: ballC, hits: new Set(), t: 2.2, old: .1, r: .27 }); run.back++; trance(4); flare(4); S.freeze = Math.max(S.freeze, .03); sfx.pick(); sfx.hit(run.back, 0); sparks.burst(b.x, .8, b.z, 8, LAMP, 7, .22, .3); marks.get(3, b.x, b.z, 1, 1, 0, LAMP, .2); } }
// a dash is a blade
function cutThrough() { for (const e of [...foes]) if (!e.dead && !P.cutSet.has(e) && near(e, P.x, P.z).d < e.r + .55) { P.cutSet.add(e); run.cuts++; hit(e, 20, P.da, { big: 1, kb: 3 }); marks.get(2, e.x, e.z, .26, 2.1, P.da, LAMP, .22, { y: .9 }); trance(4); flare(3); S.freeze = Math.max(S.freeze, .03); sfx.hit(run.cuts, 1); shake(.12); } }
function ascCarve(k) { const t = blankNear(k.rng + 1); if (!t || k.cutD) return; const d = hyp(t.x - P.x, t.z - P.z), a = Math.atan2(t.x - P.x, t.z - P.z); if (Math.abs(adiff(a, k.a)) > k.arc) return;
  k.cutD = 1; const W2 = TABLETS[11 - run.carved].split(' '), N2 = 9; t.cut = Math.min(N2, t.cut + (k.big ? 2 : 1)); const n = Math.ceil(W2.length * t.cut / N2); $('cut').textContent = W2.slice(0, n).join(' '); $('cut').classList.add('on'); $('say').classList.remove('on');
  t.mesh.material.uniforms.uStone.value = 1 - t.cut / N2; t.mesh.material.uniforms.uBlank.value = t.cut >= N2 ? 0 : 1.6 - t.cut / N2 * 1.15; /* the lines fill in from the top */ const hx = P.x + Math.sin(k.a) * (d - .8), hz = P.z + Math.cos(k.a) * (d - .8); sparks.burst(hx, 1.2, hz, k.big ? 26 : 14, '#bfe9ff', 8, .24, .5, 6); sfx.hit(t.cut, k.big); S.freeze = k.big ? .075 : .045; shake(k.big ? .28 : .14); ripple(t.x, t.z, .35 + t.cut * .06);
  if (t.cut >= N2) { t.done = 1; run.carved++; sfx.stone(); sfx.gift(); S.slow = .7; S.pulse = .5; ripple(t.x, t.z, 1.1); shake(.5); sparks.burst(t.x, 1.4, t.z, 60, '#e6f6ff', 9, .3, 1.2, 7); tip(run.carved === 1 ? 'Somebody will find this.' : run.carved === 11 ? 'One stone left to write.' : run.carved < 12 ? `${12 - run.carved} stones left to write.` : '', 4); heal(1); const f = F; setTimeout(() => { if (F === f && !blankNear(6)) $('cut').classList.remove('on'); }, 5200); } }
function ascFall(by) { S.mode = 'card'; run.falls++; sfx.die(); $('cut').classList.remove('on'); show(`<p class="ins">You fall a few steps. Someone sits with you until you wake.</p><p class="lead">Ended by ${by}.</p><div class="acts"><button class="main" id="nx">Stand up</button></div>`); const at = performance.now();
  $('nx').onclick = () => { if (performance.now() - at < 350) return; const o = cur; for (const e of foes) killMesh(e); foes = []; bul = []; for (const p of pend) p.m.visible = false; pend = []; seals.forEach(q => q.m.visible = false); seals = []; boss = null; $('boss').hidden = true; A.boss = false; lampTo = can('day') ? 24 : 7; o.state = 0; P.hp = P.max; P.inv = 1.5; P.atk = P.leap = null; P.lw = 0; P.dashT = 0; P.vx = P.vz = 0; const q = o.doors[0]; P.x = q.x + q.dx * 2; P.z = q.y + q.dy * 2; thread.reset(P.x, P.z); drawHud(true); play(); }; }
/* The meadow. The last stone, the one asleep in the shade, and the well */
let day = null, dayZoom = 1;
function dayBuild() { const x = F.cx, z = F.cy; run.light = Math.max(7, run.light); dawnTo = dawn = 1; lampTo = 24; U.uLamp.value = 24; P.x = x; P.z = z + 6.5; P.tr = 0; P.face = PI; P.hp = P.max; camP.set(P.x, 0, P.z); thread.m.visible = false; $('cut').textContent = ''; $('cut').classList.remove('on');
  const tw = inked('twin'); tw.scale.setScalar(1.15); tw.position.set(x - 2.1, 0, z - 1.5); scene.add(tw); friends.push(tw); const sl = buildHero(); sl.pick.visible = false; sl.g.scale.setScalar(1.18); sl.g.position.set(x - 4.3, .32, z - 1.1); sl.g.rotation.set(-1.42, .7, 0, 'YXZ'); scene.add(sl.g); friends.push(sl.g);
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, 1, 6).translate(0, -.5, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(.95, .42, .16) })), knot = new THREE.Mesh(new THREE.TorusGeometry(.4, .06, 6, 18).rotateX(PI / 2), rope.material); rope.visible = knot.visible = false; scene.add(rope); friends.push(rope); sl.g.add(knot); knot.position.y = .66;
  for (const m of rig.all) m.material.uniforms.uGhost.value = 1; // you come up as the one who holds the rope; the one in the shade still has your colours
  day = { gone: 0, st: 1, t: 0, tw, sl, rope, knot, x, z, down: 0, wait: S.t + 4.2 }; run.carved = 12; const f = $('flash') || Object.assign(document.createElement('div'), { id: 'flash' }); document.body.append(f); f.style.cssText = 'background:#fff4d6;opacity:1;transition:none;z-index:2'; f.offsetWidth; f.style.cssText = 'background:#fff4d6;opacity:0;transition:opacity 3.2s ease-out;z-index:2'; say(...FLOORS[7]); }
function dayStep(dt) { const q = day; if (R() < dt * .35) sfx.bird(); P.tr = 0; const a = Math.atan2(P.x - q.tw.position.x, P.z - q.tw.position.z); q.tw.rotation.y += adiff(a, q.tw.rotation.y) * Math.min(1, dt * 3); const s = q.sl.g.position, d = hyp(P.x - s.x, P.z - s.z);
  if (q.wait && S.t > q.wait && q.st === 1) { q.wait = 0; tip('Someone is asleep in the shade.', 8); }
  if (d < .95 && d > .01 && q.st < 3) { P.x = s.x + (P.x - s.x) / d * .95; P.z = s.z + (P.z - s.z) / d * .95; } if (q.st === 1 && d < 2.5) { q.st = 2; dayCard(0); } }
const LAST = [['Someone is asleep in the shade. They have your face.', 'Go on'], ['They will not wake up here. You never did. The only way home is through.', 'Pick up the rope'], ['You tie it around them. Good knots. Your knots.', 'Carry them to the well'], ['You let them down slowly, hand over hand, as slowly as you can.', 'Let out the line'], ['After a while, they call up to you.', 'Answer']];
function dayCard(i) { S.mode = 'card'; IN.strike = 0; show(`<p class="ins">${LAST[i][0]}</p><div class="acts"><button class="main" id="nx">${LAST[i][1]}</button></div>`); $('veil').classList.add('clear'); $('tip').classList.remove('on'); $('say').classList.remove('on'); const at = performance.now(); if (i === 2) { day.leaving = 1; day.knot.visible = true; sfx.seal(); }
  if (i === 3) { day.st = 3; P.x = day.x + .2; P.z = day.z - .75; P.face = PI; P.vx = P.vz = 0; day.rope.visible = true; }
  if (i === 4) { day.st = 4; sfx.stone(); }
  $('nx').onclick = () => { if (performance.now() - at < 600) return; sfx.tap(); if (i < 2) dayCard(i + 1); else if (i === 2) { const f = $('flash'); f.style.cssText = 'background:#fff4d6;opacity:1;transition:opacity .5s;z-index:2'; setTimeout(() => { dayCard(3); f.style.cssText = 'background:#fff4d6;opacity:0;transition:opacity 1.2s;z-index:2'; }, 600); } else if (i === 3) { if (day.go) return; day.go = 1; $('card').innerHTML = ''; setTimeout(() => dayCard(4), 6500); } else dayEnd(); }; }
function dayDraw(raw) { dayZoom += ((S.mode === 'card' ? .72 : 1) - dayZoom) * Math.min(1, raw * 1.6); const q = day, s = q.sl.g; q.t += raw; if (S.mode === 'card') { sparks.step(raw); marks.step(raw); }
  if (q.leaving && q.gone < 1) { q.gone = Math.min(1, q.gone + raw * .3); const p = q.tw.position; p.y = q.gone * .5; for (const c of [q.tw, ...q.tw.children]) if (c.material.uniforms?.uGone) c.material.uniforms.uGone.value = q.gone; else c.visible = q.gone < .05; if (R() < raw * 22) sparks.burst(p.x + (R() - .5) * .7, .4 + R(), p.z + (R() - .5) * .5, 1, '#cfe0ff', .5, .2, 1.3, 5); if (q.gone >= 1) q.tw.visible = false; } /* the one before you is free to go */ if (q.st < 3) { s.position.y = .32 + Math.sin(q.t * 1.3) * .012; }
  else { if (q.go) q.down = Math.min(6, q.down + raw * (.55 + .35 * Math.sin(q.t * 2.6))); const y = .75 - q.down * .62, sw = Math.sin(q.t * 1.2) * .06 * (1 + q.down * .1); s.position.set(q.x + sw, y, q.z - 3); s.rotation.set(.1, Math.sin(q.t * .5) * .35 + .4, sw * .6); s.visible = q.down < 4.2; q.rope.position.set(q.x + sw * .4, 1.95, q.z - 3); q.rope.scale.y = Math.max(.1, Math.min(1.95 - .2, 1.95 - y - .82)); q.rope.rotation.z = -sw * .3; if (S.mode === 'card' && R() < raw * .3) sfx.bird(); } }
function dayEnd() { PRO.climbs = (PRO.climbs || 0) + 1; PRO.climb = null; PRO.left = run.left?.length ? run.left : null; save(); show('<p class="ins">This time, you answer.</p>'); $('veil').classList.add('clear'); sfx.gift(); const f = $('flash'); setTimeout(() => { f.style.cssText = 'background:#fff4d6;opacity:1;transition:opacity 2.6s;z-index:2'; }, 1500); setTimeout(() => { $('veil').classList.remove('clear'); ascDone(); f.style.cssText = 'background:#fff4d6;opacity:0;transition:opacity 1.6s;z-index:2'; }, 4600); }
function ascDone() { S.mode = 'card'; hud(false); show(`<h2>The Ascent</h2><p class="lead">The gifts are on their altars. The stones are written. The lamp is on the steps, still warm.</p><dl class="tab"><dt>Time</dt><dd>${clock(run.t)}</dd><dt>Stones carved</dt><dd>${run.carved} of 12</dd><dt>Shots returned</dt><dd>${run.back}</dd><dt>Leaps</dt><dd>${run.leaps || 0}</dd><dt>Foes cut</dt><dd>${run.cuts}</dd><dt>Falls</dt><dd>${run.falls}</dd></dl><div class="acts"><button class="main" id="nx">Close your eyes</button></div>`, 1); $('nx').onclick = title; }


mute(PRO.mute); resize(); title(); gl.setAnimationLoop(frame);
// a small handle for tuning in the console
window.spelunker = { S, IN, PRO, get P() { return P; }, get run() { return run; }, get F() { return F; }, get foes() { return foes; }, get bul() { return bul; }, get things() { return things; }, get cur() { return cur; }, danger: DANGER, gl, spawn, thread, tick, draw, newRun, ascStart, ascResume, ascIntro, get beam() { return beam; }, get day() { return day; }, dayCard, give, recall, offer, briefing, today, build, play, solid, stop: () => gl.setAnimationLoop(null), jump: d => { run.depth = d; fall(); } };

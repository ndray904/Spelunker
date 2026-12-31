// Floor generation. Pure data, no rendering, same seed gives the same floor.

export function hash(...parts) {
  let h = 2166136261;
  for (const c of parts.join('|')) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function rng(seed) {
  let a = seed >>> 0;
  const f = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.int = (lo, hi) => lo + Math.floor(f() * (hi - lo + 1));
  f.pick = a => a[Math.floor(f() * a.length)];
  f.shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  return f;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const CW = 20, CH = 18, PAD = 5;

const SHAPES = {
  rect: () => true,
  round: (x, y, w, h) => (x / (w + .4)) ** 2 + (y / (h + .4)) ** 2 <= 1,
  cross: (x, y, w, h) => Math.abs(x) <= w * .55 || Math.abs(y) <= h * .55,
  gem: (x, y, w, h) => Math.abs(x) / w + Math.abs(y) / h <= 1.45,
};

// kind: 'floor' | 'boss' | 'bottom'
export function genFloor(seed, depth, kind) {
  for (let n = 0; n < 40; n++) {
    const f = build(rng(hash(seed, depth, 'layout', n)), depth, kind);
    if (valid(f)) return f;
  }
  throw new Error('no valid floor');
}

function build(r, depth, kind, roles, size) {
  // 1. grow a tree of cells
  const cells = [{ gx: 0, gy: 0, links: [] }], at = new Map([['0,0', 0]]);
  const want = size || (kind === 'floor' ? 7 + Math.min(2, depth >> 1) : 2);
  let guard = 0;
  while (cells.length < want && guard++ < 500) {
    const i = kind === 'floor' ? r.int(Math.max(0, cells.length - 4), cells.length - 1) : 0;
    const [dx, dy] = kind === 'floor' ? r.pick(DIRS) : [0, -1];
    const gx = cells[i].gx + dx, gy = cells[i].gy + dy;
    if (at.has(gx + ',' + gy) || Math.abs(gx) > 2 || Math.abs(gy) > 2) continue;
    const touching = DIRS.filter(([a, b]) => at.has((gx + a) + ',' + (gy + b))).length;
    if (touching > 1 && r() < .7) continue;
    at.set(gx + ',' + gy, cells.length);
    cells[i].links.push(cells.length);
    cells.push({ gx, gy, links: [i] });
  }
  // 2. sizes and roles
  const big = kind === 'boss';
  const rooms = cells.map((c, id) => ({ id, ...c, type: 'fight', shape: r.pick(Object.keys(SHAPES)),
    hw: r.int(5, 7), hh: r.int(4, 6), doors: [], dist: -1, state: 0 }));
  const q = [0]; rooms[0].dist = 0;
  while (q.length) { const a = q.shift(); for (const b of rooms[a].links) if (rooms[b].dist < 0) { rooms[b].dist = rooms[a].dist + 1; q.push(b); } }
  Object.assign(rooms[0], { type: 'start', shape: 'round', hw: 4, hh: 4 });
  if (kind === 'boss') Object.assign(rooms[1], { type: 'boss', shape: 'round', hw: 9, hh: 8 });
  else if (roles) roles(rooms, r);
  else if (kind === 'bottom') Object.assign(rooms[1], { type: 'bottom', shape: 'round', hw: 5, hh: 5 });
  else {
    const far = [...rooms].sort((a, b) => b.dist - a.dist || a.id - b.id);
    far[0].type = 'well';
    const rest = r.shuffle(rooms.filter(x => x.type === 'fight'));
    rest.sort((a, b) => a.links.length - b.links.length);
    Object.assign(rest[0], { type: 'shrine', shape: 'round', hw: 4, hh: 4 });
    Object.assign(rest[1], { type: 'tablet', shape: 'round', hw: 6, hh: 5 });
    rest[2].type = 'elite';
  }
  // 3. carve
  const minx = Math.min(...rooms.map(o => o.gx)), miny = Math.min(...rooms.map(o => o.gy));
  const maxx = Math.max(...rooms.map(o => o.gx)), maxy = Math.max(...rooms.map(o => o.gy));
  const cw = CW + (big ? 4 : 0), ch = CH + (big ? 2 : 0);
  const w = (maxx - minx + 1) * cw + PAD * 2, h = (maxy - miny + 1) * ch + PAD * 2;
  const grid = new Uint8Array(w * h), set = (x, y, v) => { grid[y * w + x] = v; };
  for (const o of rooms) {
    o.x = PAD + (o.gx - minx) * cw + cw / 2 | 0; o.y = PAD + (o.gy - miny) * ch + ch / 2 | 0;
    const f = SHAPES[o.shape];
    for (let y = -o.hh; y <= o.hh; y++) for (let x = -o.hw; x <= o.hw; x++)
      if (f(x, y, o.hw, o.hh) || (Math.abs(x) < 2 || Math.abs(y) < 2)) set(o.x + x, o.y + y, 1);
  }
  for (const o of rooms) for (const b of o.links) {
    const p = rooms[b], dx = Math.sign(p.x - o.x), dy = Math.sign(p.y - o.y);
    for (let x = o.x, y = o.y; x !== p.x || y !== p.y; x += dx, y += dy)
      for (let k = -1; k <= 1; k++) set(x + dy * k, y + dx * k, 1);
    o.doors.push({ x: o.x + dx * (o.hw + 1), y: o.y + dy * (o.hh + 1), dx, dy, to: b });
  }
  // 4. pillars, mirrored so fights read at a glance
  for (const o of rooms) {
    if (!['fight', 'elite', 'well', 'boss'].includes(o.type)) continue;
    const spots = o.type === 'boss' ? [[5, 4]] : r.shuffle([[3, 2], [4, 3], [2, 3], [3, 3], [5, 2]]).slice(0, r.int(0, 2));
    for (const [a, b] of spots) for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const x = o.x + a * sx, y = o.y + b * sy;
      let open = true;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (grid[(y + j) * w + x + i] !== 1) open = false;
      if (open) set(x, y, 2);
    }
  }
  return { w, h, grid, rooms, kind, depth };
}

// The Hoard: one big room with cut corners. Columns come and go, so it starts empty
export function genHoard() { const w = 41, h = 41, c = 20, hw = 10, grid = new Uint8Array(w * h); for (let y = -hw; y <= hw; y++) for (let x = -hw; x <= hw; x++) if (Math.abs(x) + Math.abs(y) <= 15) grid[(c + y) * w + c + x] = 1;
  return { w, h, grid, steps: [], kind: 'hoard', depth: 0, rooms: [{ id: 0, gx: 0, gy: 0, links: [], doors: [], type: 'hoard', shape: 'round', x: c, y: c, hw, hh: hw, dist: 0, state: 2 }] }; }

export function valid(f) {
  const { w, h, grid, rooms } = f, seen = new Uint8Array(w * h), st = [rooms[0].y * w + rooms[0].x];
  if (f.kind === 'floor' && rooms.length < 7) return false;
  seen[st[0]] = 1; let n = 1;
  while (st.length) { const i = st.pop(); for (const d of [1, -1, w, -w]) if (grid[i + d] === 1 && !seen[i + d]) { seen[i + d] = 1; n++; st.push(i + d); } }
  let floor = 0; for (const v of grid) if (v === 1) floor++;
  if (n !== floor) return false;
  for (let x = 0; x < w; x++) if (grid[x] || grid[(h - 1) * w + x]) return false;
  return f.kind !== 'floor' || rooms.find(o => o.type === 'well').dist >= 2;
}

// A climbing floor: as long as a descent floor, with the stairs always up the screen, one gate near the start, and one or two stones
export function genClimb(seed, fl, stones) {
  for (let n = 0; n < 400; n++) {
    const f = build(rng(hash(seed, fl, 'climb', n)), 6, 'floor', (rooms, r) => {
      const up = rooms.filter(o => o.id && o.gy < 0).sort((a, b) => b.dist - a.dist || a.gy - b.gy), well = up[0]; if (!well) return; well.type = 'well';
      let g = well; while (g.links[0] !== 0) g = rooms[g.links[0]]; if (g === well) return; Object.assign(g, { type: 'gate', shape: 'round', hw: 4, hh: 4 });
      const past = o => { while (o.id && o !== g) o = rooms[o.links[0]]; return o === g; }; const rest = r.shuffle(rooms.filter(o => o.id && o.type === 'fight')).sort((a, b) => past(b) - past(a) || a.links.length - b.links.length); if (!rest[stones] || !past(rest[stones - 1])) { g.type = 'fight'; return; } // every stone comes after the gate
      for (let i = 0; i < stones; i++) Object.assign(rest[i], { type: 'slab', shape: 'round', hw: 5, hh: 5 }); rest[stones].type = 'elite';
    }, 9 + stones);
    const well = f.rooms.find(o => o.type === 'well'); if (!well || !f.rooms.some(o => o.type === 'gate') || f.rooms.length < 9 + stones || !valid(f) || well.dist < 3) continue;
    f.steps = []; for (const o of f.rooms) for (const b of o.links) if (b > o.id) { const p = f.rooms[b], dx = Math.sign(p.x - o.x), dy = Math.sign(p.y - o.y); for (let i = (dx ? o.hw : o.hh) + 1; i < (dx ? Math.abs(p.x - o.x) - p.hw : Math.abs(p.y - o.y) - p.hh); i++) f.steps.push([o.x + dx * i, o.y + dy * i, dx]); }
    return f;
  }
  throw new Error('no climb');
}

// The top of the climb: a short straight path, one room after another
export function genTop() {
  const CX = 24, CY = 20, L = [['start', 'round', 4, 4], ['gate', 'round', 4, 4], ['boss', 'round', 9, 8]];
  const rooms = L.map(([type, shape, hw, hh], id) => ({ id, gx: 0, gy: -id, type, shape, hw, hh, links: [id - 1, id + 1].filter(i => i >= 0 && i < L.length), doors: [], dist: id, state: 0, x: PAD + CX / 2, y: PAD + (2 - id) * CY + CY / 2 }));
  const w = CX + PAD * 2, h = 3 * CY + PAD * 2, grid = new Uint8Array(w * h);
  for (const o of rooms) for (let y = -o.hh; y <= o.hh; y++) for (let x = -o.hw; x <= o.hw; x++) if (SHAPES.round(x, y, o.hw, o.hh) || Math.abs(x) < 2) grid[(o.y + y) * w + o.x + x] = 1;
  for (let y = rooms[2].y; y <= rooms[0].y; y++) for (let k = -1; k <= 1; k++) grid[y * w + rooms[0].x + k] = 1;
  for (const o of rooms) for (const b of o.links) { const dy = Math.sign(rooms[b].y - o.y); o.doors.push({ x: o.x, y: o.y + dy * (o.hh + 1), dx: 0, dy, to: b }); }
  return { w, h, grid, rooms, steps: [], kind: 'top', depth: 6 };
}

// Out in the open. One round meadow; the well and the tree are solid
export function genMeadow() { const w = 41, h = 39, cx = 20, cy = 19, grid = new Uint8Array(w * h); for (let y = -9; y <= 9; y++) for (let x = -10; x <= 10; x++) if ((x / 10.4) ** 2 + (y / 9) ** 2 <= 1) grid[(cy + y) * w + cx + x] = 1;
  for (let y = -4; y <= -2; y++) for (let x = -1; x <= 1; x++) grid[(cy + y) * w + cx + x] = 2; grid[(cy - 3) * w + cx - 6] = 2;
  return { w, h, grid, cx, cy, steps: [], kind: 'meadow', depth: 6, rooms: [{ id: 0, gx: 0, gy: 0, links: [], doors: [], type: 'start', shape: 'round', x: cx, y: cy + 5, hw: 10, hh: 14, dist: 0, state: 2 }] }; }

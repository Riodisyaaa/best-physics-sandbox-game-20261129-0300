// Tumbleworks — parts.js
// Factories that turn a tool + mouse gesture into live physics bodies.
// Every part is a small group of verlet points + constraints with a kind,
// a build cost and a draw style. Endpoints weld to nearby points so
// structures join predictably instead of sliding apart.

import { addConstraint, addPoint } from './physics.js';

export const PART_COST = {
  beam: 10, plank: 12, block: 15, wheel: 20, ball: 8,
  rope: 6, pin: 0, boulder: 25, cart: 40,
};

export const WELD_RADIUS = 18; // snap a new endpoint to a point this near
const GRID = 10; // placement grid, px

export function snap(v) {
  return Math.round(v / GRID) * GRID;
}

// Find a live point near (x, y) to weld to, or null.
export function findWeld(world, x, y, radius = WELD_RADIUS) {
  let best = null, bestD = radius;
  for (const p of world.points) {
    if (p.dead || p.inv === 0 && p.kind === 'anchor') continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { best = p; bestD = d; }
  }
  return best;
}

// A point at (x, y): reuse a nearby live point when one exists, else make one.
// Joints are small (r=2): their contact radius sets how far apart stacked
// parts are forced to sit, and a big radius makes the shape solver fight
// the contact and launch the stack apart.
function endpoint(world, x, y, inv = 1) {
  const w = findWeld(world, x, y);
  if (w) return w;
  return addPoint(world, x, y, { inv, r: 2, kind: 'joint' });
}

function registerPart(world, part) {
  part.id = world.parts.length;
  world.parts.push(part);
  return part;
}

export function makeBeam(world, x1, y1, x2, y2, opts = {}) {
  const a = endpoint(world, snap(x1), snap(y1));
  const b = endpoint(world, snap(x2), snap(y2));
  if (a === b) return null;
  const c = addConstraint(world, a, b, {
    mat: 'wood', thick: 7,
    breakStrain: opts.breakStrain ?? 0.22, stiff: 1,
  });
  return registerPart(world, {
    kind: 'beam', points: [a, b], constraints: [c],
    cost: PART_COST.beam, label: 'Beam',
  });
}

export function makePlank(world, x1, y1, x2, y2) {
  // A plank is a beam with a fat draw style and a little more give.
  const a = endpoint(world, snap(x1), snap(y1));
  const b = endpoint(world, snap(x2), snap(y2));
  if (a === b) return null;
  const c = addConstraint(world, a, b, {
    mat: 'plank', thick: 12, breakStrain: 0.28, stiff: 1,
  });
  return registerPart(world, {
    kind: 'plank', points: [a, b], constraints: [c],
    cost: PART_COST.plank, label: 'Plank',
  });
}

export function makeBlock(world, cx, cy, size = 46) {
  const h = size / 2;
  // Corners weld to nearby joints (the same snap beams use): blocks
  // stacked flush share their corner points, so a tower is one rigid
  // lattice instead of four loose points balancing on four others.
  // Loose corner-on-corner contact was the old failure: with no
  // friction between blocks, the shape solver and the contacts fought
  // over the same few pixels every substep and walked the tower apart.
  const pts = [
    endpoint(world, cx - h, cy - h, 0.6),
    endpoint(world, cx + h, cy - h, 0.6),
    endpoint(world, cx + h, cy + h, 0.6),
    endpoint(world, cx - h, cy + h, 0.6),
  ];
  const cs = [];
  const link = (i, j, mat = 'steel') => cs.push(addConstraint(world, pts[i], pts[j], {
    mat, thick: 5, breakStrain: 0.16, stiff: 1,
  }));
  link(0, 1); link(1, 2); link(2, 3); link(3, 0);
  link(0, 2, 'brace'); link(1, 3, 'brace');
  return registerPart(world, {
    kind: 'block', points: pts, constraints: cs,
    cost: PART_COST.block, label: 'Block', size,
  });
}

export function makeBall(world, x, y, r = 16) {
  const p = addPoint(world, x, y, { inv: 0.8, r, kind: 'ball' });
  return registerPart(world, {
    kind: 'ball', points: [p], constraints: [],
    cost: PART_COST.ball, label: 'Ball', radius: r,
  });
}

export function makeWheel(world, x, y, r = 18) {
  const p = addPoint(world, x, y, { inv: 0.7, r, kind: 'wheel' });
  return registerPart(world, {
    kind: 'wheel', points: [p], constraints: [],
    cost: PART_COST.wheel, label: 'Wheel', radius: r,
  });
}

export function makeRope(world, x1, y1, x2, y2) {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const n = Math.max(2, Math.round(dist / 26));
  const pts = [];
  let prev = endpoint(world, snap(x1), snap(y1));
  pts.push(prev);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const p = addPoint(world, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, {
      inv: 0.9, r: 2, kind: 'joint',
    });
    pts.push(p);
  }
  const end = endpoint(world, snap(x2), snap(y2));
  pts.push(end);
  const cs = [];
  for (let i = 0; i < pts.length - 1; i++) {
    cs.push(addConstraint(world, pts[i], pts[i + 1], {
      mat: 'rope', thick: 3, breakStrain: 0.45, stiff: 1,
    }));
  }
  return registerPart(world, {
    kind: 'rope', points: pts, constraints: cs,
    cost: PART_COST.rope * n, label: 'Rope',
  });
}

// A pin anchors the nearest joint (or itself) to the world: static point.
export function makePin(world, x, y) {
  const near = findWeld(world, x, y, 26);
  if (near && near.inv !== 0) {
    near.inv = 0;
    near.kind = 'anchor';
    return registerPart(world, {
      kind: 'pin', points: [near], constraints: [],
      cost: PART_COST.pin, label: 'Pin',
    });
  }
  const p = addPoint(world, snap(x), snap(y), { pinned: true, r: 6, kind: 'anchor' });
  return registerPart(world, {
    kind: 'pin', points: [p], constraints: [],
    cost: PART_COST.pin, label: 'Pin',
  });
}

export function makeBoulder(world, x, y, vx = 0) {
  const p = addPoint(world, x, y, { inv: 0.35, r: 22, kind: 'boulder', vx });
  return registerPart(world, {
    kind: 'boulder', points: [p], constraints: [],
    cost: PART_COST.boulder, label: 'Boulder', radius: 22,
  });
}

// A wheeled cart: two wheels + a chassis of beams. Give it a push and it
// rolls; build it a ramp and it flies.
export function makeCart(world, x, y, vx = 0) {
  const w1 = addPoint(world, x - 26, y + 8, { inv: 0.7, r: 15, kind: 'wheel', vx });
  const w2 = addPoint(world, x + 26, y + 8, { inv: 0.7, r: 15, kind: 'wheel', vx });
  const c1 = addPoint(world, x - 26, y - 14, { inv: 0.8, r: 2, kind: 'joint', vx });
  const c2 = addPoint(world, x + 26, y - 14, { inv: 0.8, r: 2, kind: 'joint', vx });
  const cs = [
    addConstraint(world, c1, c2, { mat: 'steel', thick: 6, breakStrain: 0.3 }),
    addConstraint(world, c1, w1, { mat: 'axle', thick: 4, breakStrain: 0.4 }),
    addConstraint(world, c2, w2, { mat: 'axle', thick: 4, breakStrain: 0.4 }),
    addConstraint(world, c1, w2, { mat: 'brace', thick: 3, breakStrain: 0.4 }),
    addConstraint(world, c2, w1, { mat: 'brace', thick: 3, breakStrain: 0.4 }),
  ];
  return registerPart(world, {
    kind: 'cart', points: [w1, w2, c1, c2], constraints: cs,
    cost: PART_COST.cart, label: 'Cart',
  });
}

// Remove a part and every point/constraint that belongs only to it.
export function erasePartAt(world, x, y) {
  let best = null, bestD = 30;
  for (const part of world.parts) {
    if (part.dead) continue;
    for (const p of part.points) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { best = part; bestD = d; }
    }
    for (const c of part.constraints) {
      if (c.broken || c.dead) continue;
      const mx = (c.a.x + c.b.x) / 2, my = (c.a.y + c.b.y) / 2;
      const d = Math.hypot(mx - x, my - y);
      if (d < bestD) { best = part; bestD = d; }
    }
  }
  if (!best) return null;
  best.dead = true;
  for (const c of best.constraints) c.dead = true;
  for (const p of best.points) {
    // A shared (welded) point survives if another live part still uses it.
    const shared = world.parts.some((o) => o !== best && !o.dead && o.points.includes(p));
    if (!shared) p.dead = true;
  }
  return best;
}

export function totalCost(world) {
  let sum = 0;
  for (const part of world.parts) if (!part.dead) sum += part.cost;
  return sum;
}

export function countParts(world) {
  return world.parts.filter((p) => !p.dead).length;
}

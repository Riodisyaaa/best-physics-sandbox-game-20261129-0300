// Tumbleworks — physics.js
// A small 2D verlet rigid-body engine: points, stick constraints, circles and
// static terrain segments. No dependencies, no network, deterministic math.

export const GRAVITY = 1500; // px per second squared
export const STEP = 1 / 60; // fixed simulation step (seconds)
export const SUBSTEPS = 4; // constraint/collision passes per step
export const ITERATIONS = 6; // constraint relaxation passes per substep
// (Raised from 3/3: a tall stack needs the shape solver to converge
// before the contacts fight it, or each step pumps energy into the tower.)

export function createWorld() {
  return {
    points: [], // {x,y,px,py,inv,r,kind,angle,spin,dead}
    constraints: [], // {a,b,rest,stiff,breakStrain,strain,broken,mat,thick,dead}
    segments: [], // static terrain {x1,y1,x2,y2}
    parts: [], // built parts (see parts.js): {kind, points, constraints, ...}
    time: 0,
    impacts: [], // {x,y,mag} hard hits this step, for dust/shake/sound
    breaks: [], // constraints that snapped this step
  };
}

export function addPoint(world, x, y, opts = {}) {
  const p = {
    x, y, px: x, py: y,
    inv: opts.pinned ? 0 : (opts.inv ?? 1),
    r: opts.r ?? 4,
    kind: opts.kind ?? 'point',
    angle: 0,
    spin: 0,
    dead: false,
  };
  if (opts.vx) { p.px = x - opts.vx * STEP; }
  if (opts.vy) { p.py = y - opts.vy * STEP; }
  world.points.push(p);
  return p;
}

export function addConstraint(world, a, b, opts = {}) {
  const rest = opts.rest ?? Math.hypot(b.x - a.x, b.y - a.y);
  const c = {
    a, b, rest,
    stiff: opts.stiff ?? 1,
    breakStrain: opts.breakStrain ?? 0.35,
    strain: 0,
    broken: false,
    mat: opts.mat ?? 'wood',
    thick: opts.thick ?? 5,
    dead: false,
  };
  world.constraints.push(c);
  return c;
}

export function addSegment(world, x1, y1, x2, y2) {
  const s = { x1, y1, x2, y2 };
  world.segments.push(s);
  return s;
}

function integrate(world, h) {
  const g = GRAVITY * h * h;
  for (const p of world.points) {
    if (p.dead || p.inv === 0) continue;
    const vx = (p.x - p.px) * 0.999;
    const vy = (p.y - p.py) * 0.999;
    p.px = p.x;
    p.py = p.y;
    p.x += vx;
    p.y += vy + g;
  }
}

function solveConstraints(world) {
  for (const c of world.constraints) {
    if (c.dead || c.broken) continue;
    const a = c.a, b = c.b;
    let dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 0.0001;
    const strain = (len - c.rest) / c.rest;
    c.strain = strain;
    if (strain > c.breakStrain) {
      c.broken = true;
      world.breaks.push(c);
      continue;
    }
    if (strain < -c.breakStrain * 2) continue; // slack: do not push apart hard
    const w = a.inv + b.inv;
    if (w === 0) continue;
    // Mass-weighted correction: when stretched (len > rest) the points move
    // TOWARD each other; when compressed they move apart. Half the gap per
    // pass; relaxation over several passes keeps tall stacks stable.
    const corr = (len - c.rest) * c.stiff * 0.5;
    const ux = dx / len, uy = dy / len;
    a.x += ux * corr * (a.inv / w);
    a.y += uy * corr * (a.inv / w);
    b.x -= ux * corr * (b.inv / w);
    b.y -= uy * corr * (b.inv / w);
  }
}

// Push a point out of a static segment; returns impact speed (0 if no touch).
// The push goes toward the side the point came from: a point that slips
// just past the line is pushed back out, never deeper in.
function collidePointSegment(p, s, restitution, friction) {
  const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
  const len2 = dx * dx + dy * dy || 0.0001;
  const len = Math.sqrt(len2);
  let t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = s.x1 + dx * t, cy = s.y1 + dy * t;
  const ox0 = p.x - cx, oy0 = p.y - cy;
  const d = Math.hypot(ox0, oy0);
  if (d >= p.r) return 0;
  // Segment normal (unit).
  const nx = -dy / len, ny = dx / len;
  // Signed distance of the current and previous positions from the line.
  const sdCur = ox0 * nx + oy0 * ny;
  const sdPrev = (p.px - cx) * nx + (p.py - cy) * ny;
  const vn0 = (p.x - p.px) * nx + (p.y - p.py) * ny;
  const crossed = sdPrev * sdCur < 0 || (sdPrev === 0 && vn0 * sdCur > 0);
  let ox, oy, push;
  if (crossed) {
    // Came from the other side (or slipped off the line into it): push
    // back along the normal to the side it came from, all the way out.
    const side = sdPrev !== 0 ? Math.sign(sdPrev) : -Math.sign(vn0);
    ox = nx * side; oy = ny * side;
    push = p.r + Math.abs(sdCur);
  } else if (d > 0.001) {
    ox = ox0 / d; oy = oy0 / d;
    push = p.r - d;
  } else {
    // Exactly on the line: push toward the previous side, else up.
    let side = sdPrev !== 0 ? Math.sign(sdPrev) : (vn0 !== 0 ? -Math.sign(vn0) : (ny < 0 ? 1 : -1));
    ox = nx * side; oy = ny * side;
    push = p.r;
  }
  const vx = p.x - p.px, vy = p.y - p.py;
  const vn = vx * ox + vy * oy; // velocity along the push direction
  p.x += ox * push;
  p.y += oy * push;
  // Restitution on the normal, friction on the tangent.
  const tx = -oy, ty = ox;
  const vt = vx * tx + vy * ty;
  const nvx = ox * (-vn * restitution) + tx * vt * (1 - friction);
  const nvy = oy * (-vn * restitution) + ty * vt * (1 - friction);
  p.px = p.x - nvx;
  p.py = p.y - nvy;
  return Math.abs(vn) / STEP; // impact speed in px/s
}

function collideStatics(world) {
  for (const p of world.points) {
    if (p.dead || p.inv === 0) continue;
    const restitution = p.kind === 'ball' || p.kind === 'wheel' ? 0.35 : 0.05;
    // Friction is a per-step rate: split it over the substeps, and keep it
    // tiny for rolling things or a boulder stops dead in half a second.
    const friction = (p.kind === 'ball' || p.kind === 'wheel' || p.kind === 'boulder' ? 0.002 : 0.15) / SUBSTEPS;
    for (const s of world.segments) {
      const impact = collidePointSegment(p, s, restitution, friction);
      if (impact > 260) {
        world.impacts.push({ x: p.x, y: p.y, mag: impact });
      }
    }
  }
}

// Circles (balls, wheels, boulders) roll on beams: treat each live constraint
// as a capsule and push the circle out, sharing a share of the correction
// with the beam so a heavy load visibly sags the structure. Joint points
// (block corners, beam ends) collide the same way, so stacked blocks rest
// on beams and on each other instead of passing through.
function collideCirclesBeams(world) {
  for (const p of world.points) {
    if (p.dead || p.inv === 0) continue;
    if (p.kind !== 'ball' && p.kind !== 'wheel' && p.kind !== 'boulder' && p.kind !== 'joint') continue;
    for (const c of world.constraints) {
      if (c.dead || c.broken) continue;
      // A joint (block corner, beam end) must not collide with a part's
      // internal braces: a corner sinking a hair into the block below
      // would be shoved sideways by its diagonal instead of resting on
      // its top edge. Balls and wheels still feel every beam.
      if (p.kind === 'joint' && (c.mat === 'brace' || c.mat === 'axle')) continue;
      const a = c.a, b = c.b;
      const dx = b.x - a.x, dy = b.y - a.y;
      const len2 = dx * dx + dy * dy || 0.0001;
      let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      // A joint landing on a beam's END is a corner-on-corner contact:
      // the circle-circle pass handles it. Letting the beam pass shove
      // it too double-counts the contact and pumps sideways drift into
      // a stack (an endpoint contact is an unstable balance point).
      // Balls and wheels still feel beam ends, so they can roll off.
      if (p.kind === 'joint' && (t <= 0.001 || t >= 0.999)) continue;
      const cx = a.x + dx * t, cy = a.y + dy * t;
      const ox0 = p.x - cx, oy0 = p.y - cy;
      let d = Math.hypot(ox0, oy0);
      const minD = p.r + c.thick * 0.5;
      if (d >= minD) continue;
      // Beam normal (unit) and which side the point came from.
      const len = Math.sqrt(len2);
      const nx = -dy / len, ny = dx / len;
      const sdCur = ox0 * nx + oy0 * ny;
      const sdPrev = (p.px - cx) * nx + (p.py - cy) * ny;
      const vn0 = (p.x - p.px) * nx + (p.y - p.py) * ny;
      const interior = t > 0.001 && t < 0.999;
      const crossed = interior && (sdPrev * sdCur < 0 || (sdPrev === 0 && vn0 * sdCur > 0));
      let ox, oy, push;
      if (d < 0.001) {
        // The point sits exactly on the beam. If it is one of the beam's
        // own endpoints it belongs there — skip it. Otherwise (a block
        // stacked flush on another) push it back toward the side it came
        // from, else up, moving its previous position along so no velocity
        // is injected; the beam itself is not shoved by a flush contact.
        if (!interior) continue;
        let side = Math.sign(sdPrev);
        if (side === 0) side = vn0 !== 0 ? -Math.sign(vn0) : (ny < 0 ? 1 : -1);
        p.x += nx * side * minD; p.y += ny * side * minD;
        p.px += nx * side * minD; p.py += ny * side * minD;
        continue;
      }
      if (crossed) {
        // Slipped through the beam's centreline: push back out along the
        // normal to the side it came from, all the way out.
        const side = sdPrev !== 0 ? Math.sign(sdPrev) : -Math.sign(vn0);
        ox = nx * side; oy = ny * side;
        push = minD + Math.abs(sdCur);
      } else {
        ox = ox0 / d; oy = oy0 / d;
        push = minD - d;
      }
      const vx = p.x - p.px, vy = p.y - p.py;
      const vn = vx * ox + vy * oy;
      // The circle takes most of the push; the beam endpoints share the rest.
      p.x += ox * push * 0.7;
      p.y += oy * push * 0.7;
      const share = push * 0.3;
      const w = a.inv + b.inv;
      if (w > 0) {
        a.x -= ox * share * (a.inv / w);
        a.y -= oy * share * (a.inv / w);
        b.x -= ox * share * (b.inv / w);
        b.y -= oy * share * (b.inv / w);
      }
      // Kill the approaching velocity along the push direction (resting
      // joints stop dead; balls bounce a little). Without this, a contact
      // the shape solver keeps fighting turns into an energy pump and the
      // parts launch themselves apart.
      if (vn < 0) {
        const rest = p.kind === 'joint' ? 0 : 0.35;
        const dv = -(1 + rest) * vn;
        p.px -= ox * dv;
        p.py -= oy * dv;
      }
      // Rolling: spin the circle from its tangential velocity.
      const tx = -oy, ty = ox;
      const vt = vx * tx + vy * ty;
      p.spin = vt / Math.max(p.r, 1);
      if (Math.abs(vn) / STEP > 260) {
        world.impacts.push({ x: p.x, y: p.y, mag: Math.abs(vn) / STEP });
      }
    }
  }
}

// Circle against circle (balls, wheels, boulders, loose block corners).
// Joints count too: their small radii let stacked blocks pile up.
function neighborAvgY(world, p) {
  let sum = 0, n = 0;
  for (const c of world.constraints) {
    if (c.dead || c.broken) continue;
    if (c.a === p) { sum += c.b.y; n++; }
    else if (c.b === p) { sum += c.a.y; n++; }
  }
  return n > 0 ? sum / n : p.y;
}

function collideCircles(world) {
  const pts = world.points;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    if (a.dead || a.inv === 0) continue;
    if (a.kind !== 'ball' && a.kind !== 'wheel' && a.kind !== 'boulder' && a.kind !== 'joint') continue;
    for (let j = i + 1; j < pts.length; j++) {
      const b = pts[j];
      if (b.dead || b.inv === 0) continue;
      if (b.kind !== 'ball' && b.kind !== 'wheel' && b.kind !== 'boulder' && b.kind !== 'joint') continue;
      let dx = b.x - a.x, dy = b.y - a.y;
      const minD = a.r + b.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minD * minD) continue;
      if (d2 === 0) {
        // Coincident points (a block stacked exactly on another): push
        // them apart vertically — and move each point's previous position
        // along with it, so the push adds no velocity (a positional
        // correction, not a kick). Which one goes up is decided by each
        // point's own part: a corner whose neighbours sit below it is a
        // top corner and goes down; one whose neighbours sit above it is
        // a bottom corner and goes up. (Comparing the two points' own y
        // cannot decide it: when stacked flush they are equal.)
        const push = minD / 2;
        const w0 = a.inv + b.inv || 1;
        const dir = neighborAvgY(world, a) >= a.y ? 1 : -1;
        const pa = push * 2 * (a.inv / w0), pb = push * 2 * (b.inv / w0);
        a.y += dir * pa; a.py += dir * pa;
        b.y -= dir * pb; b.py -= dir * pb;
        // Kill any approaching velocity along the separation axis too, or
        // the next solver pass re-injects it as a kick.
        const rvn0 = ((a.y - a.py) - (b.y - b.py)) * dir;
        if (rvn0 < 0) {
          const change = -rvn0;
          a.py -= dir * change * (a.inv / w0);
          b.py += dir * change * (b.inv / w0);
        }
        continue;
      }
      const d = Math.sqrt(d2);
      dx /= d; dy /= d;
      const push = (minD - d) / 2;
      const w = a.inv + b.inv || 1;
      // Mass-weighted split so a heavy boulder shoves a light ball aside.
      // The two moves add up to the full overlap (2 * push).
      a.x -= dx * push * 2 * (a.inv / w);
      a.y -= dy * push * 2 * (a.inv / w);
      b.x += dx * push * 2 * (b.inv / w);
      b.y += dy * push * 2 * (b.inv / w);
      // Kill the approaching relative velocity along the separation axis
      // (resting joints stop dead; balls bounce a little). A purely
      // positional push lets the shape solver pump energy into the pair.
      const rvn = ((a.x - a.px) - (b.x - b.px)) * dx + ((a.y - a.py) - (b.y - b.py)) * dy;
      if (rvn > 0) {
        const rest = a.kind === 'joint' && b.kind === 'joint' ? 0 : 0.35;
        const change = -(1 + rest) * rvn;
        a.px -= dx * change * (a.inv / w);
        a.py -= dy * change * (a.inv / w);
        b.px += dx * change * (b.inv / w);
        b.py += dy * change * (b.inv / w);
      }
      // Friction: stacked blocks must not slide sideways off each other.
      // Damp the relative tangential velocity while the pair stays in
      // contact; joints grip hard, rolling things barely.
      const tx = -dy, ty = dx;
      const rvt = ((a.x - a.px) - (b.x - b.px)) * tx + ((a.y - a.py) - (b.y - b.py)) * ty;
      if (rvt !== 0) {
        const mu = a.kind === 'joint' && b.kind === 'joint' ? 0.6 : 0.12;
        const fchange = -rvt * mu;
        a.px -= tx * fchange * (a.inv / w);
        a.py -= ty * fchange * (a.inv / w);
        b.px += tx * fchange * (b.inv / w);
        b.py += ty * fchange * (b.inv / w);
      }
    }
  }
}

function updateSpin(world, h) {
  for (const p of world.points) {
    if (p.dead) continue;
    if (p.kind === 'ball' || p.kind === 'wheel' || p.kind === 'boulder') {
      const vx = p.x - p.px;
      p.angle += (vx / Math.max(p.r, 1)) * 0.9;
      p.spin *= 0.99;
    }
  }
}

export function stepWorld(world) {
  world.impacts.length = 0;
  world.breaks.length = 0;
  const h = STEP / SUBSTEPS;
  for (let s = 0; s < SUBSTEPS; s++) {
    integrate(world, h);
    for (let i = 0; i < ITERATIONS; i++) solveConstraints(world);
    collideStatics(world);
    collideCirclesBeams(world);
    collideCircles(world);
    updateSpin(world, h);
  }
  world.time += STEP;
}

export function countLiveConstraints(world) {
  let n = 0;
  for (const c of world.constraints) if (!c.dead && !c.broken) n++;
  return n;
}

export function removeDead(world) {
  world.points = world.points.filter((p) => !p.dead);
  world.constraints = world.constraints.filter((c) => !c.dead);
}

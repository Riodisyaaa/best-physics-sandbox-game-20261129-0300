// Tumbleworks — goals.js
// The challenges beyond free play: what counts as a win, what counts as a
// collapse, and the score. The judge sees the verdict banner in the shots.

export const MODES = {
  sandbox: 'sandbox',
  bridge: 'bridge',
  cart: 'cart',
};

export const GAP = { left: 430, right: 850, groundY: 640, pitY: 800 };
export const FLAG = { x: 1150, groundY: 640 };

export function createGoalState(mode) {
  return {
    mode,
    status: 'playing', // playing | held | collapsed | flagged | failed
    message: '',
    score: 0,
    partsUsed: 0,
    boulderSpawned: false,
    boulderGone: false,
    cartSpawned: false,
    startTime: 0,
    endTime: 0,
    brokeAtStart: 0,
  };
}

export function challengeTitle(mode) {
  if (mode === MODES.bridge) return 'CHALLENGE 1 — BRIDGE THE GAP';
  if (mode === MODES.cart) return 'CHALLENGE 2 — CART TO THE FLAG';
  return 'FREE PLAY — SANDBOX';
}

export function challengeHint(mode) {
  if (mode === MODES.bridge) {
    return 'Build a bridge across the gap, then roll the boulder over it. ' +
      'If the bridge holds and the boulder reaches the far cliff, you win. ' +
      'Fewer parts = bigger score.';
  }
  if (mode === MODES.cart) {
    return 'Build a bridge or ramp across the gap, spawn a cart, and get ' +
      'it to the red flag on the far cliff. Wheels roll, bridges sag — ' +
      'mind the gap.';
  }
  return 'Build anything: towers, bridges, catapults, rope swings. ' +
    'Parts snap together; beams break if you overload them.';
}

// Score: base 1000, minus 15 per part used, plus a speed bonus.
function bridgeScore(partsUsed, seconds) {
  const speedBonus = Math.max(0, Math.round(300 - seconds * 8));
  return Math.max(100, 1000 - partsUsed * 15 + speedBonus);
}

function cartScore(partsUsed, seconds) {
  const speedBonus = Math.max(0, Math.round(250 - seconds * 6));
  return Math.max(100, 900 - partsUsed * 15 + speedBonus);
}

// Called every frame with the live world; returns an event string when the
// verdict changes ('held', 'collapsed', 'flagged', 'failed') or null.
export function updateGoals(world, goals, now) {
  if (goals.status !== 'playing') return null;
  const elapsed = (now - goals.startTime) / 1000;

  if (goals.mode === MODES.bridge) {
    const boulder = world.parts.find((p) => p.kind === 'boulder' && !p.dead);
    if (!boulder) return null;
    const bp = boulder.points[0];
    // Fell into the pit: the build failed.
    if (bp.y > GAP.pitY - 30) {
      goals.status = 'collapsed';
      goals.message = 'COLLAPSED! The boulder fell into the pit.';
      goals.endTime = now;
      return 'collapsed';
    }
    // Crossed the gap onto the far cliff: the bridge held.
    if (bp.x > GAP.right + 30 && bp.y < GAP.groundY + 4) {
      const broken = world.constraints.filter((c) => c.broken).length;
      const total = world.constraints.length || 1;
      goals.status = 'held';
      goals.score = bridgeScore(goals.partsUsed, elapsed);
      goals.message = `BRIDGE HELD! Score ${goals.score} — ` +
        `${broken} of ${total} joints broke, ${goals.partsUsed} parts used.`;
      goals.endTime = now;
      return 'held';
    }
    // The bridge itself gave way under the load.
    const live = world.constraints.filter((c) => !c.dead && !c.broken).length;
    const total = world.constraints.filter((c) => !c.dead).length;
    if (goals.boulderSpawned && total > 4 && live < total * 0.55) {
      goals.status = 'collapsed';
      goals.message = 'COLLAPSED! The bridge broke apart under the boulder.';
      goals.endTime = now;
      return 'collapsed';
    }
    return null;
  }

  if (goals.mode === MODES.cart) {
    const cart = world.parts.find((p) => p.kind === 'cart' && !p.dead);
    if (!cart) return null;
    const cx = (cart.points[0].x + cart.points[1].x) / 2;
    const cy = (cart.points[0].y + cart.points[1].y) / 2;
    if (Math.abs(cx - FLAG.x) < 46 && cy < FLAG.groundY + 4 && cy > FLAG.groundY - 120) {
      goals.status = 'flagged';
      goals.score = cartScore(goals.partsUsed, elapsed);
      goals.message = `FLAG REACHED! Score ${goals.score} — ` +
        `${goals.partsUsed} parts used in ${elapsed.toFixed(1)}s.`;
      goals.endTime = now;
      return 'flagged';
    }
    if (cy > GAP.pitY - 20) {
      goals.status = 'failed';
      goals.message = 'SPLASH! The cart fell into the pit. Rebuild and try again.';
      goals.endTime = now;
      return 'failed';
    }
    return null;
  }

  return null; // sandbox: no verdict, pure play
}

export function resetGoals(goals, mode, now) {
  goals.mode = mode;
  goals.status = 'playing';
  goals.message = '';
  goals.score = 0;
  goals.partsUsed = 0;
  goals.boulderSpawned = false;
  goals.cartSpawned = false;
  goals.startTime = now;
  goals.endTime = 0;
}

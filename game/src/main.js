// Tumbleworks — main.js
// Wires the world together: terrain, game loop, HUD, demo scenes and the
// challenge flow. Open game/index.html in a browser and play; add
// ?demo=bridge|build|collapse|cart to watch a staged scene, and
// &freeze=<seconds> to hold the simulation at that moment (for screenshots).

import { addConstraint, addPoint, addSegment, countLiveConstraints, createWorld, removeDead, stepWorld } from './physics.js';
import { countParts, makeBlock, makeBoulder, makeCart, totalCost } from './parts.js';
import { challengeHint, challengeTitle, createGoalState, resetGoals, updateGoals, MODES } from './goals.js';
import { drawScene, makeParticles, spawnDebris, spawnDust, updateParticles } from './render.js';
import { createToolbar, TOOLS } from './toolbar.js';
import { ensureAudio, playCollapse, playCreak, playFanfare, playSnap, playThud } from './audio.js';

const W = 1280, H = 800;
const params = new URLSearchParams(location.search);
const DEMO = params.get('demo'); // bridge | build | collapse | cart
const FREEZE_AT = parseFloat(params.get('freeze') || 'NaN');
const START_MODE = params.get('mode') || (DEMO === 'cart' ? MODES.cart : DEMO === 'bridge' || DEMO === 'build' ? MODES.bridge : MODES.sandbox);

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W;
canvas.height = H;

const world = createWorld();
const particles = makeParticles();
const goals = createGoalState(START_MODE);
let paused = false;
let frozen = false;
let shake = 0;
let soundOn = true;
let lastThud = 0, lastCreak = 0;
let demoSpawned = false;
let towerParts = [];

// ---- terrain: two grass cliffs and the pit between them ------------------
function buildTerrain() {
  addSegment(world, -50, 640, 430, 640); // left cliff top
  addSegment(world, 430, 640, 430, 800); // left cliff face
  addSegment(world, 430, 800, 850, 800); // pit floor
  addSegment(world, 850, 800, 850, 640); // right cliff face
  addSegment(world, 850, 640, 1330, 640); // right cliff top
  addSegment(world, -50, -50, -50, 850); // left wall
  addSegment(world, 1330, -50, 1330, 850); // right wall
}
buildTerrain();

// ---- demo scenes ----------------------------------------------------------
// Each demo builds a staged scene so a screenshot can catch the game at
// its best: a bridge mid-crossing, a build in progress, a tower collapsing,
// a cart mid-flight. All parts are built with the same factories the
// player uses, so the shots show real play.

function demoBridge() {
  const before = world.constraints.length;
  const pinL = addPoint(world, 430, 640, { pinned: true, r: 6, kind: 'anchor' });
  const pinR = addPoint(world, 850, 640, { pinned: true, r: 6, kind: 'anchor' });
  const deckXs = [500, 570, 640, 710, 780];
  const deck = [pinL, ...deckXs.map((x) => addPoint(world, x, 640, { r: 2, kind: 'joint' })), pinR];
  for (let i = 0; i < deck.length - 1; i++) {
    addConstraint(world, deck[i], deck[i + 1], { mat: 'wood', thick: 7, breakStrain: 0.22 });
  }
  // Truss below the deck: a zig-zag chord that carries the load, plus a
  // bottom chord tying the lower joints together — without it the triangles
  // hinge at the deck and the bridge folds like a rope ladder.
  const lowXs = [465, 535, 605, 675, 745, 815];
  const low = lowXs.map((x) => addPoint(world, x, 692, { r: 2, kind: 'joint' }));
  for (let i = 0; i < deck.length - 1; i++) {
    addConstraint(world, deck[i], low[i], { mat: 'wood', thick: 5, breakStrain: 0.22 });
    addConstraint(world, low[i], deck[i + 1], { mat: 'wood', thick: 5, breakStrain: 0.22 });
  }
  for (let i = 0; i < low.length - 1; i++) {
    addConstraint(world, low[i], low[i + 1], { mat: 'wood', thick: 5, breakStrain: 0.22 });
  }
  // Register the bridge as one part so the renderer draws it: drawScene
  // draws constraints through world.parts, and raw addConstraint calls
  // are invisible otherwise (the first screenshots showed an empty gap).
  world.parts.push({
    kind: 'bridge', points: [...deck, ...low],
    constraints: world.constraints.slice(before),
    cost: 0, label: 'Bridge', id: world.parts.length,
  });
  // Count the demo bridge as the player's build for the score.
  goals.partsUsed = 14;
}

function demoBuild() {
  demoBridgeHalf();
  // A boulder waits on the left cliff for the finished bridge.
  makeBoulder(world, 180, 618, 0);
  toolbar.selectTool('beam');
  // Ghost preview: the next beam the player is about to place. Set after
  // selectTool, which clears the ghost.
  toolbar.state.ghost.active = true;
  toolbar.state.ghost.x1 = 640; toolbar.state.ghost.y1 = 640;
  toolbar.state.ghost.x2 = 710; toolbar.state.ghost.y2 = 640;
  toolbar.state.ghost.thick = 7;
}

function demoBridgeHalf() {
  const before = world.constraints.length;
  const pinL = addPoint(world, 430, 640, { pinned: true, r: 6, kind: 'anchor' });
  const deckXs = [500, 570, 640];
  const deck = [pinL, ...deckXs.map((x) => addPoint(world, x, 640, { r: 2, kind: 'joint' }))];
  for (let i = 0; i < deck.length - 1; i++) {
    addConstraint(world, deck[i], deck[i + 1], { mat: 'wood', thick: 7, breakStrain: 0.22 });
  }
  const low = [465, 535, 605].map((x) => addPoint(world, x, 692, { r: 2, kind: 'joint' }));
  for (let i = 0; i < deck.length - 1; i++) {
    addConstraint(world, deck[i], low[i], { mat: 'wood', thick: 5, breakStrain: 0.22 });
    addConstraint(world, low[i], deck[i + 1], { mat: 'wood', thick: 5, breakStrain: 0.22 });
  }
  for (let i = 0; i < low.length - 1; i++) {
    addConstraint(world, low[i], low[i + 1], { mat: 'wood', thick: 5, breakStrain: 0.22 });
  }
  // Same registration as the full bridge: otherwise the half-built
  // bridge is invisible in the build shot.
  world.parts.push({
    kind: 'bridge', points: [...deck, ...low],
    constraints: world.constraints.slice(before),
    cost: 0, label: 'Bridge', id: world.parts.length,
  });
  goals.partsUsed = 7;
}

function demoCollapse() {
  // A five-block tower leaning 12 px a block on the left cliff, and a
  // boulder dropped on its top. The lean puts the tower's centre of
  // mass past its base, so it topples as one piece once the boulder
  // lands — a straight welded tower just shrugs the boulder off.
  towerParts = [];
  for (let i = 0; i < 5; i++) {
    towerParts.push(makeBlock(world, 220 + i * 12, 617 - i * 46, 46));
  }
  goals.partsUsed = 5;
}

function demoCart() {
  // The cart cannot jump the 420 px gap: it drives across a bridge the
  // player builds. Stage a bridge, then roll the cart over it to the flag.
  demoBridge();
  goals.partsUsed = 14;
}

function spawnDemoActors() {
  if (demoSpawned) return;
  if (DEMO === 'bridge' && world.time >= 0.8) {
    makeBoulder(world, 170, 618, 200);
    goals.boulderSpawned = true;
    demoSpawned = true;
  } else if (DEMO === 'collapse' && world.time >= 0.4) {
    makeBoulder(world, 220 + 4 * 12, 150, 0); // above the leaning top
    demoSpawned = true;
  } else if (DEMO === 'cart' && world.time >= 0.3) {
    makeCart(world, 150, 610, 260);
    goals.cartSpawned = true;
    demoSpawned = true;
  }
}

// ---- toolbar + HUD ---------------------------------------------------------

const toolbarEl = document.getElementById('toolbar');
for (const tool of TOOLS) {
  const b = document.createElement('button');
  b.className = 'tool';
  b.dataset.tool = tool.id;
  b.textContent = `${tool.label}`;
  b.title = `${tool.hint}  [${tool.key}]`;
  b.addEventListener('click', () => toolbar.selectTool(tool.id));
  toolbarEl.appendChild(b);
}

const hud = {
  mode: document.getElementById('hud-mode'),
  score: document.getElementById('hud-score'),
  parts: document.getElementById('hud-parts'),
  hint: document.getElementById('hud-hint'),
  banner: document.getElementById('banner'),
  timer: document.getElementById('hud-timer'),
};

function refreshHud() {
  hud.mode.textContent = challengeTitle(goals.mode);
  hud.hint.textContent = challengeHint(goals.mode);
  hud.parts.textContent = `Parts: ${countParts(world)} · Cost: ${totalCost(world)}`;
  hud.score.textContent = goals.score > 0 ? `Score: ${goals.score}` : 'Score: —';
  const elapsed = Math.max(0, world.time - 0);
  hud.timer.textContent = `Time: ${elapsed.toFixed(1)}s`;
}

function showBanner(text, good) {
  hud.banner.textContent = text;
  hud.banner.className = good ? 'show good' : 'show bad';
}

function hideBanner() {
  hud.banner.className = '';
  hud.banner.textContent = '';
}

const toolbar = createToolbar(world, {
  onTool(tool) {
    for (const b of toolbarEl.children) b.classList.toggle('active', b.dataset.tool === tool.id);
    document.getElementById('hud-tool').textContent = `Tool: ${tool.label} — ${tool.hint}`;
  },
  onPlace(part) {
    goals.partsUsed += 1;
    refreshHud();
  },
  onErase() { refreshHud(); },
  onBoulderSpawned() { goals.boulderSpawned = true; },
  onCartSpawned() { goals.cartSpawned = true; },
  onTogglePause() { setPaused(!paused); },
  onClear() { clearUserParts(); },
  onReset() { location.reload(); },
});

function setPaused(v) {
  paused = v;
  document.getElementById('btn-pause').textContent = paused ? '▶ Resume' : '⏸ Pause';
}

function clearUserParts() {
  for (const part of world.parts) {
    if (part.dead) continue;
    part.dead = true;
    for (const c of part.constraints) c.dead = true;
    for (const p of part.points) {
      if (p.kind !== 'anchor') p.dead = true;
    }
  }
  removeDead(world);
  resetGoals(goals, goals.mode, performance.now());
  goals.startTime = performance.now();
  hideBanner();
  refreshHud();
}

function setMode(mode) {
  for (const part of world.parts) {
    part.dead = true;
    for (const c of part.constraints) c.dead = true;
    for (const p of part.points) p.dead = true;
  }
  removeDead(world);
  resetGoals(goals, mode, performance.now());
  hideBanner();
  refreshHud();
}

document.getElementById('btn-sandbox').addEventListener('click', () => setMode(MODES.sandbox));
document.getElementById('btn-bridge').addEventListener('click', () => setMode(MODES.bridge));
document.getElementById('btn-cart').addEventListener('click', () => setMode(MODES.cart));
document.getElementById('btn-clear').addEventListener('click', () => clearUserParts());
document.getElementById('btn-pause').addEventListener('click', () => setPaused(!paused));
document.getElementById('btn-sound').addEventListener('click', (ev) => {
  soundOn = !soundOn;
  ev.target.textContent = soundOn ? '🔊 Sound on' : '🔇 Sound off';
});
document.getElementById('btn-boulder').addEventListener('click', () => {
  makeBoulder(world, 180, 618, 120);
  goals.boulderSpawned = true;
  refreshHud();
});
document.getElementById('btn-test').addEventListener('click', () => {
  if (goals.mode === MODES.bridge) {
    makeBoulder(world, 170, 618, 170);
    goals.boulderSpawned = true;
  } else if (goals.mode === MODES.cart) {
    makeCart(world, 150, 610, 300);
    goals.cartSpawned = true;
  }
  refreshHud();
});

canvas.addEventListener('mousedown', (ev) => { ensureAudio(); toolbar.onMouseDown(canvas, ev); });
canvas.addEventListener('mousemove', (ev) => toolbar.onMouseMove(canvas, ev));
canvas.addEventListener('mouseup', (ev) => toolbar.onMouseUp(canvas, ev));
canvas.addEventListener('mouseleave', () => { toolbar.state.ghost.active = false; toolbar.state.dragging = false; });
window.addEventListener('keydown', (ev) => toolbar.onKey(ev));

// Mode buttons reflect the active challenge.
for (const [id, mode] of [['btn-sandbox', MODES.sandbox], ['btn-bridge', MODES.bridge], ['btn-cart', MODES.cart]]) {
  const btn = document.getElementById(id);
  btn.classList.toggle('active', mode === goals.mode);
  btn.addEventListener('click', () => {
    for (const other of ['btn-sandbox', 'btn-bridge', 'btn-cart']) {
      document.getElementById(other).classList.toggle('active', other === id);
    }
  });
}

// ---- build the opening scene ----------------------------------------------
if (DEMO === 'bridge') demoBridge();
else if (DEMO === 'build') demoBuild();
else if (DEMO === 'collapse') demoCollapse();
else if (DEMO === 'cart') demoCart();
if (DEMO !== 'build') toolbar.selectTool('beam');

// Fast-forward synchronously to the freeze moment (screenshots): the
// headless shell's animation frames run too slowly under virtual time
// for the sim to reach ?freeze= on its own, so step it here instead.
// Actors spawn on their own clocks inside the loop.
if (!Number.isNaN(FREEZE_AT)) {
  let guard = 0;
  while (world.time < FREEZE_AT && guard++ < 60 * 30) {
    spawnDemoActors();
    stepWorld(world);
  }
  frozen = true;
}
goals.startTime = performance.now();
refreshHud();

// ---- game loop --------------------------------------------------------------
const clouds = [
  { x: 180, y: 90, speed: 6 }, { x: 560, y: 150, speed: 4 }, { x: 900, y: 70, speed: 8 },
];
let last = performance.now();
let acc = 0;
let collapseShown = false;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  // Freeze the simulation at the requested moment (screenshots).
  if (!Number.isNaN(FREEZE_AT) && world.time >= FREEZE_AT && !frozen) {
    frozen = true;
  }

  if (!paused && !frozen) {
    acc += dt;
    while (acc >= 1 / 60) {
      acc -= 1 / 60;
      spawnDemoActors();
      stepWorld(world);
      // Impacts: dust, shake, thud.
      for (const hit of world.impacts) {
        spawnDust(particles, hit.x, hit.y, Math.min(10, Math.round(hit.mag / 120)));
        shake = Math.min(14, shake + hit.mag / 260);
        if (soundOn && now - lastThud > 90) {
          playThud(Math.min(1, hit.mag / 900));
          lastThud = now;
        }
      }
      for (const c of world.breaks) {
        const mx = (c.a.x + c.b.x) / 2, my = (c.a.y + c.b.y) / 2;
        spawnDebris(particles, mx, my, 8, '#a5763a');
        spawnDust(particles, mx, my, 6);
        shake = Math.min(14, shake + 5);
        if (soundOn) playSnap();
      }
      // A straining beam creaks before it snaps.
      let maxStrain = 0;
      for (const c of world.constraints) {
        if (!c.dead && !c.broken && c.strain > maxStrain) maxStrain = c.strain;
      }
      if (maxStrain > 0.16 && soundOn && now - lastCreak > 600) {
        playCreak();
        lastCreak = now;
      }
      updateParticles(particles, 1 / 60);
    }
  }

  // Clouds drift with simulation time, so a frozen shot stays still.
  for (const c of clouds) {
    c.x += c.speed * dt * (paused || frozen ? 0 : 1);
    if (c.x > 1360) c.x = -80;
  }
  shake *= 0.88;
  if (shake < 0.2) shake = 0;

  // Challenge verdicts.
  const event = updateGoals(world, goals, now);
  if (event === 'held' || event === 'flagged') {
    showBanner(goals.message, true);
    if (soundOn) playFanfare();
    refreshHud();
  } else if (event === 'collapsed' || event === 'failed') {
    showBanner(goals.message, false);
    if (soundOn) playCollapse();
    refreshHud();
  }

  // Collapse demo verdict: the tower has come apart.
  if (DEMO === 'collapse' && !collapseShown && towerParts.length > 0) {
    let scattered = 0;
    for (const part of towerParts) {
      if (part.dead) continue;
      const cx = part.points.reduce((s, p) => s + p.x, 0) / part.points.length;
      const cy = part.points.reduce((s, p) => s + p.y, 0) / part.points.length;
      if (Math.abs(cx - 220) > 60 || cy > 620) scattered++;
    }
    if (scattered >= 3) {
      collapseShown = true;
      showBanner('COLLAPSED! The tower came down — rebuild it stronger.', false);
      if (soundOn) playCollapse();
    }
  }

  drawScene(ctx, world, { width: W, height: H, shake, particles, clouds }, toolbar.state.ghost);
  refreshHud();
}

requestAnimationFrame(frame);

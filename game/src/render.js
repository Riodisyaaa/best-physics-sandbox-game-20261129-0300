// Tumbleworks — render.js
// Everything the eye sees: sky, hills, terrain, materials with weight,
// stress colour on straining beams, dust, cracks and screen shake.
// Canvas 2D only; all art is drawn in code, no image files.

export function makeParticles() {
  return [];
}

export function spawnDust(particles, x, y, n, spread = 60) {
  for (let i = 0; i < n; i++) {
    particles.push({
      x: x + (Math.random() - 0.5) * 14,
      y: y + (Math.random() - 0.5) * 8,
      vx: (Math.random() - 0.5) * spread,
      vy: -Math.random() * 70 - 10,
      life: 0.7 + Math.random() * 0.5,
      age: 0,
      size: 3 + Math.random() * 6,
    });
  }
}

export function spawnDebris(particles, x, y, n, color) {
  for (let i = 0; i < n; i++) {
    particles.push({
      x, y,
      vx: (Math.random() - 0.5) * 260,
      vy: -Math.random() * 200 - 40,
      life: 0.5 + Math.random() * 0.4,
      age: 0,
      size: 2 + Math.random() * 4,
      color,
    });
  }
}

export function updateParticles(particles, dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.age += dt;
    if (p.age >= p.life) { particles.splice(i, 1); continue; }
    p.vy += 320 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.y > 800) { p.y = 800; p.vy = 0; p.vx *= 0.9; }
  }
}

// ---- materials -----------------------------------------------------------

function woodColor(strain) {
  // Healthy wood is warm amber; a straining beam flushes red.
  const s = Math.min(1, Math.max(0, strain / 0.2));
  const r = Math.round(176 + s * 79);
  const g = Math.round(124 - s * 70);
  const b = Math.round(62 - s * 30);
  return `rgb(${r},${g},${b})`;
}

function drawBeam(ctx, a, b, thick, strain, mat) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const color = mat === 'plank' ? woodColor(strain * 0.8) : woodColor(strain);
  ctx.strokeStyle = color;
  ctx.lineWidth = thick;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  // Grain: a darker line along the beam's middle.
  ctx.strokeStyle = 'rgba(90,55,20,0.45)';
  ctx.lineWidth = Math.max(1, thick * 0.18);
  ctx.beginPath();
  ctx.moveTo(a.x + nx * thick * 0.12, a.y + ny * thick * 0.12);
  ctx.lineTo(b.x + nx * thick * 0.12, b.y + ny * thick * 0.12);
  ctx.stroke();
  // Stress cracks: short cross ticks where the strain is high.
  if (strain > 0.12) {
    ctx.strokeStyle = 'rgba(40,15,5,0.8)';
    ctx.lineWidth = 1.5;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    ctx.beginPath();
    ctx.moveTo(mx - nx * thick * 0.4, my - ny * thick * 0.4);
    ctx.lineTo(mx + nx * thick * 0.4, my + ny * thick * 0.4);
    ctx.stroke();
  }
  // Joint bolts at the ends.
  ctx.fillStyle = '#5d3a17';
  for (const p of [a, b]) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(2.5, thick * 0.32), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSteel(ctx, a, b, thick, mat) {
  ctx.strokeStyle = mat === 'brace' ? '#7d8ea3' : '#5b6b7f';
  ctx.lineWidth = thick;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y - thick * 0.2);
  ctx.lineTo(b.x, b.y - thick * 0.2);
  ctx.stroke();
}

function drawRope(ctx, pts) {
  ctx.strokeStyle = '#a9803e';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    const mx = (pts[i - 1].x + pts[i].x) / 2;
    const my = (pts[i - 1].y + pts[i].y) / 2;
    ctx.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y, mx, my);
  }
  ctx.stroke();
}

function drawCirclePart(ctx, p, kind, radius) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  if (kind === 'boulder') {
    ctx.fillStyle = '#8d9299';
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5c6167';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Cracks and speckles so the spin reads.
    ctx.strokeStyle = '#6e737a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-radius * 0.5, -radius * 0.2);
    ctx.lineTo(0, radius * 0.3);
    ctx.lineTo(radius * 0.4, -radius * 0.4);
    ctx.stroke();
    ctx.fillStyle = '#6e737a';
    ctx.beginPath();
    ctx.arc(radius * 0.45, radius * 0.45, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-radius * 0.5, radius * 0.4, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'wheel') {
    ctx.fillStyle = '#2e3138';
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#454a54';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = '#c8ccd4';
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * (radius - 3), Math.sin(a) * (radius - 3));
      ctx.stroke();
    }
    ctx.fillStyle = '#e8b23a';
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Ball: a glossy toy ball.
    ctx.fillStyle = '#e2574c';
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#a83a32';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, radius - 4, -0.6, 0.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -radius + 3);
    ctx.lineTo(0, radius - 3);
    ctx.stroke();
  }
  ctx.restore();
}

// ---- scene ---------------------------------------------------------------

const SKY_TOP = '#7ec8f7';
const SKY_BOTTOM = '#dceffb';

export function drawScene(ctx, world, view, ghost) {
  const { width, height } = view;
  // Screen shake: offset the whole world by a decaying random vector.
  const sh = view.shake;
  const ox = sh > 0.2 ? (Math.random() - 0.5) * sh : 0;
  const oy = sh > 0.2 ? (Math.random() - 0.5) * sh : 0;
  ctx.save();
  ctx.translate(ox, oy);

  // Sky.
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, SKY_TOP);
  sky.addColorStop(1, SKY_BOTTOM);
  ctx.fillStyle = sky;
  ctx.fillRect(-20, -20, width + 40, height + 40);

  // Sun + drifting clouds.
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath();
  ctx.arc(1080, 110, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const c of view.clouds) {
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 52, 18, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x + 34, c.y + 6, 38, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Far hills.
  ctx.fillStyle = '#a8d08d';
  ctx.beginPath();
  ctx.moveTo(0, 640);
  ctx.quadraticCurveTo(220, 520, 430, 640);
  ctx.quadraticCurveTo(640, 700, 850, 640);
  ctx.quadraticCurveTo(1080, 530, 1280, 640);
  ctx.lineTo(1280, 800);
  ctx.lineTo(0, 800);
  ctx.closePath();
  ctx.fill();

  // Terrain: grass-topped cliffs, the pit between them.
  drawTerrain(ctx);

  // Flag on the far cliff.
  drawFlag(ctx, 1150, 640);

  // Parts, grouped so ropes draw as curves.
  const ropeParts = [];
  for (const part of world.parts) {
    if (part.dead) continue;
    if (part.kind === 'rope') { ropeParts.push(part); continue; }
    for (const c of part.constraints) {
      if (c.dead || c.broken) continue;
      if (c.mat === 'wood' || c.mat === 'plank') drawBeam(ctx, c.a, c.b, c.thick, c.strain, c.mat);
      else drawSteel(ctx, c.a, c.b, c.thick, c.mat);
    }
    for (const p of part.points) {
      if (p.dead) continue;
      if (p.kind === 'ball') drawCirclePart(ctx, p, 'ball', part.radius ?? 16);
      else if (p.kind === 'wheel') drawCirclePart(ctx, p, 'wheel', part.radius ?? 18);
      else if (p.kind === 'boulder') drawCirclePart(ctx, p, 'boulder', part.radius ?? 22);
      else if (p.kind === 'anchor') {
        ctx.fillStyle = '#3a3f47';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#e8b23a';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    // Cart body: a little wooden tray over the chassis.
    if (part.kind === 'cart') {
      const [w1, w2, c1, c2] = part.points;
      ctx.strokeStyle = '#b5762f';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(c1.x - 8, c1.y - 6);
      ctx.lineTo(c2.x + 8, c2.y - 6);
      ctx.stroke();
    }
  }
  for (const part of ropeParts) drawRope(ctx, part.points);

  // Broken-constraint stubs: a snapped beam leaves two short ends.
  for (const c of world.constraints) {
    if (!c.broken || c.dead) continue;
    if (c.mat !== 'wood' && c.mat !== 'plank') continue;
    const mx = (c.a.x + c.b.x) / 2, my = (c.a.y + c.b.y) / 2;
    ctx.strokeStyle = '#8a5a28';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(c.a.x, c.a.y);
    ctx.lineTo(c.a.x + (mx - c.a.x) * 0.25, c.a.y + (my - c.a.y) * 0.25);
    ctx.moveTo(c.b.x, c.b.y);
    ctx.lineTo(c.b.x + (mx - c.b.x) * 0.25, c.b.y + (my - c.b.y) * 0.25);
    ctx.stroke();
  }

  // Dust and debris.
  for (const p of view.particles) {
    const t = 1 - p.age / p.life;
    ctx.fillStyle = p.color ?? `rgba(190,160,110,${(0.55 * t).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (1 + (1 - t) * 0.8), 0, Math.PI * 2);
    ctx.fill();
  }

  // Ghost preview while dragging a beam/plank/rope.
  if (ghost && ghost.active) {
    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = 'rgba(40,90,160,0.9)';
    ctx.lineWidth = ghost.thick ?? 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ghost.x1, ghost.y1);
    ctx.lineTo(ghost.x2, ghost.y2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(40,90,160,0.9)';
    ctx.beginPath();
    ctx.arc(ghost.x2, ghost.y2, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

function drawTerrain(ctx) {
  // Pit walls and floors.
  ctx.fillStyle = '#8a6b46';
  ctx.fillRect(430, 640, 420, 160); // pit interior (below the gap)
  ctx.fillStyle = '#6b4f30';
  ctx.fillRect(430, 640, 12, 160);
  ctx.fillRect(838, 640, 12, 160);
  // Ground slabs.
  ctx.fillStyle = '#9c7a4e';
  ctx.fillRect(0, 640, 430, 160);
  ctx.fillRect(850, 640, 430, 160);
  // Grass tops.
  ctx.fillStyle = '#5da24a';
  ctx.fillRect(0, 632, 430, 12);
  ctx.fillRect(850, 632, 430, 12);
  ctx.fillStyle = '#79c25f';
  ctx.fillRect(0, 632, 430, 4);
  ctx.fillRect(850, 632, 430, 4);
  // Pit floor grass tufts + spikes hint (decorative, not deadly).
  ctx.fillStyle = '#4c8a3d';
  for (let x = 450; x < 840; x += 34) {
    ctx.beginPath();
    ctx.moveTo(x, 800);
    ctx.lineTo(x + 8, 782);
    ctx.lineTo(x + 16, 800);
    ctx.fill();
  }
  // Danger stripes on the cliff edges.
  ctx.fillStyle = '#e8b23a';
  ctx.fillRect(418, 632, 12, 8);
  ctx.fillRect(850, 632, 12, 8);
}

function drawFlag(ctx, x, groundY) {
  ctx.strokeStyle = '#3a3f47';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x, groundY);
  ctx.lineTo(x, groundY - 84);
  ctx.stroke();
  ctx.fillStyle = '#e2574c';
  ctx.beginPath();
  ctx.moveTo(x, groundY - 84);
  ctx.lineTo(x + 34, groundY - 72);
  ctx.lineTo(x, groundY - 60);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e8b23a';
  ctx.beginPath();
  ctx.arc(x, groundY - 84, 4, 0, Math.PI * 2);
  ctx.fill();
}

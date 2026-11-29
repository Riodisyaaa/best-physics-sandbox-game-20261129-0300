// Tumbleworks — toolbar.js
// The build/spawn toolbar: tool selection, mouse placement with snapping
// and weld-preview, drag-to-place beams, click-to-place parts, grab and
// erase. Keyboard shortcuts mirror the buttons.

import {
  erasePartAt, findWeld, makeBall, makeBeam, makeBlock, makeBoulder,
  makeCart, makePin, makePlank, makeRope, makeWheel, snap,
} from './parts.js';
import { playClick } from './audio.js';

export const TOOLS = [
  { id: 'beam', label: 'Beam', key: '1', drag: true, hint: 'Drag to place a wooden beam' },
  { id: 'plank', label: 'Plank', key: '2', drag: true, hint: 'Drag to place a wide plank' },
  { id: 'block', label: 'Block', key: '3', hint: 'Click to drop a steel block' },
  { id: 'wheel', label: 'Wheel', key: '4', hint: 'Click to place a rolling wheel' },
  { id: 'ball', label: 'Ball', key: '5', hint: 'Click to drop a bouncy ball' },
  { id: 'rope', label: 'Rope', key: '6', drag: true, hint: 'Drag to string a rope' },
  { id: 'pin', label: 'Pin', key: '7', hint: 'Click a joint to pin it in place' },
  { id: 'boulder', label: 'Boulder', key: '8', hint: 'Click to spawn the test boulder' },
  { id: 'cart', label: 'Cart', key: '9', hint: 'Click to spawn a wheeled cart' },
  { id: 'grab', label: 'Grab', key: '0', hint: 'Drag parts around with the mouse' },
  { id: 'erase', label: 'Erase', key: 'x', hint: 'Click a part to remove it' },
];

export function createToolbar(world, hooks) {
  const state = {
    tool: 'beam',
    dragging: false,
    startX: 0, startY: 0,
    ghost: { active: false, x1: 0, y1: 0, x2: 0, y2: 0, thick: 7 },
    grabbed: null,
    mouseX: 0, mouseY: 0,
  };

  function selectTool(id) {
    const tool = TOOLS.find((t) => t.id === id);
    if (!tool) return;
    state.tool = id;
    state.dragging = false;
    state.ghost.active = false;
    state.grabbed = null;
    hooks.onTool(tool);
    playClick();
  }

  function canvasPos(canvas, ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - rect.left) * (canvas.width / rect.width),
      y: (ev.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  function placeClick(x, y) {
    let part = null;
    if (state.tool === 'block') part = makeBlock(world, snap(x), snap(y));
    else if (state.tool === 'wheel') part = makeWheel(world, x, y);
    else if (state.tool === 'ball') part = makeBall(world, x, y);
    else if (state.tool === 'pin') part = makePin(world, x, y);
    else if (state.tool === 'boulder') {
      part = makeBoulder(world, x, y, 0);
      hooks.onBoulderSpawned();
    } else if (state.tool === 'cart') {
      part = makeCart(world, x, y, 0);
      hooks.onCartSpawned();
    } else if (state.tool === 'erase') {
      const gone = erasePartAt(world, x, y);
      if (gone) hooks.onErase(gone);
      return;
    }
    if (part) {
      hooks.onPlace(part);
      playClick();
    }
  }

  function onMouseDown(canvas, ev) {
    const { x, y } = canvasPos(canvas, ev);
    state.mouseX = x; state.mouseY = y;
    const tool = TOOLS.find((t) => t.id === state.tool);
    if (tool.drag) {
      state.dragging = true;
      const w = findWeld(world, x, y);
      state.startX = w ? w.x : snap(x);
      state.startY = w ? w.y : snap(y);
      state.ghost.active = true;
      state.ghost.x1 = state.startX;
      state.ghost.y1 = state.startY;
      state.ghost.x2 = x;
      state.ghost.y2 = y;
      state.ghost.thick = state.tool === 'plank' ? 12 : state.tool === 'rope' ? 3 : 7;
    } else if (state.tool === 'grab') {
      let best = null, bestD = 30;
      for (const p of world.points) {
        if (p.dead || p.inv === 0) continue;
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bestD) { best = p; bestD = d; }
      }
      state.grabbed = best;
    } else {
      placeClick(x, y);
    }
  }

  function onMouseMove(canvas, ev) {
    const { x, y } = canvasPos(canvas, ev);
    state.mouseX = x; state.mouseY = y;
    if (state.dragging) {
      const w = findWeld(world, x, y);
      state.ghost.x2 = w ? w.x : snap(x);
      state.ghost.y2 = w ? w.y : snap(y);
    } else if (state.grabbed) {
      state.grabbed.x = x;
      state.grabbed.y = y;
      state.grabbed.px = x;
      state.grabbed.py = y;
    }
  }

  function onMouseUp(canvas, ev) {
    const { x, y } = canvasPos(canvas, ev);
    if (state.dragging) {
      state.dragging = false;
      state.ghost.active = false;
      const len = Math.hypot(x - state.startX, y - state.startY);
      if (len < 20) return; // a tap is not a beam
      let part = null;
      if (state.tool === 'beam') part = makeBeam(world, state.startX, state.startY, x, y);
      else if (state.tool === 'plank') part = makePlank(world, state.startX, state.startY, x, y);
      else if (state.tool === 'rope') part = makeRope(world, state.startX, state.startY, x, y);
      if (part) {
        hooks.onPlace(part);
        playClick();
      }
    }
    state.grabbed = null;
  }

  function onKey(ev) {
    if (ev.target && (ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA')) return;
    const tool = TOOLS.find((t) => t.key === ev.key.toLowerCase());
    if (tool) { selectTool(tool.id); return; }
    if (ev.key === ' ') { ev.preventDefault(); hooks.onTogglePause(); }
    else if (ev.key === 'c' || ev.key === 'C') hooks.onClear();
    else if (ev.key === 'r' || ev.key === 'R') hooks.onReset();
  }

  return { state, selectTool, onMouseDown, onMouseMove, onMouseUp, onKey };
}

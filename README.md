# Tumbleworks — Bridge & Boulder

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Riodisyaaa/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Riodisyaaa/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

A 2D physics sandbox game for the [best physics sandbox game bounty](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300). Build with beams, planks, blocks, wheels, balls, ropes and pins on a custom verlet physics engine — then test what you built.

## Play

Open `game/index.html` in desktop Chrome (or serve `game/` with any static HTTP server). No network requests, no libraries: plain Canvas 2D + vanilla JS.

- **Build toolbar** (left): Beam, Plank, Block, Wheel, Ball, Rope, Pin, Boulder, Cart, Grab, Erase. Drag to place beams/planks/ropes; click to place the rest. Endpoints snap to a grid and weld to nearby joints, so structures join predictably.
- **Challenges** (top): **Bridge Gap** — span the pit and roll the boulder across (fewer parts = bigger score); **Cart to Flag** — bridge the gap and drive a wheeled cart to the red flag; or **Sandbox** free play.
- **Feel**: beams sag, strain red, creak, then snap; hard impacts kick up dust and shake the screen; sounds are synthesised with WebAudio.
- **Keys**: `1–9` tools, `Space` pause, `C` clear, `R` reset.

## Staged scenes (the screenshots in `screenshots/`)

- `game/index.html?demo=collapse&freeze=1.0` — tower mid-collapse (cover)
- `game/index.html?demo=bridge&freeze=3.0` — bridge held, boulder at the flag
- `game/index.html?demo=build&freeze=1.0` — construction in progress
- `game/index.html?demo=cart&freeze=2.6` — cart rolling over the bridge

## Layout

- `game/src/physics.js` — verlet engine (points, constraints, collisions)
- `game/src/parts.js` — part factories (beam, plank, block, wheel, ball, rope, pin, boulder, cart)
- `game/src/toolbar.js` — tool selection and mouse placement
- `game/src/render.js` — canvas drawing, materials, dust, shake
- `game/src/goals.js` — challenges, verdicts and scoring
- `game/src/audio.js` — synthesised WebAudio sounds
- `game/src/main.js` — game loop, HUD, demo scenes
- `main.ts` — hands the entry in (copies `game/` + `screenshots/`, writes `dossier.json`)

## License

MIT — see [LICENSE](LICENSE).

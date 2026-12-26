# Royal Game of Ur

Play live at **[royal-game-ur.com](https://royal-game-ur.com)**.

An interactive web app and Progressive Web App (PWA) for playing and exploring the ancient Mesopotamian **Royal Game of Ur** (c. 2600 BCE), inspired by British Museum board **BM 120834** excavated by Sir Leonard Woolley and deciphered by Dr. Irving Finkel.

## Features

- **Three Play Modes**
  - **vs Computer**: Three AI levels (`Novice`, `Strategist`, and `Master` powered by 2-ply expectiminimax with transposition caching), plus optional move hints, side selection (Shell Ivory or Lapis Lazuli), and first-turn options.
  - **Pass & Play**: Local two-player mode with customizable names and optional automatic board flipping between turns.
  - **Online Multiplayer (Cloudflare Durable Objects)**: Quick Match queue (`Matchmaker` DO) and private rooms (`GameRoom` DO, one isolated SQLite-backed Durable Object per room) with 6-character codes, 1-tap shareable invite links (`?room=CODE`), cryptographic dice rolls, WebSocket Hibernation, 2-minute disconnect seat reservation with session rejoin, resign/rematch support, and quick reactions.
- **Historical Rulesets & Custom Builder**
  - **Irving Finkel (Standard)** — 7 pieces, 4 dice (`0` skips), exact exit, rosettes grant safety + extra turn.
  - **Quick Match (5-Piece)** — Streamlined Finkel rules for brisk matches.
  - **R. C. Bell (Classic)** — 6 pieces, 3 dice (`0` counts as `4`), flexible exit.
  - **James Masters (Tactical)** — 7 pieces, 3 dice (`0` counts as `4`), exact exit, rosettes grant safety without extra turns.
  - **Custom Ruleset** — Mix and match piece count, dice count, zero-promotion, exit strictness, and rosette rules alongside a live exact binomial probability chart.
- **Interactive Tutorial & Archaeology Exhibition**
  - 6 guided hands-on lessons covering the 14-square path, entering, rosette extra turns, capturing in the shared central lane, defending the central rosette, and bearing off.
  - Curated History & Lore view with discovery timeline, BM 120834 materials inspector, Royal Cemetery tomb index, Babylonian bird pieces, and an interactive omen tablet reader.
- **Tactile Polish, Accessibility & Offline PWA**
  - Custom SVG board inlays, 5-pip counters, animated tetrahedral dice, synthesized Web Audio SFX (zero external audio files), last-move trails, auto-saved local matches, and local match statistics.
  - Native `<dialog>` modals, keyboard shortcuts (`Space` to roll, `1–7` to play a legal move, `Z` to undo), optional tap-to-preview confirmation on touchscreens, and installable offline PWA support.

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) 20 or later

### Installation & Local Development

```bash
# Install dependencies
npm install

# Fast frontend dev server (AI & Pass & Play)
npm run dev

# Full-stack local Cloudflare Worker + Durable Objects (includes Online Multiplayer)
npm run dev:worker
```

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Run Vite frontend dev server with HMR |
| `npm run dev:worker` | Build frontend and run local Cloudflare Worker + Durable Objects (`wrangler dev`) |
| `npm run lint` | Run strict TypeScript typechecking (`tsc --noEmit`) |
| `npm test` | Run Vitest unit tests (rulesets, engine, AI, multiplayer room logic) |
| `npm run build` | Build frontend bundle into `dist/client` |
| `npm run deploy` | Build and deploy Worker, Durable Objects, and Static Assets to Cloudflare |
| `npm run preview` | Build and publish a Cloudflare Workers Preview |
| `npm run cf-typegen` | Regenerate `worker-configuration.d.ts` from `wrangler.jsonc` |
| `npm run clean` | Remove the `dist/` build directory |

### Deploy to Cloudflare Workers

This repository includes [wrangler.jsonc](wrangler.jsonc) configured for Worker **`royal-game-ur`** with custom domain **`royal-game-ur.com`**, **Cloudflare Workers Static Assets**, and **SQLite-backed Durable Objects** (`GameRoom` and `Matchmaker`), which run on the Workers Free plan within free tier limits.

In Cloudflare Workers Builds, use:

- **Project name:** `royal-game-ur`
- **Build command:** `npm run build`
- **Deploy command:** `npx wrangler deploy`
- **Preview command:** `npx wrangler preview`

## Tech Stack

- **Frontend**: React 19, TypeScript (strict), Tailwind CSS v4, Lucide icons, Vite 8, `vite-plugin-pwa`
- **Backend / Edge**: Cloudflare Workers, Durable Objects (SQLite storage + WebSocket Hibernation API), shared TypeScript game engine
- **Testing**: Vitest

## Project Structure

```text
├── public/                 # Static PWA icons & optimized WebP exhibition/table images
├── worker/
│   ├── index.ts            # Cloudflare Worker router + GameRoom & Matchmaker Durable Objects
│   ├── roomLogic.ts        # Shared authoritative multiplayer room state transitions
│   └── __tests__/          # Room state machine unit tests
├── src/
│   ├── components/         # Board, Dice, Play, Online, Tutorial, History, Rules, Stats, ModalDialog
│   ├── game/               # Shared pure TypeScript engine, rulesets, AI, audio, storage, lore, tutorials
│   └── hooks/              # useLocalGame, useMultiplayer, useOnlineStatus, usePWAInstall
├── wrangler.jsonc          # Cloudflare Workers, Static Assets, and Durable Objects config
└── vite.config.ts          # Vite + PWA build config (outputs client to dist/client)
```

## License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.

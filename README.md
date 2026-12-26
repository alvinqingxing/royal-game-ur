# Royal Game of Ur

An interactive web app and Progressive Web App (PWA) for playing and exploring the ancient Mesopotamian **Royal Game of Ur** (c. 2600 BCE), inspired by British Museum board **BM 120834** excavated by Sir Leonard Woolley and deciphered by Dr. Irving Finkel.

## Features

- **Three Play Modes**
  - **vs Computer**: Three AI levels (`Novice`, `Strategist`, and `Master` powered by 2-ply expectiminimax with transposition caching), plus optional move hints, side selection (Shell Ivory or Lapis Lazuli), and first-turn options.
  - **Pass & Play**: Local two-player mode with customizable names and optional automatic board flipping between turns.
  - **Online Multiplayer**: Quick Match queue and private rooms with 6-character codes, 1-tap shareable invite links (`?room=CODE`), server-verified cryptographic dice rolls, transient-disconnect seat reservation with session rejoin, forfeit/rematch support, and quick reactions (WebRTC DataChannel with WebSocket fallback).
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

# Start the development server (Express + WebSocket + Vite middleware)
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Run development server with Vite HMR and WebSocket multiplayer on port `3000` (or `PORT`) |
| `npm run lint` | Run strict TypeScript typechecking (`tsc --noEmit`) |
| `npm test` | Run Vitest unit and WebSocket server integration tests |
| `npm run build` | Build client bundle into `dist/client` and server bundle into `dist/server.js` |
| `NODE_ENV=production npm start` | Serve the production build and WebSocket server |
| `npm run clean` | Remove the `dist/` build directory |

### Environment Variables

See [.env.example](.env.example). No API keys are required; only an optional `PORT` variable (defaults to `3000`) is used by the server.

## Tech Stack

- **Frontend**: React 19, TypeScript (strict), Tailwind CSS v4, Lucide icons, Vite 8, `vite-plugin-pwa`
- **Backend**: Node.js, Express, `ws` (WebSockets), shared TypeScript game engine
- **Testing**: Vitest

## Project Structure

```text
├── public/               # Static PWA icons & optimized WebP exhibition/table images
├── server.ts             # Express static/API server + authoritative WebSocket multiplayer server
├── src/
│   ├── components/       # Board, Dice, Play, Online, Tutorial, History, Rules, Stats, ModalDialog
│   ├── game/             # Shared pure TypeScript engine, rulesets, AI, audio, storage, lore, tutorials
│   ├── hooks/            # useLocalGame, useMultiplayer, useOnlineStatus, usePWAInstall
│   └── __tests__/        # WebSocket multiplayer integration tests
└── vite.config.ts        # Vite + PWA build config (outputs client to dist/client)
```

## License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.

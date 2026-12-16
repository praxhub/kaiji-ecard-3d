# Kaiji E-Card 3D

A faithful Three.js 3D board & card game adaptation of **E-Card** from *Kaiji: Ultimate Survivor*, supporting **2-player local multiplayer** via both **Pass-and-Play (single screen)** and **Local LAN Room (2 devices / 2 tabs)**.

## Features

- **Exact Anime E-Card Rules**
  - **Asymmetric 5-card decks**: Emperor side (`1× Emperor` + `4× Citizen`) vs. Slave side (`1× Slave` + `4× Citizen`).
  - **Conquering hierarchy**: `Emperor > Citizen`, `Citizen > Slave`, `Slave > Emperor`, and `Citizen vs Citizen` draws (discarded, advance to next turn up to Turn 5).
  - **Alternating placement order**: Emperor places face-down (`SET`) first on odd turns (1, 3, 5); Slave places face-down (`SET`) first on even turns (2, 4), followed by simultaneous `OPEN!` reveal.
  - **12-round match structure**: 4 sets of 3 rounds with automatic Emperor/Slave side swaps after Rounds 3, 6, and 9.
  - **1× / 5× Yen Wagering**: Slave sets the round stake (`¥100,000`–`¥1,000,000` or fixed `¥200,000` option). Emperor wins `1×`; Slave upset wins `5×` (with crimson debt tracking so all 12 rounds complete).
- **Dual Local Multiplayer Modes**
  - **Pass & Play (1 Screen)**: Privacy handoff curtains between players, automatic seat camera switching, hand shuffling (`S`), and a shared reveal gate before `OPEN`.
  - **Local LAN Room (2 Devices / 2 Tabs)**: Authoritative Node.js + WebSocket server with 4-character room codes, shareable LAN URLs, `sessionStorage` reconnect tokens, and strict server-side hidden-card redaction until `OPEN`.
- **Three.js 3D Tabletop, Animated Underground Chamber & Story Mode**
  - **6-Beat 3D Animated Prologue**: Tells the Starside Hotel E-Card backstory with stylized 3D **Kaiji** and **Tonegawa** figures, an animated 30mm needle stakes prop, orbiting E-Card monoliths, and camera choreography (`Story Intro` / `Skip Intro`).
  - **Animated Chamber Background**: Tiled obsidian floor, rotating floor energy rings, neon-lit columns, overhead chandelier rig with spotlight cone, rotating Teiai diamond crests, drifting ghost cards, rising embers, and 3D `ざわ…` glyphs with tension scaling.
  - **In-Match Character Dialogue & Audio**: Mood-reactive SVG portraits, typewriter character lines, synchronized 3D character poses, and procedural Web Audio SFX (`SoundEngine`), with full keyboard controls (`1`–`5`, `S`, `Enter`, `Space`) and `prefers-reduced-motion` support.

## Getting Started

### Prerequisites

- Node.js 20+ and npm

### Install & Run in Development

```bash
npm install
npm run dev
```

This starts both the Vite dev server (port `5173`, `--host` enabled for LAN play) and the WebSocket room server (port `3001`).

### Production Build & Start

```bash
npm run build
npm start
```

Serves both the built frontend and WebSocket room server on port `3000` (configurable via `PORT`).

### Scripts

- `npm run dev` — Start Vite dev server and LAN WebSocket server together
- `npm run build` — Build frontend (`dist/`) and server (`dist-server/`)
- `npm start` — Run production server
- `npm test` — Run Vitest engine, server protocol, and story test suites
- `npm run typecheck` — Run strict TypeScript typechecking (`tsc --noEmit`)

## Project Structure

- `src/engine/` — Pure deterministic E-Card rules and match state machine (`ECardEngine`)
- `src/server/` — Authoritative HTTP + WebSocket LAN room server (`roomServer.ts`)
- `src/network/` — Browser WebSocket client (`LanClient.ts`)
- `src/scene/` — Three.js table, procedural card textures, character rigs, story cutscene layer, and animated background environment
- `src/story/` — 6-beat prologue script and match-reactive dialogue generator
- `src/ui/` — HUD controller, character portraits, story cutscene bar, and native modal dialogs
- `src/audio/` — Procedural Web Audio sound effects and voice blips

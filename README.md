# Yıkım — The Art of Destruction

Yıkım is a cinematic, local-first rigid-body physics studio for Windows. Build fictional miniature structures, apply physical tools, fracture materials, and study the resulting debris in slow motion.

![Yıkım default industrial studio](docs/screenshots/varsayilan-windows.png)

## What it includes

- Rapier 3D WebAssembly with a fixed 60 Hz simulation step, interpolation, CCD, sleeping bodies, contacts, impulses, springs, and breakable bonds.
- Three.js WebGL2 rendering with PBR materials, HDRI reflections, ACES tone mapping, soft shadows, GTAO, depth of field, procedural environments, and a noise-based dust shader.
- Seven material profiles for concrete, brick, wood, metal, glass, stone, and ceramic. Each profile controls appearance, friction, restitution, density, fracture threshold, debris tint, and audio response.
- Deterministic convex-cell fracture for fictional sandbox objects. Large fragments become independent rigid bodies. Small debris is instanced and dust is GPU-rendered.
- Selection, grab, push, drop, impact, wind, gravity, delete, and build tools.
- Build mode with grid and surface snapping, transform controls, duplication, alignment, material switching, and Rapier joint links.
- Eight interactive scenarios and nine ready-made structures.
- Orbit, free, fixed, cinematic, and debris-follow cameras, plus a bounded visual replay buffer and snapshots.
- Local JSON scene saves, import/export, autosave drafts, PNG capture, Turkish and English UI, quality profiles, local procedural audio, and a Windows system tray menu.

## Download

The current Windows x64 release is in [`Release/`](Release/).

- [`Yikim.exe`](Release/Yikim.exe) — portable executable
- [`Yikim-Setup.exe`](Release/Yikim-Setup.exe) — NSIS installer
- [`Yikim.ico`](Release/Yikim.ico) — multiresolution application icon

Windows 11, Microsoft Edge WebView2 Runtime, and a WebGL2-capable GPU are required. The package is unsigned, so Windows SmartScreen may show the standard warning for an unsigned local build.

## Controls

| Input | Action |
| --- | --- |
| Space | Start or pause simulation |
| F11 | Toggle fullscreen |
| H | Hide or show interface |
| R | Reset camera |
| F | Focus selected object |
| W A S D / Q E | Free-camera movement |
| Ctrl+S | Save scene |
| Ctrl+Z | Undo supported build action |
| Ctrl+D | Duplicate selection |
| Delete | Remove selection |
| Right drag / wheel | Orbit / zoom |

## Development

Prerequisites are Node.js, npm, Rust with the `stable-x86_64-pc-windows-msvc` toolchain, Microsoft C++ Build Tools, Windows SDK, and WebView2.

```powershell
npm ci
npm run build
npm run tauri -- dev
```

Create a production build and copy the executable, installer, and icon into `Release/`:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-release.ps1
```

Create the real Windows desktop shortcut using the Windows Known Folder API:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/New-DesktopShortcut.ps1 -Launch
```

The project keeps the renderer, physics, materials, fracture, particles, audio, camera, storage, and UI layers separate. See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/PHYSICS_ENGINE.md`](docs/PHYSICS_ENGINE.md), [`docs/FRACTURE_SYSTEM.md`](docs/FRACTURE_SYSTEM.md), and [`docs/RENDERING_ENGINE.md`](docs/RENDERING_ENGINE.md).

## Validation

The release was validated with TypeScript and Vite builds, a Rust release build, NSIS packaging, browser integration checks, Windows desktop launch, scene save/load, JSON round-trip, PNG capture, fullscreen, gravity, impact fracture, and a Rapier benchmark.

The 180-body physics benchmark measured 3.44 ms per physics step on the development machine. This is a physics-only measurement. It does not promise a universal 60 FPS result at every resolution or hardware configuration.

Known scope limits are documented in [`docs/FINAL_REPORT.md`](docs/FINAL_REPORT.md). Video export and full deterministic rewind are intentionally outside the current release.

## Assets and license

The application code is released under the MIT License. Third-party textures and HDRI assets are CC0 where documented. Asset sources and package licenses are listed in [`ASSET_LICENSES.md`](ASSET_LICENSES.md).

The project is a fictional entertainment sandbox. It is not an engineering solver and does not model real structures, structural failure analysis, explosives, weapons, people, or animals.

## Screenshots

| Default studio | Impact and debris | Build mode |
| --- | --- | --- |
| ![Default](docs/screenshots/varsayilan-windows.png) | ![Impact](docs/screenshots/darbe.png) | ![Build](docs/screenshots/insa.png) |

## Status

Version 1.0.0 is a local Windows release. The repository contains the source code, bundled runtime assets, generated icon, release executable, installer, verification scripts, and technical documentation.

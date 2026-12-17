# Vodka GTX Launcher

[![GitHub Release](https://img.shields.io/github/v/release/Cxncer/vodka-gtx?display_name=tag&label=release)](https://github.com/Cxncer/vodka-gtx/releases)
[![Version](https://img.shields.io/badge/version-v0.1.0-blue)](https://github.com/Cxncer/vodka-gtx)
[![Tauri](https://img.shields.io/badge/Tauri-2.0-FFC131?logo=tauri&logoColor=white)](https://tauri.app/)
[![Rust](https://img.shields.io/badge/Rust-backend-000000?logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-frontend-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![GPU](https://img.shields.io/badge/GPU-GTX%201080%20Ti%20(Pascal)-76B900?logo=nvidia&logoColor=white)](https://github.com/Cxncer/vodka-gtx)

A lightweight launcher forked from `vodka-nomesh`, tailored for **NVIDIA GTX (Pascal)** GPUs. Built on the launcher architecture of `skuza-oss/vodka` v0.7.6 and `cgz12345/vodka-legacy` v0.8.5.

## Features & Safety

- Lives independently in `vodka-gtx/` — leaves `vodka-v0.7.6/`, `vodka-legacy/`, game binaries, and existing `launcher-config.json` untouched.
- Defaults to `vodka.exe.smooth2` (customizable via **Browse…** / **Use default**).
- Forces Frame Generation **Off** (`LARP_FRAME_GENERATION=off`).
- Hides and disables unsupported RTX/DLSS options (DLSS, MVFG, Ultrawide, Ray Reconstruction, Neural Rendering, Frame Warp). **FSR** remains available as the default.
- Never writes `launcher-config.json` on startup—saves only when you change a setting.
- Read-only update check: queries GitHub Releases metadata and opens the release page without downloading or overwriting files.

## Resolved Runtime Paths

| Path | Environment Variable | Value |
| --- | --- | --- |
| Working folder | *(process cwd)* | Runtime folder |
| Data & saves | `LARP_DATA_DIR` | `<runtime>\data` |
| Shader cache | `LARP_CACHE_DIR` | `<runtime>\cache` |
| Shader replacements | `LARP_SHADER_REPLACE` | Saved `shaderReplace` folder, or `<runtime>\shader-replace` |
| SDL3 | `LARP_SDL_PATH` | Runtime folder (if `SDL3.dll` is present) |
| Key bindings | `LARP_MNK_BINDINGS` | Saved `bindings` file, or `<gameDir>\bindings.ini` |
| FSR runtime | `LARP_FSR_PATH` | `<runtime>\fsr` |

> Launch aborts cleanly if `D3D12\D3D12Core.dll` is missing beside the target exe or if the `shader-replace` folder does not exist. Old saved `dataDir` / `cacheDir` values are ignored.

## GTX 1080 Ti Tuning

Only set values are injected into the child process; unset toggles are cleared from the child environment to prevent shell leaks.

| UI Toggle | Environment Variable | Values |
| --- | --- | --- |
| Mesh scoped barriers | `LARP_MESH_SCOPED_BARRIERS` | unset, `1`, `0` |
| Ambient probe grid | `LARP_AMBIENT_PROBE_GRID` | unset, `80x45`, `48x27`, `64x36`, `96x54` |
| Ambient fast resolve | `LARP_AMBIENT_FAST_RESOLVE` | unset, `1`, `0` |
| Ambient AO taps | `LARP_AMBIENT_AO_TAPS` | unset, `4`, `6`, `8`, `12`, `16` |
| Skip shadow mesh | `LARP_SKIP_SHADOW_MESH` | unset, `1`, `far`, `keep=1`, `keep=2`, `keep=4` |
| Topology quads | `LARP_TOPOLOGY_QUADS` | unset, `1`, `0` |
| Alias share | `LARP_ALIAS_SHARE` | unset, `1`, `0` |

## Config & Updates

- **Config compatibility:** Reads and preserves the v0.7.6 `launcher-config.json` structure and unknown fields, stores launcher-specific settings under `gtx`, and drops obsolete NoMesh keys on save.
- **Update check:** Queries `GET /repos/Cxncer/vodka-gtx/releases/latest` (repo editable in the UI) and shows an **Open release page** button when a newer version is available.

## Credits

- **SKUZA** — original VODKA creator
- **cgz12345** — NoMesh work (`vodka-legacy`)
- **Cxncer** — Vodka GTX

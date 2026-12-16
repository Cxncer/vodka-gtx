# Vodka GTX Launcher

A small Tauri 2 desktop launcher for Vodka GTX on a GTX 1080 Ti. It follows the
launcher architecture of `skuza-oss/vodka` v0.7.6: a Tauri backend that reads
`launcher-config.json`, builds the game command and environment, spawns the
game, and streams output to a TypeScript frontend.

## Location and safety

Everything lives in `vodka-gtx/`. The reference checkout `vodka-v0.7.6/`,
`vodka-legacy/`, the game binaries and existing `launcher-config.json` are not
modified.

- `vodka.exe.smooth2` is the default target.
- Frame Generation is always Off for Play (`LARP_FRAME_GENERATION=off`).
- DLSS, MVFG / multi-frame generation, Ultrawide, Ray Reconstruction, Neural
  Rendering and Frame Warp are hidden and forced off.
- FSR upscaling stays available.
- The launcher never writes `launcher-config.json` on startup. It saves only
  after you change a setting.
- The update check only reads GitHub release metadata and opens the release
  page. It never downloads or replaces files.

## Run

Build the frontend and run the Tauri app (needs Node.js, Rust and WebView2):

```bash
cd launcher
npm install
npm run build
npm test
npm run tauri build
```

During development, `npm run tauri dev` starts Vite and the app. Set
`VODKA_GTX_CONFIG_DIR` to choose the folder that holds `launcher-config.json`.
By default the launcher reads `launcher-config.json` beside its own executable.

## Default target and override

The launcher finds the game executable in this order:

1. Explicit override picked with **Browse…** (`gtx.explicitCore = true`).
2. A saved non-legacy executable (for example `vodka.exe.smooth` or a custom name).
3. `vodka.exe.smooth2` in the saved runtime folder (`gtx.runtimeDir`), the saved
   executable's folder, the launcher folder, the current folder or the game folder.
4. `vodka.exe` / `larp.exe` as a fallback.

**Use default** removes the override and goes back to `vodka.exe.smooth2` in the
same runtime folder. It does not clear that folder.

## Runtime folder and paths

The launcher can run an exe inside the full runtime folder (for example
`vodka-nomesh-v0.8.5-win64\vodka.exe`) or a lone exe copy in another folder
(for example `vodka-gtx\launcher\vodka.exe`). The runtime folder is the folder
that has `SDL3.dll` and `shader-replace`. It is detected as `gtx.runtimeDir`,
then the target exe folder, then the parent of the saved `shaderReplace`
folder. Data, cache, shader replacements, FSR, SDL3 and the working folder all
come from that runtime folder, so saves and caches never scatter into the
launcher or cargo build folder.

Direct3D 12 loads `D3D12\D3D12Core.dll` relative to the executable, not the
working folder. A lone exe copy needs that folder next to it. The launcher
checks for it and stops with a clear message instead of failing with
`0x887E0003`.

| Path | Environment variable | Value |
| --- | --- | --- |
| Working folder | (process current directory) | runtime folder |
| Data and saves | `LARP_DATA_DIR` | `<runtime>\data` (always) |
| Shader and pipeline cache | `LARP_CACHE_DIR` | `<runtime>\cache` (always) |
| Shader replacements | `LARP_SHADER_REPLACE` | saved `shaderReplace` if it is a folder, else `<runtime>\shader-replace` |
| SDL3 | `LARP_SDL_PATH` | runtime folder when it holds `SDL3.dll` |
| Key bindings | `LARP_MNK_BINDINGS` | saved `bindings` if the file exists, else `<gameDir>\bindings.ini` |
| FSR runtime | `LARP_FSR_PATH` | `<runtime>\fsr` |

Old saved `dataDir` and `cacheDir` values are ignored. Play stops with an error
when `D3D12\D3D12Core.dll` is not beside the target exe, when there is no
`shader-replace` folder, or when a saved `shaderReplace` folder does not exist.
The Game target card shows the resolved paths before you press Play.

## GTX 1080 Ti tuning

The tuning card writes these variables into the child process only when they
have a value:

| UI toggle | Environment variable | Values |
| --- | --- | --- |
| Mesh scoped barriers | `LARP_MESH_SCOPED_BARRIERS` | unset, `1`, `0` |
| Ambient probe grid | `LARP_AMBIENT_PROBE_GRID` | unset, `80x45`, `48x27`, `64x36`, `96x54` |
| Ambient fast resolve | `LARP_AMBIENT_FAST_RESOLVE` | unset, `1`, `0` |
| Ambient AO taps | `LARP_AMBIENT_AO_TAPS` | unset, `4`, `6`, `8`, `12`, `16` |
| Skip shadow mesh | `LARP_SKIP_SHADOW_MESH` | unset, `1`, `far`, `keep=1`, `keep=2`, `keep=4` |
| Topology quads | `LARP_TOPOLOGY_QUADS` | unset, `1`, `0` |
| Alias share | `LARP_ALIAS_SHARE` | unset, `1`, `0` |

Unset toggles are removed from the child environment, so a value from a shell
cannot leak into the launch.

## Config compatibility

The launcher reads and preserves the v0.7.6 `launcher-config.json` shape
(`paths`, `launch`, `theme`, `language`, `rememberWindowState`) and unknown
fields. It adds a `gtx` block for its own settings. Obsolete NoMesh keys
(`nomesh`, `useNoMesh`, `meshMode`, ...) are ignored on load and removed the
next time you save.

## Update check

The default repository is `Cxncer/vodka-gtx`. Change it in the Updates card if
the repository moves. The check uses `GET /repos/{owner}/{repo}/releases/latest`
on `api.github.com` and compares versions. A newer release shows a note and an
**Open release page** button. Nothing is installed automatically.

## Credits

- **SKUZA** — original VODKA creator
- **cgz12345** — NoMesh work (Vodka Legacy)
- **Cxncer** — Vodka GTX

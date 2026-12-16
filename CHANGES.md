# Changes against v0.7.6 reference

This is a new, self-contained launcher folder. No file in `vodka-v0.7.6/`,
`vodka-legacy/`, or the game folder is edited. To undo the whole change,
delete `vodka-gtx/`.

## Reference patterns reused from `vodka-v0.7.6/launcher`

- Tauri 2 backend with `tauri-plugin-dialog`, capabilities file and `build.rs`.
- `launcher-config.json` shape (`paths`, `launch`, `theme`, `language`,
  `rememberWindowState`) with camelCase serde names and unknown-field tolerance.
- Play command shape: `run <game_exe> --execute --console <profile> [budgets] -- [-skipToIIS]`.
- `LARP_GAME_DIR`, `LARP_CACHE_DIR`, `LARP_DATA_DIR`, `LARP_SHADER_REPLACE`,
  `LARP_MNK_BINDINGS`, `LARP_FSR_PATH` and inherited `LARP_*` cleanup (no env leaks).
- Runtime paths derive from the target executable folder, and the process
  working folder is that same runtime folder.
- Setting `upscaler` through `LARP_UPSCALER` and `upscaler_mode` through the
  numeric `LARP_UPSCALER_SCALE` mapping from v0.7.6 title settings.
- Tauri command/event pattern (`invoke`, `listen`, `emit`) for process output.
- Icons copied from `vodka-v0.7.6/launcher/src-tauri/icons/`.

## Files created

- `vodka-gtx/PLAN.md` — plan and file summary.
- `vodka-gtx/README.md` — usage, safety, tuning table, credits.
- `vodka-gtx/CHANGES.md` — this file.
- `vodka-gtx/launcher/package.json` — scripts and dependencies.
- `vodka-gtx/launcher/tsconfig.json` — TypeScript config.
- `vodka-gtx/launcher/index.html` — app shell.
- `vodka-gtx/launcher/src/gtx.ts` — pure rules: GTX env catalog and validation,
  feature hiding list, FSR choices, executable name check, update version
  compare, credits, config types.
- `vodka-gtx/launcher/src/main.ts` — launcher UI and IPC wiring.
- `vodka-gtx/launcher/src/styles.css` — styles.
- `vodka-gtx/launcher/tests/gtx.test.mjs` — Node tests for pure rules.
- `vodka-gtx/launcher/src-tauri/Cargo.toml` — backend crate.
- `vodka-gtx/launcher/src-tauri/build.rs` — Tauri build hook.
- `vodka-gtx/launcher/src-tauri/tauri.conf.json` — window config.
- `vodka-gtx/launcher/src-tauri/capabilities/main.json` — dialog permission.
- `vodka-gtx/launcher/src-tauri/icons/icon.ico`, `icon.png` — copied from v0.7.6.
- `vodka-gtx/launcher/src-tauri/src/main.rs` — Tauri commands and state.
- `vodka-gtx/launcher/src-tauri/src/config.rs` — config load/save, defaults,
  `vodka.exe.smooth2` resolution, explicit override, legacy NoMesh cleanup.
- `vodka-gtx/launcher/src-tauri/src/gtx.rs` — env validation, Play command and
  environment builder, managed `LARP_*` list.
- `vodka-gtx/launcher/src-tauri/src/runner.rs` — spawn, stop, log/status events.
- `vodka-gtx/launcher/src-tauri/src/updates.rs` — notify-only GitHub release
  check, URL allow-list, folder opener.

## Requirement mapping

| Requirement | Where |
| --- | --- |
| Default to `vodka.exe.smooth2` | `config.rs` `DEFAULT_CORE_EXE`, `initial`, `resolve_core_path`; `gtx.ts` `DEFAULT_CORE_EXE` |
| Explicit executable override | `gtx.explicitCore` + Browse / Use default in `main.ts`; `resolve_core_path` |
| Frame Generation Off default | `gtx.rs` `LARP_FRAME_GENERATION=off` on every launch; UI badge |
| Seven `LARP_*` toggles in UI and child env | `GTX_ENV_TOGGLES` in `gtx.ts`; `gtx_env_pairs`, `build_play_command` in `gtx.rs` |
| Hide GTX-incompatible options, keep FSR | `HIDDEN_GTX_FEATURES`, `UPSCALER_CHOICES` in `gtx.ts`; `LARP_ULTRAWIDE=0`, no DLSS/MFG env in `gtx.rs` |
| Remove obsolete NoMesh launcher flags | No NoMesh flags exist in the new launcher; `LEGACY_NOMESH_KEYS` + `cleanup_legacy` in `config.rs` |
| Safe GitHub release check | `updates.rs` `check_update` (read-only) + `open_url`; Updates card in `main.ts` |
| Credits | `CREDITS` in `gtx.ts`; Credits card in `main.ts` |
| No touch to binaries/config until verified | Read-only load; save only on user change; update check never writes; all files are new |

## Path and working-folder fix

- `gtx.rs` `runtime_paths`: resolves working folder, data, cache, shader
  replacements, FSR, SDL3 and bindings from the detected runtime folder
  (`gtx.runtimeDir`, exe folder, or parent of saved `shaderReplace`). Data and
  cache always use `<runtime>\data` and `<runtime>\cache`; stale saved paths are
  ignored. `LARP_SDL_PATH` points to the runtime folder. Direct3D 12 needs
  `D3D12\D3D12Core.dll` beside the target exe; the launcher checks it and stops
  with a clear error instead of failing later with `0x887E0003`.
- `build_play_command` sets the process working folder to that runtime folder,
  creates `data` and `cache\shaders` there, and errors when no `shader-replace`
  folder exists.
- `config.rs`: new `gtx.runtimeDir`; `Use default` keeps it; `initial` uses the
  runtime folder's `data`/`cache` instead of the game's asset `data` folder.
- `main.rs`: bootstrap/save return resolved runtime paths for the UI.
- Tests: 17 Rust tests and 9 frontend tests now cover the runtime folder rules.

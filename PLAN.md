# Vodka GTX Launcher — Plan

Reference: `../vodka-v0.7.6/launcher` (Tauri 2 backend, vanilla TypeScript frontend,
`launcher-config.json` format, process spawning and environment handling).
Nothing outside `vodka-gtx/` is modified.

## Goals

1. Default and clearly target `vodka.exe.smooth2`. Keep an explicit executable
   override. Start with Frame Generation Off.
2. Expose the seven `LARP_*` GTX tuning variables in the UI and write enabled
   values into the child process environment.
3. Hide GTX 1080 Ti-incompatible features (DLSS, MVFG / multi-frame generation,
   Ultrawide, Ray Reconstruction, Frame Warp). Keep FSR upscaling available with
   sensible defaults.
4. Do not carry obsolete NoMesh launcher flags. Ignore and drop known legacy
   NoMesh keys when an old config is saved. Keep existing `launcher-config.json`
   fields compatible and preserve unknown fields.
5. Safe GitHub Releases check for Vodka GTX: manual button plus optional
   non-intrusive startup check. It only reads release metadata and opens the
   release page. It never downloads, replaces binaries or rewrites config.
6. Credits in the UI About area: SKUZA (original VODKA creator), cgz12345
   (NoMesh work), Cxncer (Vodka GTX).
7. No write to `launcher-config.json` at startup. The launcher saves only after
   an explicit user change.

## Safety rules

- `vodka.exe.smooth2`, `vodka.exe.smooth`, `vodka.exe` and existing
  `launcher-config.json` are never written by this project.
- Play only spawns the selected executable as a child process.
- The update check never downloads or installs anything.
- The whole launcher lives in a new folder (`vodka-gtx/`) and is reversible by
  deleting that folder.

## File-by-file summary

| File | Purpose |
| --- | --- |
| `vodka-gtx/PLAN.md` | This plan. |
| `vodka-gtx/README.md` | Usage, build steps, safety notes, credits. |
| `vodka-gtx/CHANGES.md` | File-by-file change log against the v0.7.6 reference. |
| `vodka-gtx/launcher/package.json` | Frontend build/test scripts and dependencies. |
| `vodka-gtx/launcher/tsconfig.json` | TypeScript settings. |
| `vodka-gtx/launcher/index.html` | App shell. |
| `vodka-gtx/launcher/src/gtx.ts` | Pure GTX rules: env toggle catalog, validation, feature policy, update compare, credits, types. |
| `vodka-gtx/launcher/src/main.ts` | UI rendering and Tauri IPC calls. |
| `vodka-gtx/launcher/src/styles.css` | Styles. |
| `vodka-gtx/launcher/tests/gtx.test.mjs` | Node tests for the pure GTX rules. |
| `vodka-gtx/launcher/src-tauri/Cargo.toml` | Tauri backend crate. |
| `vodka-gtx/launcher/src-tauri/build.rs` | Tauri build hook. |
| `vodka-gtx/launcher/src-tauri/tauri.conf.json` | Window and app config. |
| `vodka-gtx/launcher/src-tauri/capabilities/main.json` | Tauri dialog/window permissions. |
| `vodka-gtx/launcher/src-tauri/icons/*` | Copied icons from v0.7.6. |
| `vodka-gtx/launcher/src-tauri/src/main.rs` | Tauri commands, startup, state. |
| `vodka-gtx/launcher/src-tauri/src/config.rs` | `launcher-config.json` load/save, defaults, `vodka.exe.smooth2` resolution, legacy cleanup. |
| `vodka-gtx/launcher/src-tauri/src/gtx.rs` | GTX env catalog/validation and Play command builder (args + env). |
| `vodka-gtx/launcher/src-tauri/src/runner.rs` | Child process spawn, output events, stop. |
| `vodka-gtx/launcher/src-tauri/src/updates.rs` | Notify-only GitHub Releases check and URL opener. |

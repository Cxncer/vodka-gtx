#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod config;
mod gtx;
mod runner;
mod runtimes;
mod settings;
mod specs;
mod updates;

use std::{
    path::{Path, PathBuf},
    time::{Duration, Instant},
};

use serde::Serialize;
use tauri::{AppHandle, Manager, State};

use config::Config;
use runner::{PrepareRunner, Runner};

#[derive(Clone)]
struct Launcher {
    base: PathBuf,
    runner: Runner,
    prepare: PrepareRunner,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct TargetStatus {
    path: String,
    exists: bool,
    is_default: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct RuntimeInfo {
    root: String,
    data_dir: String,
    cache_dir: String,
    shader_replace: Option<String>,
    runtimes_dir: String,
    sdl_dir: String,
    fsr_dir: String,
    d3d12_dir: String,
    bindings: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SaveResult {
    target: TargetStatus,
    runtime: RuntimeInfo,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Bootstrap {
    config: Config,
    config_path: String,
    version: String,
    default_core_exe: String,
    target: TargetStatus,
    runtime: RuntimeInfo,
    platform: String,
    notice: Option<String>,
}

type Reply<T> = std::result::Result<T, String>;

fn reply<T>(result: anyhow::Result<T>) -> Reply<T> {
    result.map_err(|error| format!("{error:#}"))
}

fn base_dir() -> PathBuf {
    if let Some(dir) = std::env::var_os("VODKA_GTX_CONFIG_DIR").filter(|value| !value.is_empty()) {
        return PathBuf::from(dir);
    }
    std::env::current_exe()
        .ok()
        .and_then(|exe| exe.parent().map(Path::to_path_buf))
        .unwrap_or_else(|| PathBuf::from("."))
}

/// Load launcher-config.json read-only. On a parse error, fall back to
/// defaults in memory without touching the file.
fn load_config(base: &Path) -> (Config, Option<String>) {
    let path = config::config_path(base);
    if !path.is_file() {
        return (config::initial(base), None);
    }
    match config::load(base) {
        Ok(Some(mut loaded)) => {
            config::cleanup_legacy(&mut loaded);
            (loaded, None)
        }
        Ok(None) => (config::initial(base), None),
        Err(error) => (
            config::initial(base),
            Some(format!(
                "Could not read launcher-config.json ({error:#}). Using defaults; the file was not changed."
            )),
        ),
    }
}

/// Resolve the executable and build the Play command with the current config.
fn play_command(config: &mut Config, base: &Path) -> anyhow::Result<std::process::Command> {
    normalize_runtime_dir(config, base);
    let exe = config::resolve_core_exe(config, base)?;
    gtx::build_play_command(config, &exe, base)
}

fn target_status(config: &Config, base: &Path) -> TargetStatus {
    let status = config::target_status(config, base);
    TargetStatus {
        path: status.path.display().to_string(),
        exists: status.exists,
        is_default: status.is_default,
    }
}

/// Point `gtx.runtimeDir` at the detected runtime folder (the folder with
/// SDL3.dll and shader-replace). This corrects a lone exe copy in the launcher
/// folder. It only changes memory on startup; it is saved to disk only after
/// the user changes a setting.
fn normalize_runtime_dir(config: &mut Config, base: &Path) {
    let target = config::resolve_core_path(config, base);
    let root = gtx::runtime_root(config, &target, base);
    if config.gtx.runtime_dir != root {
        config.gtx.runtime_dir = root;
    }
}

fn runtime_info(config: &Config, base: &Path) -> RuntimeInfo {
    let exe = config::resolve_core_path(config, base);
    let paths = gtx::runtime_paths(config, &exe, base);
    RuntimeInfo {
        root: paths.root.display().to_string(),
        data_dir: paths.data_dir.display().to_string(),
        cache_dir: paths.cache_dir.display().to_string(),
        shader_replace: paths.shader_replace.map(|path| path.display().to_string()),
        runtimes_dir: paths.runtimes_dir.display().to_string(),
        sdl_dir: paths.sdl_dir.display().to_string(),
        fsr_dir: paths.fsr_dir.display().to_string(),
        d3d12_dir: paths.d3d12_dir.display().to_string(),
        bindings: paths.bindings.map(|path| path.display().to_string()),
    }
}

#[tauri::command]
fn bootstrap(state: State<'_, Launcher>) -> Bootstrap {
    let (mut config, notice) = load_config(&state.base);
    normalize_runtime_dir(&mut config, &state.base);
    let target = target_status(&config, &state.base);
    let runtime = runtime_info(&config, &state.base);
    Bootstrap {
        config,
        config_path: config::config_path(&state.base).display().to_string(),
        version: updates::CURRENT_VERSION.to_owned(),
        default_core_exe: config::DEFAULT_CORE_EXE.to_owned(),
        target,
        runtime,
        platform: std::env::consts::OS.to_owned(),
        notice,
    }
}

#[tauri::command]
fn save_config(state: State<'_, Launcher>, mut config: Config) -> Reply<SaveResult> {
    reply((|| {
        normalize_runtime_dir(&mut config, &state.base);
        config.save(&state.base)?;
        let target = target_status(&config, &state.base);
        let runtime = runtime_info(&config, &state.base);
        Ok(SaveResult { target, runtime })
    })())
}

#[tauri::command]
fn check_path(key: String, path: String) -> Reply<()> {
    reply(config::check_path(&key, Path::new(&path)))
}

#[tauri::command]
fn start_game(app: AppHandle, state: State<'_, Launcher>, mut config: Config) -> Reply<()> {
    reply((|| {
        if state.prepare.busy() {
            anyhow::bail!("Locked while preparing shaders.");
        }
        let command = play_command(&mut config, &state.base)?;
        state.runner.start(app, command)
    })())
}

/// Stop any running game process, wait for it to exit, then start a fresh one
/// with the current Launch Command overrides.
#[tauri::command]
fn relaunch_game(app: AppHandle, state: State<'_, Launcher>, mut config: Config) -> Reply<()> {
    reply((|| {
        if state.prepare.busy() {
            anyhow::bail!("Locked while preparing shaders.");
        }
        let command = play_command(&mut config, &state.base)?;
        if state.runner.busy() {
            state.runner.stop()?;
            let deadline = Instant::now() + Duration::from_secs(10);
            while state.runner.busy() && Instant::now() < deadline {
                std::thread::sleep(Duration::from_millis(80));
            }
            if state.runner.busy() {
                anyhow::bail!("The running game did not stop in time.");
            }
        }
        state.runner.start(app, command)
    })())
}

#[tauri::command]
fn stop_game(state: State<'_, Launcher>) -> Reply<()> {
    reply(state.runner.stop())
}

#[tauri::command]
fn start_prepare_shaders(
    app: AppHandle,
    state: State<'_, Launcher>,
    mut config: Config,
) -> Reply<()> {
    reply((|| {
        normalize_runtime_dir(&mut config, &state.base);
        let exe = config::resolve_core_exe(&config, &state.base)?;
        let command = gtx::build_prepare_command(&config, &exe, &state.base)?;
        state.prepare.start(app, command)
    })())
}

#[tauri::command]
fn cancel_prepare_shaders(state: State<'_, Launcher>) -> Reply<()> {
    reply(state.prepare.stop())
}

/// Resolved folder that holds `D3D12`, `sdl3` and `fsr` (custom or `<runtime>\runtimes`).
fn runtimes_dir_for(config: &Config, base: &Path) -> PathBuf {
    let exe = config::resolve_core_path(config, base);
    gtx::runtimes_root(config, &exe, base)
}

/// Read the local Windows, CPU, GPU, RAM and storage specs.
#[tauri::command]
async fn read_specs() -> Reply<specs::SystemSpecs> {
    tauri::async_runtime::spawn_blocking(|| reply(Ok(specs::detect())))
        .await
        .map_err(|error| error.to_string())?
}

/// Read-only audit of the 3 GTX runtimes. It never writes config or files.
#[tauri::command]
fn audit_runtimes(state: State<'_, Launcher>, config: Config) -> Reply<runtimes::RuntimeAudit> {
    reply(Ok(runtimes::audit(&runtimes_dir_for(&config, &state.base))))
}

#[tauri::command]
async fn download_runtimes(
    app: AppHandle,
    state: State<'_, Launcher>,
    config: Config,
) -> Reply<runtimes::RuntimeAudit> {
    let dir = runtimes_dir_for(&config, &state.base);
    tauri::async_runtime::spawn_blocking(move || reply(runtimes::download_all(&app, &dir)))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn download_runtime(
    app: AppHandle,
    state: State<'_, Launcher>,
    config: Config,
    id: String,
    force: bool,
) -> Reply<runtimes::RuntimeAudit> {
    let dir = runtimes_dir_for(&config, &state.base);
    tauri::async_runtime::spawn_blocking(move || {
        reply(runtimes::download_one(&app, &dir, &id, force))
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn import_runtime(
    app: AppHandle,
    state: State<'_, Launcher>,
    config: Config,
    id: String,
    files: Vec<String>,
) -> Reply<runtimes::RuntimeAudit> {
    let dir = runtimes_dir_for(&config, &state.base);
    let files: Vec<PathBuf> = files.into_iter().map(PathBuf::from).collect();
    tauri::async_runtime::spawn_blocking(move || reply(runtimes::import(&app, &dir, &id, &files)))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
fn open_runtime_folder(
    state: State<'_, Launcher>,
    config: Config,
    id: Option<String>,
) -> Reply<()> {
    reply((|| {
        let runtimes_dir = runtimes_dir_for(&config, &state.base);
        let dir = match id.as_deref() {
            Some(id) => runtimes_dir.join(runtimes::package(id)?.folder),
            None => runtimes_dir,
        };
        std::fs::create_dir_all(&dir)?;
        updates::open_folder(&dir)
    })())
}

#[tauri::command]
async fn check_update(repo: Option<String>) -> Reply<updates::UpdateInfo> {
    let repo = repo
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| config::DEFAULT_UPDATE_REPO.to_owned());
    tauri::async_runtime::spawn_blocking(move || reply(updates::check_update(repo.trim())))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
fn open_url(url: String) -> Reply<()> {
    reply(updates::open_url(&url))
}

#[tauri::command]
fn open_folder(path: String) -> Reply<()> {
    reply(updates::open_folder(Path::new(&path)))
}

/// Resolved `<data>\7952987A\settings.ini` path for the current config.
fn settings_path_for(state: &State<'_, Launcher>) -> PathBuf {
    let (mut config, _) = load_config(&state.base);
    normalize_runtime_dir(&mut config, &state.base);
    let exe = config::resolve_core_path(&config, &state.base);
    let paths = gtx::runtime_paths(&config, &exe, &state.base);
    settings::settings_path(&paths.data_dir)
}

#[tauri::command]
fn read_game_settings(state: State<'_, Launcher>) -> Reply<settings::GameSettings> {
    reply(settings::read_at(&settings_path_for(&state)))
}

/// Write one [picture] or [untested] key into settings.ini. LARP_* environment
/// variables are not injected for these keys, so F10 stays live.
#[tauri::command]
fn write_game_setting(
    state: State<'_, Launcher>,
    key: String,
    value: String,
) -> Reply<settings::GameSettings> {
    reply(settings::write_at(&settings_path_for(&state), &key, &value))
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                // Apply the cropped dog icon explicitly so the window/taskbar icon
                // matches the rebuilt executable icon.
                if let Some(icon) = app.default_window_icon() {
                    let _ = window.set_icon(icon.clone());
                }
            }
            app.manage(Launcher {
                base: base_dir(),
                runner: Runner::default(),
                prepare: PrepareRunner::default(),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            bootstrap,
            save_config,
            check_path,
            start_game,
            relaunch_game,
            stop_game,
            start_prepare_shaders,
            cancel_prepare_shaders,
            read_specs,
            audit_runtimes,
            download_runtimes,
            download_runtime,
            import_runtime,
            open_runtime_folder,
            check_update,
            open_url,
            open_folder,
            read_game_settings,
            write_game_setting,
        ])
        .run(tauri::generate_context!())
        .expect("Vodka GTX launcher failed to start");
}

use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
};

use anyhow::{Context, Result, bail, ensure};

use crate::config::{Config, GAME_EXE, GtxEnv};

/// LARP_* variables the launcher owns. Inherited values are cleared so an old
/// shell variable cannot leak into this launch. Other LARP_* variables pass
/// through as user overrides.
pub const MANAGED_LARP_ENV_KEYS: &[&str] = &[
    "LARP_LOG",
    "LARP_GAME_DIR",
    "LARP_CACHE_DIR",
    "LARP_SHADER_REPLACE",
    "LARP_DATA_DIR",
    "LARP_DLSS_PATH",
    "LARP_FSR_PATH",
    "LARP_XESS_PATH",
    "LARP_STREAMLINE_DIR",
    "LARP_SDL_PATH",
    "LARP_MNK_BINDINGS",
    "LARP_OVERLAY_THEME",
    "LARP_XESS_FG",
    "LARP_MFG_UNLOCKER",
    "LARP_DLSS_PRESET",
    "LARP_DLSS_INT8",
    "LARP_DLSS_INT8_DIR",
    "LARP_OWNED",
    "LARP_RT",
    "LARP_SUBRENDER_WORKERS",
    "LARP_LAZY_PIPELINES",
    "LARP_PERF_OVERLAY",
    "LARP_HIDE_PIPELINE_BANNER",
    "LARP_GAME_LANGUAGE",
    "LARP_ULTRAWIDE",
    "LARP_MODS_DIR",
    "LARP_NO_MODS",
    "LARP_NO_TEARING",
    "LARP_VSYNC",
    "LARP_ASYNC_COMPUTE",
    "LARP_WEATHER_FIX",
    "LARP_RAIN_FIX",
    "LARP_DS_TRIGGERS",
    "LARP_DS_HAPTICS",
    "LARP_DS_TRIGGER_STRENGTH",
    "LARP_DS_LIGHTBAR",
    "LARP_MIP_BIAS",
    "LARP_KEPT_MIPS_MB",
    "LARP_DSTORAGE_CACHE_GB",
    "LARP_UPSCALER",
    "LARP_UPSCALER_SCALE",
    "LARP_FRAME_GENERATION",
    "LARP_FRAME_GENERATOR",
    // settings.ini / F10 options: never lock them with environment variables.
    "LARP_RESOLUTION",
    "LARP_DISPLAY_MODE",
    "LARP_HDR",
    "LARP_HDR_PAPER_WHITE",
    "LARP_FRAME_RATE",
    "LARP_SHARPENING",
    "LARP_SHARPENER",
    "LARP_RR",
    "LARP_TEXTURE_DETAIL",
    "LARP_DEPTH_OF_FIELD",
    "LARP_FIRST_PERSON",
    "LARP_VIGNETTE",
    "LARP_AIM_VIGNETTE",
    "LARP_DARK_EDGES",
    "LARP_HEAT_HAZE",
    "LARP_DRAW_SCALE",
    "LARP_CROWD_DENSITY",
    "LARP_TRAFFIC_DENSITY",
    "LARP_PANEL_SCALE",
    "LARP_FRAME_WARP_MAX_DEG",
    "LARP_REFLEX",
    // GTX 1080 Ti tuning toggles.
    "LARP_MESH_SCOPED_BARRIERS",
    "LARP_AMBIENT_PROBE_GRID",
    "LARP_AMBIENT_FAST_RESOLVE",
    "LARP_AMBIENT_AO_TAPS",
    "LARP_SKIP_SHADOW_MESH",
    "LARP_TOPOLOGY_QUADS",
    "LARP_ALIAS_SHARE",
];

pub fn is_managed_larp_env(upper_name: &str) -> bool {
    MANAGED_LARP_ENV_KEYS.contains(&upper_name)
}

/// Enabled GTX tuning values. Empty strings mean "leave unset".
pub fn gtx_env_pairs(env: &GtxEnv) -> Vec<(&'static str, String)> {
    vec![
        ("LARP_MESH_SCOPED_BARRIERS", env.mesh_scoped_barriers.clone()),
        ("LARP_AMBIENT_PROBE_GRID", env.ambient_probe_grid.clone()),
        ("LARP_AMBIENT_FAST_RESOLVE", env.ambient_fast_resolve.clone()),
        ("LARP_AMBIENT_AO_TAPS", env.ambient_ao_taps.clone()),
        ("LARP_SKIP_SHADOW_MESH", env.skip_shadow_mesh.clone()),
        ("LARP_TOPOLOGY_QUADS", env.topology_quads.clone()),
        ("LARP_ALIAS_SHARE", env.alias_share.clone()),
        ("LARP_ASYNC_COMPUTE", env.async_compute.clone()),
    ]
}

fn is_grid(value: &str) -> bool {
    let Some((w, h)) = value.split_once('x') else {
        return false;
    };
    if w.is_empty() || h.is_empty() || !w.bytes().all(|b| b.is_ascii_digit()) || !h.bytes().all(|b| b.is_ascii_digit()) {
        return false;
    }
    match (w.parse::<u32>(), h.parse::<u32>()) {
        (Ok(w), Ok(h)) => (8..=512).contains(&w) && (8..=512).contains(&h),
        _ => false,
    }
}

fn valid_value(var: &str, value: &str) -> bool {
    if value.is_empty() {
        return true;
    }
    match var {
        "LARP_MESH_SCOPED_BARRIERS"
        | "LARP_AMBIENT_FAST_RESOLVE"
        | "LARP_TOPOLOGY_QUADS"
        | "LARP_ALIAS_SHARE"
        | "LARP_ASYNC_COMPUTE" => value == "0" || value == "1",
        "LARP_AMBIENT_PROBE_GRID" => is_grid(value),
        "LARP_AMBIENT_AO_TAPS" => {
            value.bytes().all(|b| b.is_ascii_digit())
                && value.len() <= 2
                && value.parse::<u32>().is_ok_and(|n| (1..=64).contains(&n))
        }
        "LARP_SKIP_SHADOW_MESH" => {
            value == "1"
                || value == "far"
                || value
                    .strip_prefix("keep=")
                    .is_some_and(|n| !n.is_empty() && n.len() <= 2 && n.bytes().all(|b| b.is_ascii_digit()) && n.parse::<u32>().is_ok_and(|n| n <= 32))
        }
        _ => false,
    }
}

pub fn validate_env(env: &GtxEnv) -> Result<()> {
    for (var, value) in gtx_env_pairs(env) {
        ensure!(
            valid_value(var, &value),
            "{var} has an unsupported value: {value:?}"
        );
    }
    Ok(())
}

#[derive(Clone, Debug)]
pub struct RuntimePaths {
    pub root: PathBuf,
    pub data_dir: PathBuf,
    pub cache_dir: PathBuf,
    pub shader_replace: Option<PathBuf>,
    pub runtimes_dir: PathBuf,
    pub sdl_dir: PathBuf,
    pub fsr_dir: PathBuf,
    pub d3d12_dir: PathBuf,
    pub bindings: Option<PathBuf>,
}

/// True when a folder looks like a full VODKA runtime installation. The
/// launcher's own source folder is not one, even when it holds a copied exe.
fn is_runtime_folder(dir: &Path) -> bool {
    dir.join("shader-replace").is_dir() || dir.join("runtimes").is_dir()
}

/// Folder that supplies data, cache, shader replacements, FSR, SDL3 and the
/// working directory. Prefers `gtx.runtimeDir` when it is a real runtime, then
/// the target exe folder, then the parent of a saved `shaderReplace` folder
/// (for a lone exe copy kept in another folder).
pub fn runtime_root(config: &Config, exe: &Path, base: &Path) -> PathBuf {
    let exe_root = exe
        .parent()
        .filter(|parent| !parent.as_os_str().is_empty())
        .map(Path::to_path_buf)
        .unwrap_or_else(|| base.to_path_buf());
    if !config.gtx.runtime_dir.as_os_str().is_empty()
        && is_runtime_folder(&config.gtx.runtime_dir)
    {
        return config.gtx.runtime_dir.clone();
    }
    if is_runtime_folder(&exe_root) {
        return exe_root;
    }
    if !config.paths.shader_replace.as_os_str().is_empty()
        && let Some(parent) = config
            .paths
            .shader_replace
            .parent()
            .filter(|parent| !parent.as_os_str().is_empty())
        && is_runtime_folder(parent)
    {
        return parent.to_path_buf();
    }
    if !config.gtx.runtime_dir.as_os_str().is_empty() {
        return config.gtx.runtime_dir.clone();
    }
    exe_root
}

/// Folder that holds `D3D12`, `sdl3` and `fsr`. Uses the custom folder when set,
/// and `<runtime root>\runtimes` otherwise.
pub fn runtimes_root(config: &Config, exe: &Path, base: &Path) -> PathBuf {
    if !config.gtx.runtimes_dir.as_os_str().is_empty() {
        return config.gtx.runtimes_dir.clone();
    }
    runtime_root(config, exe, base).join(crate::runtimes::RUNTIMES_DIR)
}

/// Resolve runtime paths from the runtime folder. Saved values win when they
/// are usable; empty or stale values fall back to the runtime folder.
pub fn runtime_paths(config: &Config, exe: &Path, base: &Path) -> RuntimePaths {
    let root = runtime_root(config, exe, base);
    // Data and cache always live in the target executable's folder. This keeps
    // saves and caches next to the runtime and ignores stale paths saved by
    // older builds (for example inside a cargo target folder).
    let data_dir = root.join("data");
    let cache_dir = root.join("cache");
    let shader_replace = if !config.paths.shader_replace.as_os_str().is_empty() {
        config
            .paths
            .shader_replace
            .is_dir()
            .then(|| config.paths.shader_replace.clone())
    } else {
        let beside = root.join("shader-replace");
        beside.is_dir().then_some(beside)
    };
    let runtimes = runtimes_root(config, exe, base);
    let bindings = if !config.paths.bindings.as_os_str().is_empty()
        && config.paths.bindings.is_file()
    {
        Some(config.paths.bindings.clone())
    } else if !config.paths.game_dir.as_os_str().is_empty() {
        let fallback = config.paths.game_dir.join("bindings.ini");
        fallback.is_file().then_some(fallback)
    } else {
        None
    };
    RuntimePaths {
        root,
        data_dir,
        cache_dir,
        shader_replace,
        sdl_dir: runtimes.join("sdl3"),
        fsr_dir: runtimes.join("fsr"),
        d3d12_dir: runtimes.join("D3D12"),
        runtimes_dir: runtimes,
        bindings,
    }
}

/// Parse comma-separated KEY=VALUE overrides from the Launch Command card.
/// Empty segments are skipped and whitespace is trimmed.
pub fn parse_overrides(raw: &str) -> Result<Vec<(String, String)>> {
    let mut entries = Vec::new();
    for segment in raw.split(',') {
        let piece = segment.trim();
        if piece.is_empty() {
            continue;
        }
        let Some((key, value)) = piece.split_once('=') else {
            bail!("Launch Command: malformed entry {piece:?}. Use KEY=VALUE pairs separated by commas.");
        };
        let key = key.trim();
        let value = value.trim();
        let valid_key = !key.is_empty()
            && key
                .chars()
                .next()
                .is_some_and(|ch| ch.is_ascii_alphabetic() || ch == '_')
            && key.chars().all(|ch| ch.is_ascii_alphanumeric() || ch == '_');
        if !valid_key {
            bail!("Launch Command: malformed key {key:?} in {piece:?}. Use letters, digits and underscores.");
        }
        entries.push((key.to_owned(), value.to_owned()));
    }
    Ok(entries)
}

/// Apply the shared Play/Prepare environment to a child command. Active Launch
/// Command overrides are applied last so they win over the toggles.
fn apply_launch_env(command: &mut Command, config: &Config, paths: &RuntimePaths) -> Result<()> {
    command.current_dir(&paths.root);
    for (key, _) in std::env::vars_os() {
        if is_managed_larp_env(&key.to_string_lossy().to_ascii_uppercase()) {
            command.env_remove(key);
        }
    }
    command
        .env("LARP_LOG", "info")
        .env("NO_COLOR", "1")
        .env("LARP_GAME_DIR", &config.paths.game_dir)
        .env("LARP_CACHE_DIR", &paths.cache_dir)
        .env("LARP_DATA_DIR", &paths.data_dir)
        .env("LARP_FSR_PATH", &paths.fsr_dir)
        // Frame Generation stays Off for GTX 1080 Ti pacing stability.
        .env("LARP_FRAME_GENERATION", "off")
        // Ultrawide is hidden and unsupported on this profile.
        .env("LARP_ULTRAWIDE", "0");
    // Upscaler, render scale and resolution stay out of the child environment
    // so settings.ini and the live F10 menu own them.
    if paths.sdl_dir.join("SDL3.dll").is_file() {
        command.env("LARP_SDL_PATH", &paths.sdl_dir);
    }
    if let Some(shader_replace) = &paths.shader_replace {
        command.env("LARP_SHADER_REPLACE", shader_replace);
    }
    if let Some(bindings) = &paths.bindings {
        command.env("LARP_MNK_BINDINGS", bindings);
    }
    // Enabled GTX toggles only. Unset toggles stay absent from the child env.
    for (var, value) in gtx_env_pairs(&config.gtx.env) {
        if value.is_empty() {
            command.env_remove(var);
        } else {
            command.env(var, value);
        }
    }
    // Launch Command overrides win over the toggles and defaults.
    for (key, value) in parse_overrides(&config.gtx.launch_overrides)? {
        command.env(key, value);
    }
    Ok(())
}

fn ensure_runtime_dirs(paths: &RuntimePaths) -> Result<()> {
    fs::create_dir_all(&paths.data_dir)
        .with_context(|| format!("Creating the data folder {}", paths.data_dir.display()))?;
    fs::create_dir_all(paths.cache_dir.join("shaders"))
        .with_context(|| format!("Creating the shader cache folder {}", paths.cache_dir.display()))?;
    Ok(())
}

/// Build the child process command for Prepare Shaders. Pure: does not spawn anything.
pub fn build_prepare_command(config: &Config, exe: &Path, base: &Path) -> Result<Command> {
    config.validate()?;
    ensure!(
        !config.paths.game_dir.as_os_str().is_empty(),
        "Choose the game folder containing {GAME_EXE}."
    );
    ensure!(
        config.paths.game_dir.is_dir(),
        "The game folder was not found: {}.",
        config.paths.game_dir.display()
    );
    let paths = runtime_paths(config, exe, base);
    ensure_runtime_dirs(&paths)?;
    let mut command = Command::new(exe);
    apply_launch_env(&mut command, config, &paths)?;
    command
        .arg("prepare-shaders")
        .arg(&config.paths.game_dir)
        .arg("--pipelines");
    Ok(command)
}

/// Build the child process command for Play. Pure: does not spawn anything.
pub fn build_play_command(config: &Config, exe: &Path, base: &Path) -> Result<Command> {
    config.validate()?;
    ensure!(
        !config.paths.game_dir.as_os_str().is_empty(),
        "Choose the game folder containing {GAME_EXE}."
    );
    let game_exe = config.paths.game_dir.join(GAME_EXE);
    ensure!(
        game_exe.is_file(),
        "Select the folder containing {GAME_EXE}."
    );
    let paths = runtime_paths(config, exe, base);
    if paths.shader_replace.is_none() {
        bail!(
            "Shader replacements folder was not found next to {} or at the saved shader path.",
            exe.display()
        );
    }
    let missing = crate::runtimes::missing_names(&paths.runtimes_dir);
    ensure!(
        missing.is_empty(),
        "Required runtimes are missing: {}. Open the Runtimes tab to download them once.",
        missing.join(", ")
    );
    ensure_runtime_dirs(&paths)?;

    let mut command = Command::new(exe);
    apply_launch_env(&mut command, config, &paths)?;

    command
        .arg("run")
        .arg(&game_exe)
        .arg("--execute")
        .arg("--console")
        .arg(&config.launch.console);
    if let Some(value) = config.launch.stream_budget {
        command.arg("--stream-budget").arg(value.to_string());
    }
    if let Some(value) = config.launch.card_budget {
        command.arg("--card-budget").arg(value.to_string());
    }
    command.arg("--");
    if config.launch.skip_intro {
        command.arg("-skipToIIS");
    }
    Ok(command)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::{Config, DEFAULT_CORE_EXE, GtxEnv, Paths};

    fn touch_runtimes(root: &Path) {
        for (folder, files) in [
            ("D3D12", &["D3D12Core.dll", "LICENSE.txt", "LICENSE-CODE.txt"][..]),
            ("sdl3", &["SDL3.dll", "sdl3-license.txt"][..]),
            (
                "fsr",
                &[
                    "amd_fidelityfx_loader_dx12.dll",
                    "amd_fidelityfx_upscaler_dx12.dll",
                    "amd_fidelityfx_framegeneration_dx12.dll",
                    "LICENSE.md",
                ][..],
            ),
        ] {
            let dir = root.join("runtimes").join(folder);
            fs::create_dir_all(&dir).unwrap();
            for name in files {
                fs::write(dir.join(name), b"").unwrap();
            }
        }
    }

    fn fixture(root: &Path) -> Config {
        let game = root.join("game");
        fs::create_dir_all(&game).unwrap();
        fs::create_dir_all(root.join("shader-replace")).unwrap();
        touch_runtimes(root);
        fs::write(game.join(GAME_EXE), b"").unwrap();
        fs::write(root.join(DEFAULT_CORE_EXE), b"").unwrap();
        fs::write(game.join("bindings.ini"), b"").unwrap();
        Config {
            paths: Paths {
                larp_exe: root.join(DEFAULT_CORE_EXE),
                game_dir: game,
                data_dir: root.join("data"),
                cache_dir: root.join("cache"),
                ..Default::default()
            },
            ..Config::default()
        }
    }

    fn env_of(command: &Command, key: &str) -> Option<String> {
        command
            .get_envs()
            .find(|(name, _)| name.to_string_lossy() == key)
            .and_then(|(_, value)| value.map(|value| value.to_string_lossy().into_owned()))
    }

    fn args_of(command: &Command) -> Vec<String> {
        command
            .get_args()
            .map(|arg| arg.to_string_lossy().into_owned())
            .collect()
    }

    #[test]
    fn default_play_uses_vodka_exe_and_frame_generation_off() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path();
        let config = fixture(root);
        let exe = root.join(DEFAULT_CORE_EXE);
        let command = build_play_command(&config, &exe, root).unwrap();
        assert_eq!(command.get_program(), exe.as_os_str());
        assert_eq!(
            args_of(&command),
            vec![
                "run".to_string(),
                config.paths.game_dir.join(GAME_EXE).to_string_lossy().into_owned(),
                "--execute".into(),
                "--console".into(),
                "series-s".into(),
                "--".into(),
                "-skipToIIS".into(),
            ]
        );
        assert_eq!(env_of(&command, "LARP_FRAME_GENERATION").as_deref(), Some("off"));
        // Upscaler, scale and resolution are settings.ini/F10 options, not env locks.
        assert_eq!(env_of(&command, "LARP_UPSCALER"), None);
        assert_eq!(env_of(&command, "LARP_UPSCALER_SCALE"), None);
        assert_eq!(env_of(&command, "LARP_RESOLUTION"), None);
        assert_eq!(env_of(&command, "LARP_ULTRAWIDE").as_deref(), Some("0"));
        assert_eq!(command.get_current_dir(), Some(root));
        assert_eq!(env_of(&command, "LARP_UPSCALER_SCALE"), None);
        assert_eq!(env_of(&command, "LARP_DLSS_PRESET"), None);
        assert_eq!(env_of(&command, "LARP_MFG_UNLOCKER"), None);
        assert_eq!(env_of(&command, "LARP_LOG").as_deref(), Some("info"));
        assert_eq!(env_of(&command, "NO_COLOR").as_deref(), Some("1"));
        assert_eq!(
            env_of(&command, "LARP_DATA_DIR").as_deref(),
            Some(config.paths.data_dir.to_string_lossy().as_ref())
        );
        assert_eq!(
            env_of(&command, "LARP_SHADER_REPLACE").as_deref(),
            Some(root.join("shader-replace").to_string_lossy().as_ref())
        );
        assert_eq!(
            env_of(&command, "LARP_MNK_BINDINGS").as_deref(),
            Some(config.paths.game_dir.join("bindings.ini").to_string_lossy().as_ref())
        );
    }

    #[test]
    fn runtime_defaults_follow_target_exe_folder_not_launcher_base() {
        let temp = tempfile::tempdir().unwrap();
        let launcher = temp.path().join("vodka-gtx");
        let runtime = temp.path().join("runtime");
        let game = temp.path().join("game");
        fs::create_dir_all(&launcher).unwrap();
        fs::create_dir_all(runtime.join("shader-replace")).unwrap();
        touch_runtimes(&runtime);
        fs::create_dir_all(&game).unwrap();
        fs::write(game.join(GAME_EXE), b"").unwrap();
        fs::write(game.join("bindings.ini"), b"").unwrap();
        let exe = runtime.join(DEFAULT_CORE_EXE);
        fs::write(&exe, b"").unwrap();
        let config = Config {
            paths: Paths {
                game_dir: game.clone(),
                larp_exe: exe.clone(),
                // Stale paths from an older launcher build must not win.
                data_dir: launcher.join("data"),
                cache_dir: launcher.join("cache"),
                ..Default::default()
            },
            ..Config::default()
        };
        let command = build_play_command(&config, &exe, &launcher).unwrap();
        assert_eq!(command.get_program(), exe.as_os_str());
        assert_eq!(command.get_current_dir(), Some(runtime.as_path()));
        assert_eq!(
            env_of(&command, "LARP_DATA_DIR").as_deref(),
            Some(runtime.join("data").to_string_lossy().as_ref())
        );
        assert_eq!(
            env_of(&command, "LARP_CACHE_DIR").as_deref(),
            Some(runtime.join("cache").to_string_lossy().as_ref())
        );
        assert_eq!(
            env_of(&command, "LARP_SHADER_REPLACE").as_deref(),
            Some(runtime.join("shader-replace").to_string_lossy().as_ref())
        );
        assert_eq!(
            env_of(&command, "LARP_MNK_BINDINGS").as_deref(),
            Some(game.join("bindings.ini").to_string_lossy().as_ref())
        );
        assert_eq!(
            env_of(&command, "LARP_FSR_PATH").as_deref(),
            Some(runtime.join("runtimes").join("fsr").to_string_lossy().as_ref())
        );
        assert_eq!(
            env_of(&command, "LARP_SDL_PATH").as_deref(),
            Some(runtime.join("runtimes").join("sdl3").to_string_lossy().as_ref())
        );
        // Nothing was created in the launcher folder.
        assert!(!launcher.join("data").exists());
        assert!(!launcher.join("cache").exists());
        // The runtime keeps its data and cache.
        assert!(runtime.join("data").is_dir());
        assert!(runtime.join("cache").join("shaders").is_dir());
    }

    #[test]
    fn explicit_shader_and_bindings_win_and_missing_shader_folder_fails() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path();
        let mut config = fixture(root);
        let exe = root.join(DEFAULT_CORE_EXE);
        let custom_shaders = root.join("custom-shaders");
        let custom_bindings = root.join("custom.ini");
        fs::create_dir_all(&custom_shaders).unwrap();
        fs::write(&custom_bindings, b"").unwrap();
        config.paths.shader_replace = custom_shaders.clone();
        config.paths.bindings = custom_bindings.clone();
        let command = build_play_command(&config, &exe, root).unwrap();
        assert_eq!(
            env_of(&command, "LARP_SHADER_REPLACE").as_deref(),
            Some(custom_shaders.to_string_lossy().as_ref())
        );
        assert_eq!(
            env_of(&command, "LARP_MNK_BINDINGS").as_deref(),
            Some(custom_bindings.to_string_lossy().as_ref())
        );

        // A stale saved shader path fails instead of silently using something else.
        config.paths.shader_replace = root.join("missing-shaders");
        let error = build_play_command(&config, &exe, root).err().unwrap();
        assert!(error.to_string().contains("Shader replacements"));

        // A stale saved bindings file falls back to the game folder's bindings.ini.
        config.paths.shader_replace = PathBuf::new();
        config.paths.bindings = root.join("missing.ini");
        let command = build_play_command(&config, &exe, root).unwrap();
        assert_eq!(
            env_of(&command, "LARP_MNK_BINDINGS").as_deref(),
            Some(config.paths.game_dir.join("bindings.ini").to_string_lossy().as_ref())
        );

        // No shader-replace folder beside the exe at all is an error.
        fs::remove_dir(root.join("shader-replace")).unwrap();
        let error = build_play_command(&config, &exe, root).err().unwrap();
        assert!(error.to_string().contains("Shader replacements"));
    }

    #[test]
    fn target_folder_without_the_runtimes_is_rejected() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path();
        let config = fixture(root);
        let lone = root.join("lone");
        fs::create_dir_all(&lone).unwrap();
        let exe = lone.join(DEFAULT_CORE_EXE);
        fs::write(&exe, b"").unwrap();
        fs::create_dir_all(lone.join("shader-replace")).unwrap();
        let mut lone_config = config;
        lone_config.paths.larp_exe = exe.clone();
        lone_config.paths.shader_replace = PathBuf::new();
        let error = build_play_command(&lone_config, &exe, root)
            .err()
            .unwrap()
            .to_string();
        assert!(error.contains("Required runtimes are missing"), "{error}");
        assert!(error.contains("Direct3D 12 Agility SDK"), "{error}");
    }

    #[test]
    fn lone_exe_copy_uses_runtime_folder_for_cwd_data_cache_and_sdl() {
        let temp = tempfile::tempdir().unwrap();
        let runtime = temp.path().join("runtime");
        let launcher = temp.path().join("launcher");
        let game = temp.path().join("game");
        fs::create_dir_all(runtime.join("shader-replace")).unwrap();
        touch_runtimes(&runtime);
        fs::create_dir_all(&launcher).unwrap();
        let exe = launcher.join("vodka.exe");
        fs::write(&exe, b"").unwrap();
        fs::create_dir_all(&game).unwrap();
        fs::write(game.join(GAME_EXE), b"").unwrap();
        fs::write(game.join("bindings.ini"), b"").unwrap();
        let config = Config {
            paths: Paths {
                game_dir: game.clone(),
                larp_exe: exe.clone(),
                shader_replace: runtime.join("shader-replace"),
                ..Default::default()
            },
            gtx: crate::config::GtxSettings {
                // Even a stale launcher-folder runtimeDir is corrected.
                runtime_dir: launcher.clone(),
                explicit_core: true,
                ..Default::default()
            },
            ..Config::default()
        };
        let command = build_play_command(&config, &exe, &launcher).unwrap();
        assert_eq!(command.get_program(), exe.as_os_str());
        assert_eq!(command.get_current_dir(), Some(runtime.as_path()));
        assert_eq!(
            env_of(&command, "LARP_DATA_DIR").as_deref(),
            Some(runtime.join("data").to_string_lossy().as_ref())
        );
        assert_eq!(
            env_of(&command, "LARP_CACHE_DIR").as_deref(),
            Some(runtime.join("cache").to_string_lossy().as_ref())
        );
        assert_eq!(
            env_of(&command, "LARP_SHADER_REPLACE").as_deref(),
            Some(runtime.join("shader-replace").to_string_lossy().as_ref())
        );
        assert_eq!(
            env_of(&command, "LARP_SDL_PATH").as_deref(),
            Some(runtime.join("runtimes").join("sdl3").to_string_lossy().as_ref())
        );
        assert_eq!(
            env_of(&command, "LARP_FSR_PATH").as_deref(),
            Some(runtime.join("runtimes").join("fsr").to_string_lossy().as_ref())
        );
        assert_eq!(
            env_of(&command, "LARP_MNK_BINDINGS").as_deref(),
            Some(game.join("bindings.ini").to_string_lossy().as_ref())
        );
        assert!(!launcher.join("data").exists());
        assert!(!launcher.join("cache").exists());
    }

    #[test]
    fn all_enabled_gtx_toggles_reach_the_child_process() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path();
        let mut config = fixture(root);
        config.gtx.env = GtxEnv {
            mesh_scoped_barriers: "1".into(),
            ambient_probe_grid: "48x27".into(),
            ambient_fast_resolve: "1".into(),
            ambient_ao_taps: "8".into(),
            skip_shadow_mesh: "far".into(),
            topology_quads: "1".into(),
            alias_share: "0".into(),
            async_compute: "1".into(),
        };
        let exe = root.join(DEFAULT_CORE_EXE);
        let command = build_play_command(&config, &exe, root).unwrap();
        for (key, value) in [
            ("LARP_MESH_SCOPED_BARRIERS", "1"),
            ("LARP_AMBIENT_PROBE_GRID", "48x27"),
            ("LARP_AMBIENT_FAST_RESOLVE", "1"),
            ("LARP_AMBIENT_AO_TAPS", "8"),
            ("LARP_SKIP_SHADOW_MESH", "far"),
            ("LARP_TOPOLOGY_QUADS", "1"),
            ("LARP_ALIAS_SHARE", "0"),
            ("LARP_ASYNC_COMPUTE", "1"),
        ] {
            assert_eq!(env_of(&command, key).as_deref(), Some(value), "{key}");
        }

        // Reset to unset: values must not be injected.
        config.gtx.env = GtxEnv::default();
        let command = build_play_command(&config, &exe, root).unwrap();
        for (key, _) in gtx_env_pairs(&GtxEnv::default()) {
            assert_eq!(env_of(&command, key), None, "{key}");
        }
    }

    #[test]
    fn upscaler_is_not_injected_and_bad_env_is_rejected() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path();
        let mut config = fixture(root);
        let exe = root.join(DEFAULT_CORE_EXE);
        for mode in ["quality", "balanced", "performance", "ultra performance", "auto"] {
            config.gtx.upscaler_mode = mode.into();
            let command = build_play_command(&config, &exe, root).unwrap();
            assert_eq!(env_of(&command, "LARP_UPSCALER_SCALE"), None, "{mode}");
            assert_eq!(env_of(&command, "LARP_UPSCALER"), None, "{mode}");
        }
        config.gtx.upscaler = "off".into();
        config.gtx.upscaler_mode = "quality".into();
        let command = build_play_command(&config, &exe, root).unwrap();
        assert_eq!(env_of(&command, "LARP_UPSCALER"), None);
        assert_eq!(env_of(&command, "LARP_UPSCALER_SCALE"), None);
        assert_eq!(env_of(&command, "LARP_RESOLUTION"), None);

        config.gtx.upscaler = "dlss".into();
        assert!(config.validate().is_err());

        config.gtx.upscaler = "fsr".into();
        config.gtx.env.ambient_ao_taps = "lots".into();
        assert!(build_play_command(&config, &exe, root).is_err());
    }

    #[test]
    fn gtx_env_validation_matches_the_documented_values() {
        let mut env = GtxEnv::default();
        validate_env(&env).unwrap();
        for (field, good, bad) in [
            ("mesh", "1", "true"),
            ("grid", "80x45", "80*45"),
            ("fast", "0", "2"),
            ("taps", "12", "0"),
            ("shadow", "keep=2", "keep=many"),
            ("quads", "1", "yes"),
            ("alias", "0", "on"),
        ] {
            env = GtxEnv::default();
            match field {
                "mesh" => env.mesh_scoped_barriers = good.into(),
                "grid" => env.ambient_probe_grid = good.into(),
                "fast" => env.ambient_fast_resolve = good.into(),
                "taps" => env.ambient_ao_taps = good.into(),
                "shadow" => env.skip_shadow_mesh = good.into(),
                "quads" => env.topology_quads = good.into(),
                _ => env.alias_share = good.into(),
            }
            validate_env(&env).unwrap_or_else(|error| panic!("{field}: {error}"));
            match field {
                "mesh" => env.mesh_scoped_barriers = bad.into(),
                "grid" => env.ambient_probe_grid = bad.into(),
                "fast" => env.ambient_fast_resolve = bad.into(),
                "taps" => env.ambient_ao_taps = bad.into(),
                "shadow" => env.skip_shadow_mesh = bad.into(),
                "quads" => env.topology_quads = bad.into(),
                _ => env.alias_share = bad.into(),
            }
            assert!(validate_env(&env).is_err(), "{field}: {bad}");
        }
    }

    #[test]
    fn missing_game_folder_is_reported_before_spawn() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path();
        let mut config = fixture(root);
        let exe = root.join(DEFAULT_CORE_EXE);
        config.paths.game_dir = root.join("missing");
        let error = build_play_command(&config, &exe, root).err().unwrap();
        assert!(error.to_string().contains(GAME_EXE));
    }

    #[test]
    fn launch_command_overrides_are_trimmed_parsed_and_win() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path();
        let mut config = fixture(root);
        config.gtx.env.async_compute = "1".into();
        config.gtx.launch_overrides = "  LARP_ALIAS_SHARE=0 ,, LARP_ASYNC_COMPUTE=0 , LARP_MY_TUNING = yes ".into();
        let exe = root.join(DEFAULT_CORE_EXE);
        let command = build_play_command(&config, &exe, root).unwrap();
        assert_eq!(env_of(&command, "LARP_ALIAS_SHARE").as_deref(), Some("0"));
        // Launch Command override wins over the Async Compute toggle.
        assert_eq!(env_of(&command, "LARP_ASYNC_COMPUTE").as_deref(), Some("0"));
        assert_eq!(env_of(&command, "LARP_MY_TUNING").as_deref(), Some("yes"));

        // Malformed entries fail with a clear message.
        config.gtx.launch_overrides = "LARP_OK=1, not a pair".into();
        let error = build_play_command(&config, &exe, root).err().unwrap();
        assert!(error.to_string().contains("malformed entry"), "{error}");
        config.gtx.launch_overrides = "=1".into();
        let error = build_play_command(&config, &exe, root).err().unwrap();
        assert!(error.to_string().contains("malformed key"), "{error}");
        assert!(parse_overrides("").is_ok_and(|entries| entries.is_empty()));
    }

    #[test]
    fn prepare_shaders_uses_the_same_runtime_and_overrides_as_play() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path();
        let mut config = fixture(root);
        config.gtx.env.async_compute = "1".into();
        config.gtx.launch_overrides = "LARP_PROMOTE_BINDINGS=0".into();
        let exe = root.join(DEFAULT_CORE_EXE);
        let command = build_prepare_command(&config, &exe, root).unwrap();
        assert_eq!(command.get_program(), exe.as_os_str());
        assert_eq!(
            args_of(&command),
            vec![
                "prepare-shaders".to_string(),
                config.paths.game_dir.to_string_lossy().into_owned(),
                "--pipelines".into(),
            ]
        );
        assert_eq!(command.get_current_dir(), Some(root));
        assert_eq!(
            env_of(&command, "LARP_DATA_DIR").as_deref(),
            Some(config.paths.data_dir.to_string_lossy().as_ref())
        );
        assert_eq!(
            env_of(&command, "LARP_CACHE_DIR").as_deref(),
            Some(config.paths.cache_dir.to_string_lossy().as_ref())
        );
        assert_eq!(
            env_of(&command, "LARP_SHADER_REPLACE").as_deref(),
            Some(root.join("shader-replace").to_string_lossy().as_ref())
        );
        assert_eq!(env_of(&command, "LARP_ASYNC_COMPUTE").as_deref(), Some("1"));
        assert_eq!(env_of(&command, "LARP_PROMOTE_BINDINGS").as_deref(), Some("0"));
        assert_eq!(env_of(&command, "LARP_FRAME_GENERATION").as_deref(), Some("off"));
    }

    #[test]
    fn managed_env_list_covers_old_and_new_larp_controls() {
        for key in [
            "LARP_ULTRAWIDE",
            "LARP_FRAME_GENERATION",
            "LARP_UPSCALER",
            "LARP_UPSCALER_SCALE",
            "LARP_RESOLUTION",
            "LARP_HEAT_HAZE",
            "LARP_AMBIENT_PROBE_GRID",
            "LARP_ALIAS_SHARE",
        ] {
            assert!(is_managed_larp_env(key), "{key}");
        }
        assert!(!is_managed_larp_env("LARP_MY_OWN_TUNING"));
    }

    #[test]
    fn custom_runtimes_dir_drives_launch_env_and_missing_guard() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path();
        let mut config = fixture(root);
        let custom_parent = temp.path().join("custom");
        touch_runtimes(&custom_parent);
        let custom = custom_parent.join("runtimes");
        fs::remove_dir_all(root.join("runtimes")).unwrap();
        config.gtx.runtimes_dir = custom.clone();
        let exe = root.join(DEFAULT_CORE_EXE);
        let command = build_play_command(&config, &exe, root).unwrap();
        assert_eq!(
            env_of(&command, "LARP_FSR_PATH").as_deref(),
            Some(custom.join("fsr").to_string_lossy().as_ref())
        );
        assert_eq!(
            env_of(&command, "LARP_SDL_PATH").as_deref(),
            Some(custom.join("sdl3").to_string_lossy().as_ref())
        );
        // Data and cache still stay in the portable runtime root.
        assert_eq!(
            env_of(&command, "LARP_DATA_DIR").as_deref(),
            Some(root.join("data").to_string_lossy().as_ref())
        );
        // A custom folder without the runtimes still blocks Play.
        config.gtx.runtimes_dir = temp.path().join("empty");
        assert!(build_play_command(&config, &exe, root).is_err());
    }
}

use std::{
    env, fs,
    io::Write,
    path::{Path, PathBuf},
};

use anyhow::{Context, Result, bail, ensure};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

pub const GAME_EXE: &str = "game_scarlett_master.exe";
pub const DEFAULT_CORE_EXE: &str = "vodka.exe";
pub const DEFAULT_UPDATE_REPO: &str = "Cxncer/vodka-gtx";
pub const CONFIG_NAME: &str = "launcher-config.json";

/// Legacy NoMesh launcher-side keys from older forks. They are ignored on
/// load and removed from the saved JSON the next time the user saves config.
pub const LEGACY_NOMESH_KEYS: &[&str] = &[
    "nomesh",
    "noMesh",
    "useNoMesh",
    "noMeshMode",
    "meshMode",
    "skipNomeshCheck",
    "nomeshFlags",
    "legacyNomesh",
    "nomeshCompat",
];

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Paths {
    pub game_dir: PathBuf,
    pub larp_exe: PathBuf,
    pub data_dir: PathBuf,
    pub cache_dir: PathBuf,
    pub bindings: PathBuf,
    pub shader_replace: PathBuf,
    pub mods_dir: PathBuf,
    #[serde(flatten)]
    pub extra: Map<String, Value>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(default, rename_all = "camelCase")]
pub struct LaunchOptions {
    pub console: String,
    pub skip_intro: bool,
    pub stream_budget: Option<u64>,
    pub card_budget: Option<u64>,
    /// Kept for config compatibility. Forced off for every launch on GTX.
    pub ultrawide: bool,
    /// Kept for config compatibility. Forced off for every launch on GTX.
    pub dlss_preset: String,
    pub dlss_int8: String,
    pub use_mfg_unlocker: bool,
    pub mfg_unlocker: PathBuf,
    #[serde(flatten)]
    pub extra: Map<String, Value>,
}

impl Default for LaunchOptions {
    fn default() -> Self {
        Self {
            console: "series-s".into(),
            skip_intro: true,
            stream_budget: None,
            card_budget: None,
            ultrawide: false,
            dlss_preset: "default".into(),
            dlss_int8: "off".into(),
            use_mfg_unlocker: false,
            mfg_unlocker: PathBuf::new(),
            extra: Map::new(),
        }
    }
}

#[derive(Clone, Debug, Default, Deserialize, Serialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct GtxEnv {
    pub mesh_scoped_barriers: String,
    pub ambient_probe_grid: String,
    pub ambient_fast_resolve: String,
    pub ambient_ao_taps: String,
    pub skip_shadow_mesh: String,
    pub topology_quads: String,
    pub alias_share: String,
    pub async_compute: String,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct GtxSettings {
    pub env: GtxEnv,
    /// Folder that holds the runtime files and the target executable. Kept when
    /// the user resets the target to the default `vodka.exe`.
    pub runtime_dir: PathBuf,
    /// "fsr" (default) or "off" (title TAAU).
    pub upscaler: String,
    /// "auto", "quality", "balanced", "performance", "ultra performance".
    pub upscaler_mode: String,
    pub check_on_startup: bool,
    pub update_repo: String,
    /// True only after the user picks a specific executable in the UI.
    pub explicit_core: bool,
    /// Raw comma-separated KEY=VALUE environment overrides from the Launch Command card.
    pub launch_overrides: String,
    /// Optional manual PSU label because Windows does not expose PSU model/wattage.
    pub psu_override: String,
    /// Optional custom folder that holds the D3D12, sdl3 and fsr runtime subfolders.
    /// Empty means `<runtime>\runtimes`.
    pub runtimes_dir: PathBuf,
}

impl Default for GtxSettings {
    fn default() -> Self {
        Self {
            env: GtxEnv::default(),
            runtime_dir: PathBuf::new(),
            upscaler: "fsr".into(),
            upscaler_mode: "auto".into(),
            check_on_startup: true,
            update_repo: DEFAULT_UPDATE_REPO.into(),
            explicit_core: false,
            launch_overrides: String::new(),
            psu_override: String::new(),
            runtimes_dir: PathBuf::new(),
        }
    }
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Config {
    pub paths: Paths,
    pub launch: LaunchOptions,
    pub gtx: GtxSettings,
    pub theme: Value,
    pub language: String,
    #[serde(rename = "rememberWindowState")]
    pub remember_window_state: bool,
    #[serde(flatten)]
    pub extra: Map<String, Value>,
}

impl Default for Config {
    fn default() -> Self {
        Self {
            paths: Paths::default(),
            launch: LaunchOptions::default(),
            gtx: GtxSettings::default(),
            theme: Value::Object(Map::new()),
            language: "auto".into(),
            remember_window_state: true,
            extra: Map::new(),
        }
    }
}

pub struct TargetStatus {
    pub path: PathBuf,
    pub exists: bool,
    pub is_default: bool,
}

fn from_env(key: &str) -> Option<PathBuf> {
    env::var_os(key)
        .filter(|value| !value.is_empty())
        .map(PathBuf::from)
}

fn existing_subdir(dir: &Path, name: &str) -> Option<PathBuf> {
    let sub = dir.join(name);
    (sub.is_absolute() && sub.is_dir()).then_some(sub)
}

fn find_file(dirs: &[PathBuf], names: &[PathBuf]) -> Option<PathBuf> {
    for name in names {
        for dir in dirs {
            if dir.as_os_str().is_empty() {
                continue;
            }
            let candidate = dir.join(name);
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }
    None
}

/// Build defaults for a fresh config. Reads paths only; never writes files.
pub fn initial(base: &Path) -> Config {
    let cwd = env::current_dir().ok();
    let search: Vec<PathBuf> = [cwd.clone(), Some(base.to_path_buf()), base.parent().map(Path::to_path_buf)]
        .into_iter()
        .flatten()
        .collect();
    let game_dir = from_env("LARP_GAME_DIR")
        .or_else(|| search.iter().find(|dir| dir.join(GAME_EXE).is_file()).cloned())
        .unwrap_or_default();
    let mut dirs = vec![base.to_path_buf()];
    dirs.extend(search.clone());
    if !game_dir.as_os_str().is_empty() {
        dirs.push(game_dir.clone());
    }
    let mut names = vec![PathBuf::from(DEFAULT_CORE_EXE)];
    names.push(PathBuf::from("bin").join(DEFAULT_CORE_EXE));
    names.push(PathBuf::from("larp.exe"));
    names.push(PathBuf::from("vodka.exe.smooth"));
    names.push(PathBuf::from("vodka.exe.smooth2"));
    let larp_exe = find_file(&dirs, &names).unwrap_or_else(|| base.join(DEFAULT_CORE_EXE));
    let runtime_hint = larp_exe
        .parent()
        .filter(|parent| !parent.as_os_str().is_empty())
        .map(Path::to_path_buf)
        .unwrap_or_else(|| base.to_path_buf());
    let bindings = from_env("LARP_MNK_BINDINGS")
        .or_else(|| {
            let file = game_dir.join("bindings.ini");
            (file.is_absolute() && file.is_file()).then_some(file)
        })
        .unwrap_or_default();
    // Runtime folders belong to the target executable, never to the game's
    // asset `data` folder or to the launcher's own folder when the runtime is
    // somewhere else.
    let data_dir = from_env("LARP_DATA_DIR")
        .or_else(|| existing_subdir(&runtime_hint, "data"))
        .unwrap_or_else(|| runtime_hint.join("data"));
    let cache_dir = from_env("LARP_CACHE_DIR")
        .or_else(|| existing_subdir(&runtime_hint, "cache"))
        .unwrap_or_else(|| runtime_hint.join("cache"));
    let mut config = Config {
        paths: Paths {
            game_dir,
            larp_exe,
            data_dir,
            cache_dir,
            bindings,
            shader_replace: from_env("LARP_SHADER_REPLACE").unwrap_or_default(),
            mods_dir: PathBuf::new(),
            extra: Map::new(),
        },
        ..Config::default()
    };
    config.gtx.runtime_dir = runtime_hint;
    config
}

pub fn config_path(base: &Path) -> PathBuf {
    base.join(CONFIG_NAME)
}

/// Read `launcher-config.json` if it exists. Never modifies the file.
pub fn load(base: &Path) -> Result<Option<Config>> {
    let path = config_path(base);
    match fs::read(&path) {
        Ok(bytes) => {
            let json = bytes.strip_prefix(b"\xef\xbb\xbf").unwrap_or(&bytes);
            let config = serde_json::from_slice(json)
                .with_context(|| format!("Reading {}", path.display()))?;
            Ok(Some(config))
        }
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error).with_context(|| format!("Opening {}", path.display())),
    }
}

/// Remove obsolete NoMesh launcher keys in memory. Returns true if anything
/// changed. Only saved to disk when the user changes settings.
pub fn cleanup_legacy(config: &mut Config) -> bool {
    let mut changed = false;
    for key in LEGACY_NOMESH_KEYS {
        changed |= config.extra.remove(*key).is_some();
        changed |= config.launch.extra.remove(*key).is_some();
    }
    changed
}

pub fn is_core_file_name(path: &Path) -> bool {
    let Some(name) = path.file_name().and_then(|name| name.to_str()) else {
        return false;
    };
    let lower = name.to_ascii_lowercase();
    lower.ends_with(".exe") || lower.ends_with(".exe.smooth") || lower.ends_with(".exe.smooth2")
}

fn is_legacy_default_name(path: &Path) -> bool {
    path.file_name()
        .and_then(|name| name.to_str())
        .is_some_and(|name| {
            name.eq_ignore_ascii_case("larp.exe") || name.eq_ignore_ascii_case("vodka.exe.smooth2")
        })
}

/// Pick the executable for UI display or launch. Order:
/// 1. Explicit override chosen by the user (`gtx.explicitCore`).
/// 2. A saved non-legacy executable such as `vodka.exe.smooth` or a custom name.
/// 3. `vodka.exe` in the launcher folder, saved folder, cwd or game folder.
/// 4. Legacy `larp.exe` as a fallback only.
pub fn resolve_core_path(config: &Config, base: &Path) -> PathBuf {
    let saved = &config.paths.larp_exe;
    if config.gtx.explicit_core && !saved.as_os_str().is_empty() {
        return saved.clone();
    }
    if !saved.as_os_str().is_empty() && saved.is_file() && !is_legacy_default_name(saved) {
        return saved.clone();
    }
    let mut dirs: Vec<PathBuf> = Vec::new();
    if !config.gtx.runtime_dir.as_os_str().is_empty() {
        dirs.push(config.gtx.runtime_dir.clone());
    }
    if let Some(parent) = saved.parent().filter(|parent| !parent.as_os_str().is_empty()) {
        dirs.push(parent.to_path_buf());
    }
    dirs.push(base.to_path_buf());
    if let Ok(exe) = env::current_exe()
        && let Some(parent) = exe.parent()
    {
        dirs.push(parent.to_path_buf());
    }
    if !config.paths.game_dir.as_os_str().is_empty() {
        dirs.push(config.paths.game_dir.clone());
    }
    let names = vec![
        PathBuf::from(DEFAULT_CORE_EXE),
        PathBuf::from("bin").join(DEFAULT_CORE_EXE),
        PathBuf::from("larp.exe"),
    ];
    if let Some(found) = find_file(&dirs, &names) {
        return found;
    }
    if !config.gtx.runtime_dir.as_os_str().is_empty() {
        config.gtx.runtime_dir.join(DEFAULT_CORE_EXE)
    } else if saved.as_os_str().is_empty() {
        base.join(DEFAULT_CORE_EXE)
    } else {
        saved.clone()
    }
}

pub fn target_status(config: &Config, base: &Path) -> TargetStatus {
    let path = resolve_core_path(config, base);
    let exists = path.is_file();
    let is_default = path
        .file_name()
        .and_then(|name| name.to_str())
        .is_some_and(|name| name.eq_ignore_ascii_case(DEFAULT_CORE_EXE));
    TargetStatus { path, exists, is_default }
}

pub fn resolve_core_exe(config: &Config, base: &Path) -> Result<PathBuf> {
    let path = resolve_core_path(config, base);
    ensure!(
        is_core_file_name(&path),
        "The VODKA GTX executable must be a .exe, .exe.smooth or .exe.smooth2 file."
    );
    ensure!(
        path.is_file(),
        "{} was not found. Put it beside the launcher or choose the executable in the launcher.",
        path.display()
    );
    Ok(path)
}

impl Config {
    pub fn validate(&self) -> Result<()> {
    ensure!(
        matches!(self.launch.console.as_str(), "series-s" | "series-x"),
        "Choose a supported console profile."
    );
    ensure!(
        self.gtx.runtime_dir.as_os_str().is_empty() || self.gtx.runtime_dir.is_absolute(),
        "Choose an absolute runtime folder."
    );
    ensure!(
        self.gtx.runtimes_dir.as_os_str().is_empty() || self.gtx.runtimes_dir.is_absolute(),
        "Choose an absolute runtimes folder."
    );
    ensure!(
        matches!(self.gtx.upscaler.as_str(), "fsr" | "off"),
        "Choose FSR or Game Default (TAAU) as the upscaler."
    );
    ensure!(
        matches!(
            self.gtx.upscaler_mode.as_str(),
            "auto" | "quality" | "balanced" | "performance" | "ultra performance"
        ),
        "Choose a supported FSR mode."
    );
    ensure!(
        is_valid_repo(&self.gtx.update_repo),
        "The update repository must look like owner/repo."
    );
    crate::gtx::validate_env(&self.gtx.env)?;
    if !self.paths.game_dir.as_os_str().is_empty() {
        ensure!(
            self.paths.game_dir.is_absolute(),
            "Choose an absolute game folder."
        );
        ensure!(
            self.paths.game_dir.join(GAME_EXE).is_file(),
            "Select the folder containing {GAME_EXE}."
        );
    }
    if !self.paths.larp_exe.as_os_str().is_empty() {
        ensure!(
            self.paths.larp_exe.is_absolute(),
            "Choose an absolute executable path."
        );
        ensure!(
            is_core_file_name(&self.paths.larp_exe),
            "The VODKA GTX executable must be a .exe, .exe.smooth or .exe.smooth2 file."
        );
        if self.gtx.explicit_core {
            ensure!(
                self.paths.larp_exe.is_file(),
                "The selected executable was not found."
            );
        }
    } else if self.gtx.explicit_core {
        bail!("Choose the VODKA GTX executable or reset to vodka.exe.");
    }
    for (label, path) in [
        ("data", &self.paths.data_dir),
        ("cache", &self.paths.cache_dir),
        ("bindings", &self.paths.bindings),
        ("shader replacements", &self.paths.shader_replace),
        ("mods", &self.paths.mods_dir),
    ] {
        ensure!(
            path.as_os_str().is_empty() || path.is_absolute(),
            "Choose an absolute path for the {label} folder."
        );
    }
    Ok(())
    }
}

pub fn is_valid_repo(repo: &str) -> bool {
    let parts: Vec<&str> = repo.split('/').collect();
    if parts.len() != 2 {
        return false;
    }
    parts.iter().all(|part| {
        !part.is_empty()
            && part
                .chars()
                .all(|ch| ch.is_ascii_alphanumeric() || matches!(ch, '_' | '-' | '.'))
    })
}

pub fn check_path(key: &str, path: &Path) -> Result<()> {
    match key {
        "gameDir" => {
            ensure!(
                path.is_absolute() && path.is_dir(),
                "Select the game folder."
            );
            ensure!(
                path.join(GAME_EXE).is_file(),
                "Select the folder containing {GAME_EXE}."
            );
        }
        "larpExe" | "coreExe" => {
            ensure!(
                path.is_absolute() && path.is_file(),
                "Select the VODKA GTX executable."
            );
            ensure!(
                is_core_file_name(path),
                "The VODKA GTX executable must be a .exe, .exe.smooth or .exe.smooth2 file."
            );
        }
        "dataDir" | "cacheDir" | "shaderReplace" | "modsDir" | "bindings" => {
            ensure!(
                path.as_os_str().is_empty() || path.is_absolute(),
                "Choose an absolute path."
            );
        }
        _ => bail!("Unknown path field"),
    }
    Ok(())
}

pub fn atomic_write(path: &Path, bytes: &[u8]) -> Result<()> {
    let parent = path.parent().context("Destination has no parent folder")?;
    fs::create_dir_all(parent).with_context(|| format!("Creating {}", parent.display()))?;
    let mut file = tempfile::NamedTempFile::new_in(parent)?;
    file.write_all(bytes)?;
    file.as_file().sync_all()?;
    file.persist(path)
        .map_err(|error| error.error)
        .with_context(|| format!("Replacing {}", path.display()))?;
    Ok(())
}

impl Config {
    pub fn save(&self, base: &Path) -> Result<()> {
        self.validate()?;
        let mut bytes = serde_json::to_vec_pretty(self)?;
        bytes.push(b'\n');
        atomic_write(&config_path(base), &bytes)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn touch(path: &Path) {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).unwrap();
        }
        fs::write(path, b"fixture").unwrap();
    }

    #[test]
    fn initial_defaults_to_vodka_exe_when_it_exists() {
        let temp = tempfile::tempdir().unwrap();
        let base = temp.path();
        touch(&base.join(DEFAULT_CORE_EXE));
        touch(&base.join("vodka.exe.smooth2"));
        let config = initial(base);
        assert_eq!(config.paths.larp_exe, base.join("vodka.exe"));
        assert_eq!(config.gtx.env, GtxEnv::default());
        assert_eq!(config.gtx.upscaler, "fsr");
        assert_eq!(config.gtx.explicit_core, false);
    }

    #[test]
    fn resolve_prefers_vodka_exe_unless_user_chose_another_binary() {
        let temp = tempfile::tempdir().unwrap();
        let base = temp.path();
        touch(&base.join(DEFAULT_CORE_EXE));
        touch(&base.join("vodka.exe.smooth2"));
        let mut config = Config {
            paths: Paths {
                // An old default save of smooth2 falls back to vodka.exe.
                larp_exe: base.join("vodka.exe.smooth2"),
                ..Default::default()
            },
            ..Default::default()
        };
        assert_eq!(resolve_core_path(&config, base), base.join("vodka.exe"));

        // A saved `.smooth` (not the legacy default name) stays selected.
        touch(&base.join("vodka.exe.smooth"));
        config.paths.larp_exe = base.join("vodka.exe.smooth");
        assert_eq!(resolve_core_path(&config, base), base.join("vodka.exe.smooth"));

        // Explicit override is always respected, even for smooth2.
        config.paths.larp_exe = base.join("vodka.exe.smooth2");
        config.gtx.explicit_core = true;
        assert_eq!(resolve_core_path(&config, base), base.join("vodka.exe.smooth2"));
    }

    #[test]
    fn load_never_writes_and_legacy_nomesh_keys_are_dropped_on_save() {
        let temp = tempfile::tempdir().unwrap();
        let base = temp.path();
        let original = br#"{
  "paths": {"gameDir": "", "larpExe": "", "futurePath": "keep"},
  "launch": {"console": "series-s", "nomesh": true, "futureLaunch": 7},
  "nomesh": true,
  "futureRoot": {"a": 1}
}"#;
        fs::write(base.join(CONFIG_NAME), original).unwrap();
        let mut config = load(base).unwrap().unwrap();
        assert_eq!(fs::read(base.join(CONFIG_NAME)).unwrap(), original);
        assert!(cleanup_legacy(&mut config));
        assert!(!config.extra.contains_key("nomesh"));
        assert!(!config.launch.extra.contains_key("nomesh"));
        config.save(base).unwrap();
        let saved: Value =
            serde_json::from_slice(&fs::read(base.join(CONFIG_NAME)).unwrap()).unwrap();
        assert!(saved.get("nomesh").is_none());
        assert!(saved["launch"].get("nomesh").is_none());
        assert_eq!(saved["paths"]["futurePath"], "keep");
        assert_eq!(saved["launch"]["futureLaunch"], 7);
        assert_eq!(saved["futureRoot"]["a"], 1);
        assert_eq!(saved["gtx"]["upscaler"], "fsr");
    }

    #[test]
    fn validation_rejects_bad_gtx_env_and_keeps_defaults_valid() {
        let mut config = Config::default();
        config.validate().unwrap();
        config.gtx.env.mesh_scoped_barriers = "yes".into();
        assert!(config.validate().is_err());
        config.gtx.env.mesh_scoped_barriers = "1".into();
        config.gtx.env.ambient_probe_grid = "48x27".into();
        config.validate().unwrap();
        config.gtx.update_repo = "https://github.com/x/y".into();
        assert!(config.validate().is_err());
        config.gtx.update_repo = DEFAULT_UPDATE_REPO.into();
        config.gtx.runtime_dir = PathBuf::from("relative/runtime");
        assert!(config.validate().is_err());
    }

    #[test]
    fn initial_uses_runtime_data_and_cache_not_game_asset_data() {
        let temp = tempfile::tempdir().unwrap();
        let base = temp.path().join("runtime");
        let game = temp.path().to_path_buf();
        touch(&base.join(DEFAULT_CORE_EXE));
        touch(&base.join("data").join("7952987A").join("settings.ini"));
        touch(&base.join("cache").join("shaders").join("marker"));
        touch(&game.join(GAME_EXE));
        touch(&game.join("data").join("ttdb").join("asset"));
        touch(&game.join("bindings.ini"));
        let config = initial(&base);
        assert_eq!(config.paths.game_dir, game);
        assert_eq!(config.paths.data_dir, base.join("data"));
        assert_eq!(config.paths.cache_dir, base.join("cache"));
        assert_eq!(config.gtx.runtime_dir, base);
    }

    #[test]
    fn use_default_keeps_the_runtime_folder() {
        let temp = tempfile::tempdir().unwrap();
        let launcher = temp.path().join("vodka-gtx");
        let runtime = temp.path().join("runtime");
        fs::create_dir_all(&launcher).unwrap();
        touch(&runtime.join(DEFAULT_CORE_EXE));
        touch(&runtime.join("vodka.exe"));
        touch(&runtime.join("vodka.exe.smooth"));
        let mut config = Config {
            paths: Paths {
                larp_exe: runtime.join("vodka.exe"),
                ..Default::default()
            },
            ..Default::default()
        };
        // Legacy saved name resolves to vodka.exe beside the runtime.
        assert_eq!(resolve_core_path(&config, &launcher), runtime.join("vodka.exe"));
        // Simulate "Use default": explicit override off and larpExe cleared.
        config.gtx.explicit_core = false;
        config.paths.larp_exe = PathBuf::new();
        config.gtx.runtime_dir = runtime.clone();
        let resolved = resolve_core_path(&config, &launcher);
        assert_eq!(resolved, runtime.join(DEFAULT_CORE_EXE));
        let status = target_status(&config, &launcher);
        assert!(status.exists && status.is_default);
        // Explicit override in the same folder still wins.
        config.gtx.explicit_core = true;
        config.paths.larp_exe = runtime.join("vodka.exe.smooth");
        assert_eq!(resolve_core_path(&config, &launcher), runtime.join("vodka.exe.smooth"));
    }
}

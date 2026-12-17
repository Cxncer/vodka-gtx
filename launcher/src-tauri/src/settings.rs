use std::{
    collections::BTreeMap,
    fs,
    io::Write,
    path::{Path, PathBuf},
    thread,
    time::Duration,
};

use anyhow::{Context, Result, bail, ensure};
use serde::Serialize;

/// Profile folder the game keeps its settings.ini in, under the runtime data folder.
pub const PROFILE_FOLDER: &str = "7952987A";
pub const SETTINGS_FILE: &str = "settings.ini";

/// Keys of the `[picture]` section of settings.ini (F10 Picture page).
pub const PICTURE_KEYS: &[&str] = &[
    "resolution",
    "display_mode",
    "hdr",
    "hdr_peak_brightness",
    "hdr_black_level",
    "hdr_brightness",
    "hdr_paper_white",
    "frame_rate",
    "upscaler",
    "upscaler_mode",
    "upscaler_sharpening",
    "upscaler_sharpener",
    "ray_reconstruction",
    "neural_rendering",
    "neural_rendering_scale",
    "frame_generation",
    "frame_generator",
    "reflex",
    "frame_warp",
    "frame_warp_reach",
    "texture_detail",
    "depth_of_field",
    "first_person",
    "first_person_fov",
    "vignette",
    "aim_vignette",
    "dark_edges",
    "heat_haze",
    "draw_scale",
    "crowd_density",
    "traffic_density",
    "scaling_mode",
    "taa",
    "motion_blur",
    "motion_blur_limit",
    "motion_blur_scale",
    "gamma",
    "sync_interval",
    "rain_fix",
    "panel_scale",
    "perf_alerts",
];

/// Keys of the `[untested]` section of settings.ini (F10 Untested page).
pub const UNTESTED_KEYS: &[&str] = &[
    "desired_fps",
    "directional_shadow_quality",
    "global_illumination_quality",
    "graphics_quality_preset",
    "lighting_quality",
    "local_shadow_quality",
    "mirror_quality",
    "particle_quality",
    "reflection_quality",
    "subsurface_scatter_quality",
    "tessellation",
    "texture_quality",
    "volumetrics_quality",
    "water_quality",
    "async_compute_enabled",
    "alpha_transmission",
    "bvh_quality",
    "damage_models_enabled",
    "decal_quality",
    "decoration_resolution_shift",
    "deepsurface_quality",
    "directional_screen_space_shadow_quality",
    "fur_display_quality",
    "grass_lod",
    "hair_gpu_memory_budget",
    "hair_simulation_quality",
    "lod_scale",
    "tex_lod_scale_global",
    "tex_lod_scale_mat_high",
    "tex_lod_scale_mat_med",
    "tex_lod_scale_mat_low",
    "tex_lod_scale_buildings",
    "tex_lod_scale_objects",
    "tex_lod_scale_hd",
    "tex_lod_scale_orphan_hd",
    "tex_lod_scale_lod",
    "tex_lod_scale_slod1",
    "tex_lod_scale_slod2",
    "tex_lod_scale_slod3",
    "tex_lod_scale_slod4",
    "small_cull_threshold",
    "max_tex_upgrades_per_frame",
    "texture_streaming_quality",
    "lens_flares_screen_res_div_exponent",
    "ped_max_texture_quality",
    "ped_prop_max_texture_quality",
    "pom_quality",
    "rt_directional_shadows",
    "rt_local_shadows",
    "rt_lod_light_shadows",
    "rt_dynamic_shadows",
    "shadow_alpha_shadow_quality",
    "shadow_alpha_tinted_shadows",
    "shadow_grass_shadows",
    "shadow_long_shadows",
    "shadow_particle_shadows",
    "shadow_soft_shadows",
    "sharpen_intensity",
    "ssro_sample_count",
    "transfer_queues_enabled",
    "tree_quality",
    "tree_tessellation_enabled",
    "imposter_quality",
    "vehicle_lod_bias",
    "vehicle_max_texture_quality",
    "vehicle_hd_count",
    "volumetrics_lighting_quality",
    "volumetrics_raymarch_resolution_unclamped",
    "water_lighting_quality",
    "water_reflection_res_x",
    "water_reflection_res_y",
    "water_reflection_ssr",
    "water_simulation_quality",
    "water_surface_wave_sim_quality",
    "water_tessellation_quality",
    "weapon_max_texture_quality",
    "world_height_shadow_quality",
    "map_msaa",
    "vrs_enabled",
    "timecycle_quality",
    "manual_mip_bias",
];

pub fn section_for(key: &str) -> Option<&'static str> {
    if PICTURE_KEYS.contains(&key) {
        Some("picture")
    } else if UNTESTED_KEYS.contains(&key) {
        Some("untested")
    } else {
        None
    }
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GameSettings {
    pub path: String,
    pub exists: bool,
    pub values: BTreeMap<String, String>,
}

pub fn settings_path(data_dir: &Path) -> PathBuf {
    data_dir.join(PROFILE_FOLDER).join(SETTINGS_FILE)
}

/// A `key = value` line: trimmed key and value, without an inline comment.
fn entry(line: &str) -> Option<(&str, &str)> {
    let trimmed = line.trim();
    if trimmed.is_empty() || trimmed.starts_with([';', '#', '[']) {
        return None;
    }
    let (key, value) = trimmed.split_once('=')?;
    let value = value.split([';', '#']).next().unwrap_or("");
    Some((key.trim(), value.trim()))
}

fn header_name(line: &str) -> Option<&str> {
    let trimmed = line.trim();
    if trimmed.starts_with('[') && trimmed.ends_with(']') && trimmed.len() >= 2 {
        Some(&trimmed[1..trimmed.len() - 1])
    } else {
        None
    }
}

/// Read every `key = value` entry of the file. Unknown keys are kept so the
/// UI can ignore them without losing them on write.
pub fn parse_entries(text: &str) -> BTreeMap<String, String> {
    let text = text.strip_prefix('\u{feff}').unwrap_or(text);
    let mut values = BTreeMap::new();
    for line in text.lines() {
        if let Some((key, value)) = entry(line) {
            values.insert(key.to_owned(), value.to_owned());
        }
    }
    values
}

fn is_retryable(error: &std::io::Error) -> bool {
    error.kind() == std::io::ErrorKind::PermissionDenied
        || error.kind() == std::io::ErrorKind::WouldBlock
        || matches!(error.raw_os_error(), Some(5 | 32 | 33))
}

fn retry_io<T>(mut op: impl FnMut() -> std::io::Result<T>) -> std::io::Result<T> {
    let mut wait = 20u64;
    for attempt in 0..12 {
        match op() {
            Ok(value) => return Ok(value),
            Err(error) if attempt < 11 && is_retryable(&error) => {
                thread::sleep(Duration::from_millis(wait));
                wait = (wait * 2).min(250);
            }
            Err(error) => return Err(error),
        }
    }
    unreachable!()
}

pub fn read_text(path: &Path) -> Result<String> {
    match retry_io(|| fs::read(path)) {
        Ok(bytes) => Ok(String::from_utf8_lossy(&bytes).into_owned()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(String::new()),
        Err(error) => Err(error).with_context(|| format!("Reading {}", path.display())),
    }
}

pub fn read_at(path: &Path) -> Result<GameSettings> {
    let exists = path.is_file();
    let text = read_text(path)?;
    Ok(GameSettings {
        path: path.display().to_string(),
        exists,
        values: parse_entries(&text),
    })
}

/// Apply `key = value` to the file text, keeping comments, blank lines,
/// unknown keys and every other section. The key's existing line is replaced
/// in place; a new key goes at the end of its section, and a missing section
/// at the end of the file. Matches the game's own settings.ini writer.
pub fn apply_value(text: &str, key: &str, value: &str) -> Result<String> {
    let section = section_for(key).with_context(|| format!("Unknown settings.ini key: {key}"))?;
    let line = format!("{} = {}", key.trim(), value.trim());
    let bom = text.starts_with('\u{feff}');
    let body = text.strip_prefix('\u{feff}').unwrap_or(text);
    let newline = if body.contains("\r\n") { "\r\n" } else { "\n" };
    let mut lines: Vec<String> = body.lines().map(str::to_owned).collect();
    if let Some(index) = lines
        .iter()
        .rposition(|line| entry(line).is_some_and(|(name, _)| name == key))
    {
        lines[index] = line;
    } else {
        let header = format!("[{section}]");
        match lines
            .iter()
            .position(|line| header_name(line).is_some_and(|name| name.eq_ignore_ascii_case(section)))
        {
            Some(start) => {
                let end = lines[start + 1..]
                    .iter()
                    .position(|line| header_name(line).is_some())
                    .map_or(lines.len(), |offset| start + 1 + offset);
                let after = (start + 1..end)
                    .rev()
                    .find(|&i| entry(&lines[i]).is_some())
                    .unwrap_or(start);
                lines.insert(after + 1, line);
            }
            None => {
                if !lines.is_empty() && !lines.last().is_some_and(|last| last.trim().is_empty()) {
                    lines.push(String::new());
                }
                lines.push(header);
                lines.push(line);
            }
        }
    }
    let mut out = String::new();
    if bom {
        out.push('\u{feff}');
    }
    out.push_str(&lines.join(newline));
    out.push_str(newline);
    Ok(out)
}

fn atomic_write(path: &Path, bytes: &[u8]) -> Result<()> {
    let parent = path
        .parent()
        .context("The settings.ini path has no parent folder")?;
    fs::create_dir_all(parent).with_context(|| format!("Creating {}", parent.display()))?;
    retry_io(|| {
        let mut file = tempfile::NamedTempFile::new_in(parent)?;
        file.write_all(bytes)?;
        file.as_file().sync_all()?;
        file.persist(path).map_err(|error| error.error)?;
        Ok(())
    })
    .with_context(|| format!("Replacing {}", path.display()))
}

pub fn validate_value(value: &str) -> Result<()> {
    ensure!(!value.is_empty(), "Choose a value for this setting.");
    ensure!(value.len() <= 64, "The value is too long.");
    ensure!(
        value
            .chars()
            .all(|ch| ch.is_ascii_alphanumeric() || matches!(ch, ' ' | '%' | '.' | '/' | '-' | '_' | '+')),
        "The value has unsupported characters: {value:?}"
    );
    Ok(())
}

/// Read, update one key and write the file back with an atomic replace that
/// retries while Windows or antivirus holds a temporary lock.
pub fn write_at(path: &Path, key: &str, value: &str) -> Result<GameSettings> {
    let key = key.trim();
    let value = value.trim();
    section_for(key).with_context(|| format!("Unknown settings.ini key: {key}"))?;
    validate_value(value)?;
    let current = read_text(path)?;
    let next = apply_value(&current, key, value)?;
    atomic_write(path, next.as_bytes())?;
    Ok(GameSettings {
        path: path.display().to_string(),
        exists: true,
        values: parse_entries(&next),
    })
}

#[allow(dead_code)]
pub fn bail_unknown(key: &str) -> Result<()> {
    bail!("Unknown settings.ini key: {key}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn key_lists_match_the_game_settings_pages() {
        assert_eq!(PICTURE_KEYS.len(), 41);
        assert_eq!(UNTESTED_KEYS.len(), 81);
        for key in PICTURE_KEYS {
            assert_eq!(section_for(key), Some("picture"), "{key}");
        }
        for key in UNTESTED_KEYS {
            assert_eq!(section_for(key), Some("untested"), "{key}");
        }
        assert_eq!(section_for("upscaler"), Some("picture"));
        assert_eq!(section_for("texture_quality"), Some("untested"));
        assert_eq!(section_for("unknown_key"), None);
    }

    #[test]
    fn apply_keeps_comments_other_sections_and_unknown_keys() {
        let original = "; header comment\r\n[other]\r\nfoo = bar\r\n\r\n[picture]\r\n; keep me\r\nresolution = 1920x1080\r\nunknown_picture_key = 5\r\n\r\n[untested]\r\ntexture_quality = high\r\n";
        let next = apply_value(original, "resolution", "2560x1440").unwrap();
        assert!(next.contains("; header comment\r\n"));
        assert!(next.contains("[other]\r\nfoo = bar\r\n"));
        assert!(next.contains("; keep me\r\nresolution = 2560x1440\r\n"));
        assert!(next.contains("unknown_picture_key = 5\r\n"));
        assert!(next.contains("[untested]\r\ntexture_quality = high\r\n"));
        assert!(!next.contains('\n') || next.contains("\r\n"));
        assert!(!next.replace("\r\n", "").contains('\n'));
        // Existing value replaced, no duplicate line.
        assert_eq!(next.matches("resolution =").count(), 1);
    }

    #[test]
    fn missing_keys_and_sections_are_added_in_the_right_place() {
        let original = "[picture]\nhdr = on\n\n[untested]\nreflection_quality = high\n; trailing comment\n";
        let next = apply_value(original, "resolution", "2560x1440").unwrap();
        let picture_pos = next.find("[picture]").unwrap();
        let res_pos = next.find("resolution = 2560x1440").unwrap();
        let untested_pos = next.find("[untested]").unwrap();
        assert!(picture_pos < res_pos && res_pos < untested_pos, "{next}");
        let next = apply_value(original, "texture_quality", "ultra").unwrap();
        let reflection_pos = next.find("reflection_quality = high").unwrap();
        let texture_pos = next.find("texture_quality = ultra").unwrap();
        let comment_pos = next.find("; trailing comment").unwrap();
        assert!(reflection_pos < texture_pos && texture_pos < comment_pos, "{next}");
        assert!(!next.contains("texture_quality = ultra\n\n"), "{next}");

        let empty = apply_value("", "upscaler", "fsr").unwrap();
        assert_eq!(empty, "[picture]\nupscaler = fsr\n");
        let no_section = apply_value("[other]\na = 1\n", "perf_alerts", "off").unwrap();
        assert!(no_section.ends_with("\n[picture]\nperf_alerts = off\n"), "{no_section}");
    }

    #[test]
    fn parse_reads_values_without_inline_comments_or_bom() {
        let values = parse_entries("\u{feff}[picture]\nperf_alerts = always ; inline\nupscaler = default\n");
        assert_eq!(values.get("perf_alerts").map(String::as_str), Some("always"));
        assert_eq!(values.get("upscaler").map(String::as_str), Some("default"));
    }

    #[test]
    fn write_and_read_round_trip_on_disk_preserving_unknown_keys() {
        let temp = tempfile::tempdir().unwrap();
        let path = settings_path(&temp.path().join("data"));
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, "[picture]\nperf_alerts = auto\n; note\n[extra]\nkeep = yes\n").unwrap();
        let written = write_at(&path, "texture_quality", "high").unwrap();
        assert!(written.exists);
        assert_eq!(written.values.get("texture_quality").map(String::as_str), Some("high"));
        assert_eq!(written.values.get("keep").map(String::as_str), Some("yes"));
        let text = fs::read_to_string(&path).unwrap();
        assert!(text.contains("; note\n"));
        assert!(text.contains("[extra]\nkeep = yes\n"));
        assert!(text.contains("[untested]\ntexture_quality = high\n"), "{text}");
        let read = read_at(&path).unwrap();
        assert_eq!(read.values.get("perf_alerts").map(String::as_str), Some("auto"));
        assert_eq!(read.values.get("texture_quality").map(String::as_str), Some("high"));

        // Missing file reports not found and is created on first write.
        let missing = temp.path().join("data").join("7952987A").join("none.ini");
        let read = read_at(&missing).unwrap();
        assert!(!read.exists && read.values.is_empty());
        write_at(&missing, "gamma", "15").unwrap();
        assert!(missing.is_file());
    }

    #[test]
    fn rejects_unknown_keys_and_bad_values() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("settings.ini");
        assert!(write_at(&path, "not_a_key", "1").is_err());
        assert!(write_at(&path, "gamma", "15; injected=1").is_err());
        assert!(write_at(&path, "gamma", "15\nbad").is_err());
        assert!(write_at(&path, "gamma", "").is_err());
        assert!(apply_value("", "resolution", "1920x1080").is_ok());
        assert!(write_at(&path, "gamma", "15").is_ok());
    }
}

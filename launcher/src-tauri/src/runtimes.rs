//! Audit, download, verify and import the three GTX runtimes.
//! Files live in `<runtime>\runtimes\{D3D12,sdl3,fsr}`.

use std::{
    fs,
    io::{Read, Write},
    path::{Path, PathBuf},
    time::{Duration, Instant},
};

use anyhow::{Context, Result, bail, ensure};
use reqwest::blocking::Client;
use serde::Serialize;
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter};

pub const MAX_DOWNLOAD: u64 = 512 * 1024 * 1024;
pub const RUNTIMES_DIR: &str = "runtimes";

struct Member {
    name: &'static str,
    source: &'static str,
    sha256: &'static str,
}

const fn member(name: &'static str, source: &'static str, sha256: &'static str) -> Member {
    Member { name, source, sha256 }
}

enum Source {
    Archive {
        url: &'static str,
        sha256: &'static str,
    },
    Files {
        base: &'static str,
    },
}

pub struct Package {
    pub id: &'static str,
    pub name: &'static str,
    pub version: &'static str,
    pub folder: &'static str,
    source: Source,
    members: &'static [Member],
}

/// Only the three runtimes the GTX 1080 Ti profile needs. RTX/DLSS-only
/// runtimes (DLSS, Ray Reconstruction, DLSS INT8, Streamline, MFG) are excluded.
pub const PACKAGES: &[Package] = &[
    Package {
        id: "d3d12",
        name: "Direct3D 12 Agility SDK",
        version: "1.620.2",
        folder: "D3D12",
        source: Source::Archive {
            url: "https://api.nuget.org/v3-flatcontainer/microsoft.direct3d.d3d12/1.620.2/microsoft.direct3d.d3d12.1.620.2.nupkg",
            sha256: "70489669C2BBEAF318B62D72B0AC3E753D521387BFC848C9763791C4E920BFCC",
        },
        members: &[
            member(
                "D3D12Core.dll",
                "build/native/bin/x64/D3D12Core.dll",
                "70A6D47D335B4A15180544C01A35B84474522A369DC582D85FE057313A3AEAA0",
            ),
            member(
                "LICENSE.txt",
                "LICENSE.txt",
                "C30B054818F141F016901BBB6260069BED3BDB0EE30BBAD52F389258EC1A50AF",
            ),
            member(
                "LICENSE-CODE.txt",
                "LICENSE-CODE.txt",
                "903DF5512F7D02609FED0C780A9B704F5A3EEB6E4D84EBE42A29845C81899A3C",
            ),
        ],
    },
    Package {
        id: "sdl3",
        name: "SDL3",
        version: "3.4.20",
        folder: "sdl3",
        source: Source::Archive {
            url: "https://github.com/libsdl-org/SDL/releases/download/release-3.4.20/SDL3-3.4.20-win32-x64.zip",
            sha256: "368BED8B24E44AD9EA372990814F2343FCFB9E468ABB7F8F4A3BC146C7304752",
        },
        members: &[
            member(
                "SDL3.dll",
                "SDL3.dll",
                "66844F10251CC1C10619ED5D8E4E3224F564900EE6D69BA87D63DE782ADDAE40",
            ),
            member(
                "sdl3-license.txt",
                "LICENSE.txt",
                "1C040B8271B37E5076359F8FD54240E371114112924D2DF81EF87C7D6A1DFDFD",
            ),
        ],
    },
    Package {
        id: "fsr",
        name: "AMD FidelityFX (FSR)",
        version: "2.4.0",
        folder: "fsr",
        source: Source::Files {
            base: "https://github.com/GPUOpen-LibrariesAndSDKs/FidelityFX-SDK/raw/7539ae8b6568ad29ed78a753404351daf3b5cca7/Kits/FidelityFX",
        },
        members: &[
            member(
                "amd_fidelityfx_loader_dx12.dll",
                "signedbin/amd_fidelityfx_loader_dx12.dll",
                "E2191D3C0828BE45EB8AFFD4E3EC0378F2293ADC345B772A7170EDCF3B021ECB",
            ),
            member(
                "amd_fidelityfx_upscaler_dx12.dll",
                "signedbin/amd_fidelityfx_upscaler_dx12.dll",
                "AAD4FCCCCB29084A655F9A4F9F613BD22C8C03FB4A0F8840148CC6543B4CCACE",
            ),
            member(
                "amd_fidelityfx_framegeneration_dx12.dll",
                "signedbin/amd_fidelityfx_framegeneration_dx12.dll",
                "E6843252F58B0341A0D80F6A20BC0D840643EE95BC48C22CAC08745344577BB6",
            ),
            member(
                "LICENSE.md",
                "docs/license.md",
                "32357259B965D6A8001E9E508BA60EDA6034027C5923A7D226FFBAFF813C2BFB",
            ),
        ],
    },
];

#[derive(Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum State {
    Verified,
    Missing,
    Mismatch,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeStatus {
    pub id: &'static str,
    pub name: &'static str,
    pub version: &'static str,
    pub folder: &'static str,
    pub path: String,
    pub status: State,
    pub missing: Vec<&'static str>,
    pub mismatched: Vec<&'static str>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeAudit {
    pub root: String,
    pub runtimes_dir: String,
    pub verified: usize,
    pub total: usize,
    pub runtimes: Vec<RuntimeStatus>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeProgress {
    pub id: Option<&'static str>,
    pub message: String,
}

fn hash_file(path: &Path, limit: u64) -> Result<String> {
    let file = fs::File::open(path).with_context(|| format!("Opening {}", path.display()))?;
    let mut hash = Sha256::new();
    let mut limited = file.take(limit + 1);
    let mut buffer = vec![0u8; 64 * 1024];
    let mut bytes = 0u64;
    loop {
        let read = limited.read(&mut buffer)?;
        if read == 0 {
            break;
        }
        bytes += read as u64;
        hash.update(&buffer[..read]);
    }
    ensure!(bytes <= limit, "File exceeds the size limit: {}", path.display());
    let digest = hash.finalize();
    Ok(digest.iter().map(|byte| format!("{byte:02x}")).collect())
}

fn matches(path: &Path, member: &Member) -> bool {
    hash_file(path, MAX_DOWNLOAD)
        .is_ok_and(|actual| actual.eq_ignore_ascii_case(member.sha256))
}

pub fn package(id: &str) -> Result<&'static Package> {
    PACKAGES
        .iter()
        .find(|package| package.id == id)
        .context("Unknown runtime")
}

fn status(runtimes: &Path, package: &Package) -> RuntimeStatus {
    let dir = runtimes.join(package.folder);
    let mut missing = Vec::new();
    let mut mismatched = Vec::new();
    for member in package.members {
        let file = dir.join(member.name);
        if !file.is_file() {
            missing.push(member.name);
        } else if fs::metadata(&file).map_or(true, |meta| meta.len() == 0) || !matches(&file, member) {
            mismatched.push(member.name);
        }
    }
    let state = if !missing.is_empty() {
        State::Missing
    } else if !mismatched.is_empty() {
        State::Mismatch
    } else {
        State::Verified
    };
    RuntimeStatus {
        id: package.id,
        name: package.name,
        version: package.version,
        folder: package.folder,
        path: dir.display().to_string(),
        status: state,
        missing,
        mismatched,
    }
}

pub fn audit(runtimes: &Path) -> RuntimeAudit {
    let items = PACKAGES
        .iter()
        .map(|package| status(runtimes, package))
        .collect::<Vec<_>>();
    let root = runtimes
        .parent()
        .filter(|parent| !parent.as_os_str().is_empty())
        .unwrap_or(runtimes);
    RuntimeAudit {
        root: root.display().to_string(),
        runtimes_dir: runtimes.display().to_string(),
        verified: items.iter().filter(|item| item.status == State::Verified).count(),
        total: items.len(),
        runtimes: items,
    }
}

/// Names of the runtimes with at least one required file missing on disk.
pub fn missing_names(runtimes: &Path) -> Vec<&'static str> {
    PACKAGES
        .iter()
        .filter(|package| {
            package
                .members
                .iter()
                .any(|member| !runtimes.join(package.folder).join(member.name).is_file())
        })
        .map(|package| package.name)
        .collect()
}

/// Remove stale staging folders left in `<runtime>\runtimes` by older builds.
fn cleanup_stale_staging(runtimes: &Path) {
    let Ok(entries) = fs::read_dir(runtimes) else {
        return;
    };
    for entry in entries.flatten() {
        let file_name = entry.file_name();
        let name = file_name.to_string_lossy();
        if name.starts_with(".tmp") && entry.path().is_dir() {
            let _ = fs::remove_dir_all(entry.path());
        }
    }
}

fn emit(app: &AppHandle, id: Option<&'static str>, message: impl Into<String>) {
    let _ = app.emit(
        "gtx-runtimes",
        RuntimeProgress {
            id,
            message: message.into(),
        },
    );
}

fn client() -> Result<Client> {
    Client::builder()
        .https_only(true)
        .connect_timeout(Duration::from_secs(15))
        .timeout(Duration::from_secs(900))
        .user_agent("Vodka-GTX-Launcher")
        .build()
        .context("Creating the download client")
}

fn cleanup_download_files(part: &Path, archive: Option<&Path>) {
    let _ = fs::remove_file(part);
    if let Some(archive) = archive {
        let _ = fs::remove_file(archive);
    }
}

fn download_part(
    app: &AppHandle,
    client: &Client,
    package: &Package,
    url: &str,
    part: &Path,
    display_name: &str,
) -> Result<()> {
    let _ = fs::remove_file(part);
    let result = (|| -> Result<()> {
        emit(app, Some(package.id), format!("Downloading {display_name}…"));
        let mut response = client
            .get(url)
            .send()
            .map_err(|error| anyhow::anyhow!("Could not download {display_name} ({error})"))?;
        let status = response.status();
        ensure!(
            status.is_success(),
            "Could not download {display_name} (HTTP {status})"
        );
        let expected_len = response.content_length();
        ensure!(
            expected_len.is_none_or(|bytes| bytes > 0 && bytes <= MAX_DOWNLOAD),
            "{display_name} exceeds the download size limit"
        );
        let mut file = fs::File::create(part)
            .with_context(|| format!("Creating {}", part.display()))?;
        let mut buffer = vec![0u8; 128 * 1024];
        let mut bytes = 0u64;
        let mut last = Instant::now();
        loop {
            let read = response
                .read(&mut buffer)
                .map_err(|error| anyhow::anyhow!("Download of {display_name} failed ({error})"))?;
            if read == 0 {
                break;
            }
            bytes += read as u64;
            ensure!(
                bytes <= MAX_DOWNLOAD,
                "{display_name} exceeds the download size limit"
            );
            file.write_all(&buffer[..read])?;
            if last.elapsed() >= Duration::from_millis(150) {
                emit(
                    app,
                    Some(package.id),
                    format!("Downloading {display_name} ({} KB)…", bytes / 1024),
                );
                last = Instant::now();
            }
        }
        file.flush()?;
        file.sync_all()?;
        drop(file);
        let written = fs::metadata(part)
            .with_context(|| format!("Checking downloaded {display_name}"))?
            .len();
        ensure!(written > 0, "{display_name} download was empty");
        ensure!(
            expected_len.is_none_or(|expected| expected == written),
            "{display_name} download was incomplete ({written} of {} bytes)",
            expected_len.unwrap_or(written)
        );
        Ok(())
    })();
    if result.is_err() {
        let _ = fs::remove_file(part);
    }
    result
}

/// Verify the downloaded `.part` file against the pinned archive SHA-256 and
/// rename it to `.zip` before extraction. Any failure removes both files.
fn finalize_archive(part: &Path, archive: &Path, expected_sha256: &str) -> Result<()> {
    let result = (|| -> Result<()> {
        let actual = hash_file(part, MAX_DOWNLOAD)?;
        ensure!(
            actual.eq_ignore_ascii_case(expected_sha256),
            "SHA-256 mismatch for the downloaded archive"
        );
        if archive.exists() {
            fs::remove_file(archive)
                .with_context(|| format!("Removing old archive {}", archive.display()))?;
        }
        fs::rename(part, archive)
            .with_context(|| format!("Renaming {} to {}", part.display(), archive.display()))?;
        Ok(())
    })();
    if result.is_err() {
        cleanup_download_files(part, Some(archive));
    }
    result
}

fn download_archive(
    app: &AppHandle,
    client: &Client,
    package: &Package,
    url: &str,
    expected_sha256: &str,
    staging: &Path,
) -> Result<PathBuf> {
    let part = staging.join("archive.part");
    let archive = staging.join("archive.zip");
    cleanup_download_files(&part, Some(&archive));
    let result = (|| -> Result<PathBuf> {
        download_part(
            app,
            client,
            package,
            url,
            &part,
            &format!("{} archive", package.name),
        )?;
        finalize_archive(&part, &archive, expected_sha256)?;
        Ok(archive.clone())
    })();
    if result.is_err() {
        cleanup_download_files(&part, Some(&archive));
    }
    result
}

fn download_verified_file(
    app: &AppHandle,
    client: &Client,
    package: &Package,
    url: &str,
    dest: &Path,
    member: &Member,
    staging: &Path,
) -> Result<PathBuf> {
    let part = staging.join(format!("{}.part", member.name));
    cleanup_download_files(&part, Some(dest));
    let result = (|| -> Result<PathBuf> {
        download_part(app, client, package, url, &part, member.name)?;
        let meta = fs::metadata(&part)
            .with_context(|| format!("Checking downloaded {}", member.name))?;
        ensure!(meta.is_file() && meta.len() > 0, "Downloaded {} is empty", member.name);
        ensure!(
            matches(&part, member),
            "SHA-256 mismatch for downloaded {}",
            member.name
        );
        fs::rename(&part, dest)
            .with_context(|| format!("Finalizing downloaded {}", member.name))?;
        Ok(dest.to_path_buf())
    })();
    if result.is_err() {
        cleanup_download_files(&part, Some(dest));
    }
    result
}

fn normalize_zip_path(path: &str) -> String {
    path.replace('\\', "/")
        .trim_start_matches("./")
        .trim_start_matches('/')
        .to_ascii_lowercase()
}

/// Extract one required member from a zip/nupkg archive into a staging file.
/// Matches the exact path or a nested path ending in the expected source path.
/// Returns `Ok(false)` when the archive does not contain that member.
fn extract_zip_member(archive: &Path, source: &str, dest: &Path) -> Result<bool> {
    let file = fs::File::open(archive)
        .with_context(|| format!("Opening archive {}", archive.display()))?;
    let mut zip = zip::ZipArchive::new(file)
        .with_context(|| format!("Reading archive {}", archive.display()))?;
    let wanted = normalize_zip_path(source);
    let suffix = format!("/{wanted}");
    let mut exact = None;
    let mut nested = None;
    for index in 0..zip.len() {
        let name = {
            let entry = zip
                .by_index_raw(index)
                .with_context(|| format!("Reading archive {}", archive.display()))?;
            entry.name().to_owned()
        };
        let normalized = normalize_zip_path(&name);
        if normalized == wanted {
            exact = Some(index);
            break;
        }
        if nested.is_none() && normalized.ends_with(&suffix) {
            nested = Some(index);
        }
    }
    let Some(index) = exact.or(nested) else {
        return Ok(false);
    };
    let mut entry = zip
        .by_index(index)
        .with_context(|| format!("Reading archive {}", archive.display()))?;
    ensure!(!entry.is_dir(), "Archive entry {source} is a folder, not a file");
    ensure!(entry.size() > 0, "Archive entry {source} is empty");
    ensure!(
        entry.size() <= MAX_DOWNLOAD,
        "Archive entry {source} exceeds the size limit"
    );
    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent)?;
    }
    let mut out = fs::File::create(dest)
        .with_context(|| format!("Creating extracted file {}", dest.display()))?;
    let mut limited = (&mut entry).take(MAX_DOWNLOAD + 1);
    let copied = std::io::copy(&mut limited, &mut out)
        .with_context(|| format!("Extracting {source} from {}", archive.display()))?;
    out.flush()?;
    ensure!(
        copied > 0 && copied <= MAX_DOWNLOAD,
        "Archive entry {source} is empty or exceeds the size limit"
    );
    Ok(true)
}

fn is_zip_archive(path: &Path) -> bool {
    let Ok(mut file) = fs::File::open(path) else {
        return false;
    };
    let mut magic = [0u8; 4];
    if file.read_exact(&mut magic).is_err() {
        return false;
    }
    matches!(&magic, b"PK\x03\x04" | b"PK\x05\x06" | b"PK\x07\x08")
}

fn place(source: &Path, dest: &Path) -> Result<()> {
    let meta = fs::metadata(source)
        .with_context(|| format!("Checking {}", source.display()))?;
    ensure!(
        meta.is_file() && meta.len() > 0,
        "Runtime file is missing or empty: {}",
        source.display()
    );
    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent)?;
    }
    let part = dest.with_extension("part");
    let result = (|| -> Result<()> {
        fs::copy(source, &part).with_context(|| format!("Copying {}", source.display()))?;
        if dest.exists() {
            fs::remove_file(dest).with_context(|| format!("Replacing {}", dest.display()))?;
        }
        fs::rename(&part, dest).with_context(|| format!("Installing {}", dest.display()))?;
        Ok(())
    })();
    if result.is_err() {
        let _ = fs::remove_file(&part);
    }
    result
}

fn install_package(
    app: &AppHandle,
    client: &Client,
    runtimes: &Path,
    package: &Package,
    force: bool,
) -> Result<()> {
    let dir = runtimes.join(package.folder);
    fs::create_dir_all(&dir)?;
    // Keep all temporary downloads and extraction work outside the runtimes folder.
    let staging = tempfile::tempdir().context("Creating the runtime staging folder")?;
    let current = status(runtimes, package);
    if !force && current.status == State::Verified {
        return Ok(());
    }
    let mut needed: Vec<&Member> = if force {
        package.members.iter().collect()
    } else {
        package
            .members
            .iter()
            .filter(|member| {
                current.missing.contains(&member.name)
                    || current.mismatched.contains(&member.name)
            })
            .collect()
    };
    if needed.is_empty() {
        return Ok(());
    }
    needed.sort_by_key(|member| member.name);
    match &package.source {
        Source::Archive { url, sha256 } => {
            let archive = download_archive(app, client, package, url, sha256, staging.path())?;
            emit(app, Some(package.id), format!("Extracting {}…", package.name));
            let extracted = staging.path().join("extracted");
            fs::create_dir_all(&extracted)?;
            for member in &needed {
                let source = extracted.join(member.name);
                ensure!(
                    extract_zip_member(&archive, member.source, &source)?,
                    "The archive does not contain {}",
                    member.source
                );
                let meta = fs::metadata(&source)
                    .with_context(|| format!("Checking extracted {}", member.name))?;
                ensure!(
                    meta.is_file() && meta.len() > 0,
                    "Extracted {} is empty",
                    member.name
                );
                ensure!(
                    matches(&source, member),
                    "SHA-256 mismatch for {} in the downloaded archive",
                    member.name
                );
                place(&source, &dir.join(member.name))?;
            }
        }
        Source::Files { base } => {
            for member in &needed {
                let file = staging.path().join(member.name);
                let downloaded = download_verified_file(
                    app,
                    client,
                    package,
                    &format!("{base}/{}", member.source),
                    &file,
                    member,
                    staging.path(),
                )?;
                place(&downloaded, &dir.join(member.name))?;
            }
        }
    }
    Ok(())
}

/// Download and install every missing or mismatched runtime file.
pub fn download_all(app: &AppHandle, runtimes: &Path) -> Result<RuntimeAudit> {
    fs::create_dir_all(runtimes)?;
    cleanup_stale_staging(runtimes);
    let client = client()?;
    let mut errors = Vec::new();
    for package in PACKAGES {
        if status(runtimes, package).status == State::Verified {
            continue;
        }
        if let Err(error) = install_package(app, &client, runtimes, package, false) {
            errors.push(format!("{}: {error:#}", package.name));
        }
    }
    emit(app, None, "");
    ensure!(errors.is_empty(), "{}", errors.join("\n"));
    Ok(audit(runtimes))
}

/// Download, verify and extract one runtime. With `force`, files are replaced
/// even when the current copy is already verified (Re-download).
pub fn download_one(app: &AppHandle, runtimes: &Path, id: &str, force: bool) -> Result<RuntimeAudit> {
    let package = package(id)?;
    fs::create_dir_all(runtimes)?;
    cleanup_stale_staging(runtimes);
    let client = client()?;
    let result = install_package(app, &client, runtimes, package, force);
    emit(app, None, "");
    result?;
    Ok(audit(runtimes))
}

/// Import local runtime files or archives for one runtime. Only files that match
/// a pinned SHA-256 are installed.
pub fn import(app: &AppHandle, runtimes: &Path, id: &str, files: &[PathBuf]) -> Result<RuntimeAudit> {
    let package = package(id)?;
    ensure!(!files.is_empty(), "Choose at least one runtime file.");
    fs::create_dir_all(runtimes)?;
    cleanup_stale_staging(runtimes);
    let dir = runtimes.join(package.folder);
    fs::create_dir_all(&dir)?;
    let staging = tempfile::tempdir().context("Creating the runtime staging folder")?;
    for (index, file) in files.iter().enumerate() {
        let display = file
            .file_name()
            .context("Missing file name")?
            .to_string_lossy()
            .into_owned();
        emit(app, Some(package.id), format!("Verifying {display}…"));
        let actual = hash_file(file, MAX_DOWNLOAD)?;
        if let Some(member) = package
            .members
            .iter()
            .find(|member| actual.eq_ignore_ascii_case(member.sha256))
        {
            place(file, &dir.join(member.name))?;
            continue;
        }
        if is_zip_archive(file) {
            let extracted = staging.path().join(format!("import-{index}"));
            fs::create_dir_all(&extracted)?;
            let mut imported = false;
            for member in package.members {
                let source = extracted.join(member.name);
                if !extract_zip_member(file, member.source, &source)? {
                    continue;
                }
                let meta = fs::metadata(&source)
                    .with_context(|| format!("Checking imported {}", member.name))?;
                if !meta.is_file() || meta.len() == 0 || !matches(&source, member) {
                    continue;
                }
                place(&source, &dir.join(member.name))?;
                imported = true;
            }
            ensure!(
                imported,
                "{display} does not contain verified files for {}",
                package.name
            );
        } else {
            bail!(
                "SHA-256 mismatch: {display} is not a verified file for {}.",
                package.name
            );
        }
    }
    emit(app, None, "");
    Ok(audit(runtimes))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_three_gtx_runtimes_are_listed() {
        let ids: Vec<&str> = PACKAGES.iter().map(|package| package.id).collect();
        assert_eq!(ids, ["d3d12", "sdl3", "fsr"]);
        let folders: Vec<&str> = PACKAGES.iter().map(|package| package.folder).collect();
        assert_eq!(folders, ["D3D12", "sdl3", "fsr"]);
    }

    #[test]
    fn audit_reports_missing_mismatch_and_verified() {
        let temp = tempfile::tempdir().unwrap();
        let runtimes = temp.path().join(RUNTIMES_DIR);
        let empty = audit(&runtimes);
        assert_eq!(empty.total, 3);
        assert_eq!(empty.verified, 0);
        assert_eq!(empty.runtimes_dir, runtimes.display().to_string());
        assert!(empty.runtimes.iter().all(|item| item.status == State::Missing));

        let sdl = runtimes.join("sdl3");
        fs::create_dir_all(&sdl).unwrap();
        fs::write(sdl.join("SDL3.dll"), b"wrong").unwrap();
        fs::write(sdl.join("sdl3-license.txt"), b"wrong").unwrap();
        let checked = audit(&runtimes);
        let item = checked.runtimes.iter().find(|item| item.id == "sdl3").unwrap();
        assert!(item.status == State::Mismatch);
        assert_eq!(item.mismatched.len(), 2);
        assert_eq!(checked.verified, 0);
        // Presence guard: SDL3 files exist (but mismatch), D3D12 and FSR are missing.
        let missing = missing_names(&runtimes);
        assert!(missing.contains(&"Direct3D 12 Agility SDK"));
        assert!(missing.contains(&"AMD FidelityFX (FSR)"));
        assert!(!missing.contains(&"SDL3"));
    }

    #[test]
    fn archive_extraction_handles_nested_entries_and_part_rename() {
        use std::io::Cursor;

        let temp = tempfile::tempdir().unwrap();
        let mut buffer = Cursor::new(Vec::new());
        {
            let mut writer = zip::ZipWriter::new(&mut buffer);
            let options = zip::write::SimpleFileOptions::default()
                .compression_method(zip::CompressionMethod::Stored);
            writer
                .start_file("pkg/nested/build/native/bin/x64/D3D12Core.dll", options)
                .unwrap();
            writer.write_all(b"nested dll").unwrap();
            writer
                .start_file("pkg/nested/LICENSE.txt", options)
                .unwrap();
            writer.write_all(b"license").unwrap();
            writer.finish().unwrap();
        }
        let bytes = buffer.into_inner();

        // Download pipeline: verify archive.part, then rename to archive.zip.
        let part = temp.path().join("archive.part");
        fs::write(&part, &bytes).unwrap();
        let digest = hash_file(&part, MAX_DOWNLOAD).unwrap();
        let archive = temp.path().join("archive.zip");
        finalize_archive(&part, &archive, &digest).unwrap();
        assert!(!part.exists());
        assert!(archive.is_file());

        // Nested archive folder is matched by the required trailing path.
        let extracted = temp.path().join("extracted").join("D3D12Core.dll");
        assert!(
            extract_zip_member(&archive, "build/native/bin/x64/D3D12Core.dll", &extracted).unwrap()
        );
        assert_eq!(fs::read(&extracted).unwrap(), b"nested dll");
        assert!(
            !extract_zip_member(&archive, "missing/Other.dll", &temp.path().join("none.dll"))
                .unwrap()
        );

        // A SHA-256 mismatch removes the .part and does not create archive.zip.
        let bad_part = temp.path().join("bad.part");
        fs::write(&bad_part, &bytes).unwrap();
        let bad_archive = temp.path().join("bad.zip");
        let error = finalize_archive(&bad_part, &bad_archive, &"0".repeat(64)).unwrap_err();
        assert!(error.to_string().contains("SHA-256 mismatch"));
        assert!(!bad_part.exists());
        assert!(!bad_archive.exists());
    }
}

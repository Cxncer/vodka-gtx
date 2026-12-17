//! Audit, download, verify and import the three GTX runtimes.
//! Files live in `<runtime>\runtimes\{D3D12,sdl3,fsr}`.

use std::{
    fs,
    io::{Read, Write},
    path::{Path, PathBuf},
    process::Command,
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
    Archive { url: &'static str },
    Files { base: &'static str },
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
        } else if !matches(&file, member) {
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

fn download(app: &AppHandle, client: &Client, package: &Package, url: &str, dest: &Path) -> Result<()> {
    let name = dest
        .file_name()
        .context("Download has no file name")?
        .to_string_lossy()
        .into_owned();
    emit(app, Some(package.id), format!("Downloading {name}…"));
    let mut response = client
        .get(url)
        .send()
        .and_then(reqwest::blocking::Response::error_for_status)
        .map_err(|error| anyhow::anyhow!("Could not download {name} ({error})"))?;
    ensure!(
        response.content_length().is_none_or(|bytes| bytes <= MAX_DOWNLOAD),
        "{name} exceeds the download size limit"
    );
    let mut file = fs::File::create(dest).with_context(|| format!("Creating {}", dest.display()))?;
    let mut buffer = vec![0u8; 128 * 1024];
    let mut bytes = 0u64;
    let mut last = Instant::now();
    loop {
        let read = response
            .read(&mut buffer)
            .map_err(|error| anyhow::anyhow!("Download of {name} failed ({error})"))?;
        if read == 0 {
            break;
        }
        bytes += read as u64;
        ensure!(bytes <= MAX_DOWNLOAD, "{name} exceeds the download size limit");
        file.write_all(&buffer[..read])?;
        if last.elapsed() >= Duration::from_millis(150) {
            emit(
                app,
                Some(package.id),
                format!("Downloading {name} ({} KB)…", bytes / 1024),
            );
            last = Instant::now();
        }
    }
    file.flush()?;
    Ok(())
}

fn source_path(dir: &Path, source: &str) -> PathBuf {
    source.split('/').fold(dir.to_path_buf(), |path, part| path.join(part))
}

#[cfg(windows)]
fn extract_archive(archive: &Path, dest: &Path) -> Result<()> {
    use std::os::windows::process::CommandExt;
    fs::create_dir_all(dest)?;
    let archive = archive.display().to_string().replace('\'', "''");
    let dest = dest.display().to_string().replace('\'', "''");
    let script = format!(
        "Expand-Archive -LiteralPath '{archive}' -DestinationPath '{dest}' -Force"
    );
    let output = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command", &script])
        .creation_flags(0x0800_0000)
        .output()
        .context("Starting PowerShell to extract the archive")?;
    ensure!(
        output.status.success(),
        "Could not extract {}: {}",
        archive,
        String::from_utf8_lossy(&output.stderr).trim()
    );
    Ok(())
}

#[cfg(not(windows))]
fn extract_archive(_archive: &Path, _dest: &Path) -> Result<()> {
    bail!("Archive extraction is supported on Windows only.")
}

fn place(source: &Path, dest: &Path) -> Result<()> {
    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent)?;
    }
    let part = dest.with_extension("part");
    fs::copy(source, &part).with_context(|| format!("Copying {}", source.display()))?;
    if dest.exists() {
        fs::remove_file(dest).with_context(|| format!("Replacing {}", dest.display()))?;
    }
    fs::rename(&part, dest).with_context(|| format!("Installing {}", dest.display()))?;
    Ok(())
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
    let staging = tempfile::tempdir_in(runtimes)?;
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
        Source::Archive { url } => {
            let archive = staging.path().join("archive.part");
            download(app, client, package, url, &archive)?;
            emit(app, Some(package.id), format!("Extracting {}…", package.name));
            let extracted = staging.path().join("extracted");
            extract_archive(&archive, &extracted)?;
            for member in &needed {
                let source = source_path(&extracted, member.source);
                ensure!(
                    source.is_file(),
                    "The archive does not contain {}",
                    member.source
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
                download(app, client, package, &format!("{base}/{}", member.source), &file)?;
                ensure!(
                    matches(&file, member),
                    "SHA-256 mismatch for downloaded {}",
                    member.name
                );
                place(&file, &dir.join(member.name))?;
            }
        }
    }
    Ok(())
}

/// Download and install every missing or mismatched runtime file.
pub fn download_all(app: &AppHandle, runtimes: &Path) -> Result<RuntimeAudit> {
    fs::create_dir_all(runtimes)?;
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
    let dir = runtimes.join(package.folder);
    fs::create_dir_all(&dir)?;
    let staging = tempfile::tempdir_in(runtimes)?;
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
        let lower = display.to_ascii_lowercase();
        if lower.ends_with(".zip") || lower.ends_with(".nupkg") {
            let extracted = staging.path().join(format!("import-{index}"));
            extract_archive(file, &extracted)?;
            let mut imported = false;
            for member in package.members {
                let source = source_path(&extracted, member.source);
                if source.is_file() && matches(&source, member) {
                    place(&source, &dir.join(member.name))?;
                    imported = true;
                }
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
}

//! Safe, notify-only GitHub Releases check for Vodka GTX.
//! It reads release metadata and opens the release page in the browser.
//! It never downloads or replaces executables or config files.

use std::{
    path::Path,
    process::Command,
    time::Duration,
};

use anyhow::{Context, Result, bail, ensure};
use serde::{Deserialize, Serialize};

pub const CURRENT_VERSION: &str = env!("CARGO_PKG_VERSION");

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub release_name: String,
    pub release_url: String,
    pub notes: String,
    pub published_at: String,
}

#[derive(Deserialize)]
struct GitHubRelease {
    tag_name: String,
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    body: Option<String>,
    html_url: String,
    #[serde(default)]
    published_at: Option<String>,
    #[serde(default)]
    draft: bool,
    #[serde(default)]
    prerelease: bool,
}

pub fn validate_repo(repo: &str) -> Result<()> {
    let parts: Vec<&str> = repo.split('/').collect();
    let valid = parts.len() == 2
        && parts.iter().all(|part| {
            !part.is_empty()
                && *part != "."
                && *part != ".."
                && !part.contains("..")
                && part
                    .chars()
                    .all(|ch| ch.is_ascii_alphanumeric() || matches!(ch, '_' | '-' | '.'))
        });
    ensure!(valid, "The update repository must look like owner/repo.");
    Ok(())
}

pub fn parse_version(raw: &str) -> Option<(u64, u64, u64)> {
    let mut text = raw.trim();
    if let Some(rest) = text.strip_prefix('v').or_else(|| text.strip_prefix('V')) {
        text = rest;
    }
    let text = text.split('+').next()?.split('-').next()?;
    let parts: Vec<&str> = text.split('.').collect();
    if parts.is_empty() || parts.len() > 3 {
        return None;
    }
    let mut numbers = [0u64; 3];
    for (index, part) in parts.iter().enumerate() {
        if part.is_empty() || !part.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
        numbers[index] = part.parse().ok()?;
    }
    Some((numbers[0], numbers[1], numbers[2]))
}

pub fn is_newer(current: &str, latest: &str) -> bool {
    match (parse_version(current), parse_version(latest)) {
        (Some(current), Some(latest)) => latest > current,
        _ => false,
    }
}

fn http_client() -> Result<reqwest::blocking::Client> {
    reqwest::blocking::Client::builder()
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(20))
        .user_agent(format!("Vodka-GTX-Launcher/{CURRENT_VERSION}"))
        .build()
        .context("Creating the HTTP client for the release check")
}

/// Read the latest public release of `repo`. No files are written.
pub fn check_update(repo: &str) -> Result<UpdateInfo> {
    validate_repo(repo)?;
    let url = format!("https://api.github.com/repos/{repo}/releases/latest");
    let response = http_client()?
        .get(&url)
        .header("Accept", "application/vnd.github+json")
        .header("X-GitHub-Api-Version", "2022-11-28")
        .send()
        .with_context(|| format!("Checking GitHub releases for {repo}"))?;
    if response.status() == reqwest::StatusCode::NOT_FOUND {
        bail!("No releases found at github.com/{repo} yet.");
    }
    ensure!(
        response.status().is_success(),
        "GitHub returned HTTP {} for github.com/{repo}.",
        response.status().as_u16()
    );
    let release: GitHubRelease = response
        .json()
        .with_context(|| format!("Reading release metadata for {repo}"))?;
    ensure!(!release.draft, "The latest release is a draft.");
    let latest_version = release
        .tag_name
        .trim_start_matches(['v', 'V'])
        .to_owned();
    ensure!(
        release.html_url.starts_with("https://github.com/"),
        "Unexpected release page URL."
    );
    let release_name = release
        .name
        .filter(|name| !name.trim().is_empty())
        .unwrap_or_else(|| release.tag_name.clone());
    Ok(UpdateInfo {
        current_version: CURRENT_VERSION.to_owned(),
        update_available: !release.prerelease && is_newer(CURRENT_VERSION, &latest_version),
        latest_version,
        release_name,
        release_url: release.html_url,
        notes: release.body.unwrap_or_default(),
        published_at: release.published_at.unwrap_or_default(),
    })
}

/// Open a web page for the release or credits. Only github.com URLs are allowed.
pub fn open_url(url: &str) -> Result<()> {
    ensure!(
        url.starts_with("https://github.com/"),
        "Only GitHub links can be opened from the launcher."
    );
    ensure!(
        !url.chars().any(|ch| ch.is_whitespace() || ch.is_control()),
        "The link contains unsupported characters."
    );
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        Command::new("cmd")
            .args(["/C", "start", "", url])
            .creation_flags(0x0800_0000)
            .spawn()
            .context("Opening the link in your browser")?;
    }
    #[cfg(not(windows))]
    {
        Command::new("xdg-open")
            .arg(url)
            .spawn()
            .context("Opening the link in your browser")?;
    }
    Ok(())
}

/// Open a folder in Explorer / file manager.
pub fn open_folder(path: &Path) -> Result<()> {
    ensure!(path.is_absolute(), "Choose an absolute folder path.");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let explorer = std::env::var_os("WINDIR")
            .map(|dir| std::path::PathBuf::from(dir).join("explorer.exe"))
            .unwrap_or_else(|| "explorer.exe".into());
        Command::new(explorer)
            .arg(path)
            .creation_flags(0x0800_0000)
            .spawn()
            .context("Opening the folder with Explorer")?;
    }
    #[cfg(not(windows))]
    {
        Command::new("xdg-open")
            .arg(path)
            .spawn()
            .context("Opening the folder")?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn repo_slug_validation_blocks_urls_and_extra_parts() {
        assert!(validate_repo("Cxncer/vodka-gtx").is_ok());
        assert!(validate_repo("Cxncer/vodka_gtx.v2").is_ok());
        for bad in ["", "Cxncer", "Cxncer/", "/vodka", "a/b/c", "https://github.com/a/b", "a b/c", "a/.."] {
            assert!(validate_repo(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn version_comparison_is_numeric() {
        assert!(is_newer("0.1.0", "v0.2.0"));
        assert!(is_newer("0.1.0", "1.0"));
        assert!(!is_newer("0.10.0", "0.9.0"));
        assert!(!is_newer("0.1.0", "0.1.0"));
        assert!(!is_newer("0.1.0", "not-a-version"));
        assert_eq!(parse_version("v1.2.3-rc.1+build"), Some((1, 2, 3)));
    }

    #[test]
    fn open_url_only_allows_github_links() {
        for bad in [
            "https://example.com/release",
            "http://github.com/Cxncer/vodka-gtx",
            "https://github.com.evil.example/x",
            "javascript:alert(1)",
            "https://github.com/Cxncer/vodka-gtx/releases/tag/v1\n",
            "",
        ] {
            assert!(open_url(bad).is_err(), "{bad:?}");
        }
    }
}

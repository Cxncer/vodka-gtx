//! Detect Windows, CPU, GPU, RAM and storage from the local machine.
//! PSU model/wattage is not exposed by standard Windows APIs, so it reports
//! "N/A" and the launcher allows a manual override.

use serde::Serialize;

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemSpecs {
    pub os: String,
    pub cpu: String,
    pub gpu: String,
    pub ram: String,
    pub storage: String,
    pub psu: String,
}

impl Default for SystemSpecs {
    fn default() -> Self {
        Self {
            os: "N/A".into(),
            cpu: "N/A".into(),
            gpu: "N/A".into(),
            ram: "N/A".into(),
            storage: "N/A".into(),
            psu: "N/A".into(),
        }
    }
}

fn clean(value: &str) -> String {
    value.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn format_gb(bytes: u64) -> String {
    let gb = bytes as f64 / (1024.0 * 1024.0 * 1024.0);
    if gb >= 100.0 {
        format!("{gb:.0} GB")
    } else {
        let text = format!("{gb:.1}");
        format!("{} GB", text.trim_end_matches('0').trim_end_matches('.'))
    }
}

#[derive(Default)]
struct Raw {
    os: String,
    os_build: String,
    cpu: String,
    cores: String,
    threads: String,
    gpu: String,
    ram: Option<u64>,
    disks: Vec<(String, u64, u64)>,
}

fn parse_output(text: &str) -> SystemSpecs {
    let mut raw = Raw::default();
    for line in text.lines() {
        let Some((key, value)) = line.trim().split_once('=') else {
            continue;
        };
        let value = value.trim();
        match key {
            "OS" => raw.os = value.to_owned(),
            "OSBUILD" => raw.os_build = value.to_owned(),
            "CPU" => raw.cpu = value.to_owned(),
            "CORES" => raw.cores = value.to_owned(),
            "THREADS" => raw.threads = value.to_owned(),
            "GPU" => raw.gpu = value.to_owned(),
            "RAM" => raw.ram = value.parse().ok(),
            "DISK" => {
                let mut parts = value.split('|');
                if let (Some(device), Some(size), Some(free)) =
                    (parts.next(), parts.next(), parts.next())
                    && let (Ok(size), Ok(free)) = (size.parse::<u64>(), free.parse::<u64>())
                {
                    raw.disks.push((device.to_owned(), size, free));
                }
            }
            _ => {}
        }
    }

    let os = {
        let caption = clean(&raw.os);
        let caption = caption.strip_prefix("Microsoft ").unwrap_or(&caption);
        if caption.is_empty() {
            "Windows".to_owned()
        } else if raw.os_build.is_empty() {
            caption.to_owned()
        } else {
            format!("{caption} (build {})", raw.os_build)
        }
    };
    let cpu_name = clean(&raw.cpu);
    let cpu = if cpu_name.is_empty() {
        "N/A".to_owned()
    } else if !raw.cores.is_empty() && !raw.threads.is_empty() {
        format!("{cpu_name} ({}C/{}T)", raw.cores, raw.threads)
    } else {
        cpu_name
    };
    let gpu = {
        let value = clean(&raw.gpu);
        if value.is_empty() { "N/A".to_owned() } else { value }
    };
    let ram = raw.ram.filter(|bytes| *bytes > 0).map(format_gb).unwrap_or_else(|| "N/A".into());
    let storage = if raw.disks.is_empty() {
        "N/A".to_owned()
    } else {
        raw.disks
            .iter()
            .map(|(device, size, free)| {
                format!("{device} {} ({} free)", format_gb(*size), format_gb(*free))
            })
            .collect::<Vec<_>>()
            .join(" · ")
    };

    SystemSpecs {
        os,
        cpu,
        gpu,
        ram,
        storage,
        psu: "N/A".into(),
    }
}

#[cfg(windows)]
fn detect_windows() -> Option<SystemSpecs> {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    let script = r#"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$os = Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue
$cpu = Get-CimInstance Win32_Processor -ErrorAction SilentlyContinue | Select-Object -First 1
$gpus = @(Get-CimInstance Win32_VideoController -ErrorAction SilentlyContinue | Where-Object { $_.Name -and $_.Name -notmatch 'Microsoft Basic' })
$cs = Get-CimInstance Win32_ComputerSystem -ErrorAction SilentlyContinue
$disks = @(Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' -ErrorAction SilentlyContinue)
Write-Output ('OS=' + $os.Caption)
Write-Output ('OSBUILD=' + $os.BuildNumber)
Write-Output ('CPU=' + $cpu.Name)
Write-Output ('CORES=' + $cpu.NumberOfCores)
Write-Output ('THREADS=' + $cpu.NumberOfLogicalProcessors)
Write-Output ('GPU=' + (($gpus | ForEach-Object { $_.Name }) -join ', '))
Write-Output ('RAM=' + $cs.TotalPhysicalMemory)
foreach ($d in $disks) { Write-Output ('DISK=' + $d.DeviceID + '|' + $d.Size + '|' + $d.FreeSpace) }
"#;
    let output = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .creation_flags(0x0800_0000)
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    Some(parse_output(&String::from_utf8_lossy(&output.stdout)))
}

pub fn detect() -> SystemSpecs {
    #[cfg(windows)]
    {
        detect_windows().unwrap_or_default()
    }
    #[cfg(not(windows))]
    {
        SystemSpecs::default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_powershell_spec_output() {
        let text = "\
OS=Microsoft Windows 11 Pro
OSBUILD=26100
CPU=Intel(R) Core(TM) i7-8700K CPU @ 3.70GHz
CORES=6
THREADS=12
GPU=NVIDIA GeForce GTX 1080 Ti
RAM=34359738368
DISK=C:|1000202039296|512000000000
";
        let specs = parse_output(text);
        assert_eq!(specs.os, "Windows 11 Pro (build 26100)");
        assert_eq!(specs.cpu, "Intel(R) Core(TM) i7-8700K CPU @ 3.70GHz (6C/12T)");
        assert_eq!(specs.gpu, "NVIDIA GeForce GTX 1080 Ti");
        assert_eq!(specs.ram, "32 GB");
        assert_eq!(specs.storage, "C: 932 GB (477 GB free)");
        assert_eq!(specs.psu, "N/A");
    }

    #[test]
    fn empty_output_falls_back_to_na() {
        let specs = parse_output("");
        assert_eq!(specs.os, "Windows");
        assert_eq!(specs.cpu, "N/A");
        assert_eq!(specs.gpu, "N/A");
        assert_eq!(specs.ram, "N/A");
        assert_eq!(specs.storage, "N/A");
        assert_eq!(specs.psu, "N/A");
    }
}

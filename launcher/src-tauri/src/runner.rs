use std::{
    io::{BufRead, BufReader, Read},
    process::{Child, Command, Stdio},
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
    },
    thread,
    time::Duration,
};

use anyhow::{Context, Result, bail};
use serde::Serialize;
use tauri::{AppHandle, Emitter};

#[derive(Clone, Default)]
pub struct Runner {
    child: Arc<Mutex<Option<Child>>>,
    running: Arc<AtomicBool>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LogLine {
    pub source: &'static str,
    pub text: String,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessStatus {
    pub running: bool,
    pub code: Option<i32>,
    pub message: String,
}

impl Runner {
    pub fn busy(&self) -> bool {
        self.running.load(Ordering::SeqCst)
    }

    pub fn start(&self, app: AppHandle, mut command: Command) -> Result<()> {
        if self.busy() {
            bail!("The game is already running.");
        }
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
        }
        command
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        let mut child = command.spawn().context("Starting the VODKA GTX executable")?;
        let stdout = child.stdout.take();
        let stderr = child.stderr.take();
        *self.child.lock().unwrap() = Some(child);
        self.running.store(true, Ordering::SeqCst);
        let _ = app.emit(
            "gtx-status",
            ProcessStatus {
                running: true,
                code: None,
                message: "Game running".into(),
            },
        );
        if let Some(stdout) = stdout {
            let app = app.clone();
            thread::spawn(move || {
                for line in BufReader::new(stdout).lines().map_while(std::result::Result::ok) {
                    let _ = app.emit(
                        "gtx-log",
                        LogLine {
                            source: "stdout",
                            text: line,
                        },
                    );
                }
            });
        }
        if let Some(stderr) = stderr {
            let app = app.clone();
            thread::spawn(move || {
                for line in BufReader::new(stderr).lines().map_while(std::result::Result::ok) {
                    let _ = app.emit(
                        "gtx-log",
                        LogLine {
                            source: "stderr",
                            text: line,
                        },
                    );
                }
            });
        }
        let runner = self.clone();
        thread::spawn(move || {
            loop {
                thread::sleep(Duration::from_millis(120));
                let status = {
                    let mut guard = runner.child.lock().unwrap();
                    match guard.as_mut() {
                        Some(child) => child.try_wait(),
                        None => break,
                    }
                };
                match status {
                    Ok(Some(exit)) => {
                        runner.running.store(false, Ordering::SeqCst);
                        *runner.child.lock().unwrap() = None;
                        let code = exit.code();
                        let message = match code {
                            Some(0) => "Game closed".to_string(),
                            Some(code) => format!("Game closed with exit code {code}"),
                            None => "Game closed".to_string(),
                        };
                        let _ = app.emit(
                            "gtx-status",
                            ProcessStatus {
                                running: false,
                                code,
                                message,
                            },
                        );
                        break;
                    }
                    Ok(None) => {}
                    Err(error) => {
                        runner.running.store(false, Ordering::SeqCst);
                        *runner.child.lock().unwrap() = None;
                        let _ = app.emit(
                            "gtx-status",
                            ProcessStatus {
                                running: false,
                                code: None,
                                message: format!("Could not read the game process: {error}"),
                            },
                        );
                        break;
                    }
                }
            }
        });
        Ok(())
    }

    pub fn stop(&self) -> Result<()> {
        let mut guard = self.child.lock().unwrap();
        if let Some(child) = guard.as_mut() {
            child.kill().context("Stopping the game")?;
        }
        Ok(())
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrepareStatus {
    pub running: bool,
    pub code: Option<i32>,
    pub message: String,
    pub done: Option<u64>,
    pub total: Option<u64>,
}

/// Parse one progress line from `vodka.exe prepare-shaders`.
/// Accepts `PROGRESS n/m`, `prepared n/m shaders ...` and
/// `programs n translated of m`.
pub fn parse_shader_progress(text: &str) -> Option<(u64, u64)> {
    let tokens: Vec<&str> = text.split_whitespace().collect();
    let first = tokens.first()?.to_ascii_lowercase();
    let pair = |token: &str| -> Option<(u64, u64)> {
        let (done, total) = token.split_once('/')?;
        let done: u64 = done.parse().ok()?;
        let total: u64 = total.parse().ok()?;
        (total > 0 && done <= total).then_some((done, total))
    };
    if first == "progress" || first == "prepared" {
        return tokens.get(1).and_then(|token| pair(token));
    }
    if first == "programs"
        && tokens.get(2).is_some_and(|token| token.eq_ignore_ascii_case("translated"))
        && tokens.get(3).is_some_and(|token| token.eq_ignore_ascii_case("of"))
    {
        let done: u64 = tokens.get(1)?.parse().ok()?;
        let total: u64 = tokens.get(4)?.parse().ok()?;
        return (total > 0 && done <= total).then_some((done, total));
    }
    None
}

#[derive(Clone, Default)]
pub struct PrepareRunner {
    child: Arc<Mutex<Option<Child>>>,
    running: Arc<AtomicBool>,
    cancelled: Arc<AtomicBool>,
    progress: Arc<Mutex<(Option<u64>, Option<u64>)>>,
}

impl PrepareRunner {
    pub fn busy(&self) -> bool {
        self.running.load(Ordering::SeqCst)
    }

    fn read_lines<R: Read + Send + 'static>(
        app: AppHandle,
        reader: R,
        source: &'static str,
        progress: Arc<Mutex<(Option<u64>, Option<u64>)>>,
    ) {
        thread::spawn(move || {
            for line in BufReader::new(reader).lines().map_while(std::result::Result::ok) {
                let _ = app.emit(
                    "gtx-log",
                    LogLine {
                        source,
                        text: line.clone(),
                    },
                );
                if let Some((done, total)) = parse_shader_progress(&line) {
                    *progress.lock().unwrap() = (Some(done), Some(total));
                    let _ = app.emit(
                        "gtx-prepare",
                        PrepareStatus {
                            running: true,
                            code: None,
                            message: "Preparing shaders…".into(),
                            done: Some(done),
                            total: Some(total),
                        },
                    );
                }
            }
        });
    }

    pub fn start(&self, app: AppHandle, mut command: Command) -> Result<()> {
        if self.busy() {
            bail!("Shader preparation is already running.");
        }
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
        }
        command
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        let mut child = command
            .spawn()
            .context("Starting vodka.exe prepare-shaders")?;
        let stdout = child.stdout.take();
        let stderr = child.stderr.take();
        *self.child.lock().unwrap() = Some(child);
        *self.progress.lock().unwrap() = (None, None);
        self.cancelled.store(false, Ordering::SeqCst);
        self.running.store(true, Ordering::SeqCst);
        let _ = app.emit(
            "gtx-prepare",
            PrepareStatus {
                running: true,
                code: None,
                message: "Preparing shaders…".into(),
                done: None,
                total: None,
            },
        );
        if let Some(stdout) = stdout {
            Self::read_lines(app.clone(), stdout, "stdout", self.progress.clone());
        }
        if let Some(stderr) = stderr {
            Self::read_lines(app.clone(), stderr, "stderr", self.progress.clone());
        }
        let runner = self.clone();
        thread::spawn(move || {
            loop {
                thread::sleep(Duration::from_millis(120));
                let status = {
                    let mut guard = runner.child.lock().unwrap();
                    match guard.as_mut() {
                        Some(child) => child.try_wait(),
                        None => break,
                    }
                };
                match status {
                    Ok(Some(exit)) => {
                        runner.running.store(false, Ordering::SeqCst);
                        *runner.child.lock().unwrap() = None;
                        let code = exit.code();
                        let cancelled = runner.cancelled.swap(false, Ordering::SeqCst);
                        let (done, total) = *runner.progress.lock().unwrap();
                        let message = if cancelled {
                            "Shader preparation cancelled.".to_string()
                        } else {
                            match code {
                                Some(0) => "Shader preparation finished.".to_string(),
                                Some(code) => {
                                    format!("Shader preparation failed with exit code {code}.")
                                }
                                None => "Shader preparation failed.".to_string(),
                            }
                        };
                        let _ = app.emit(
                            "gtx-prepare",
                            PrepareStatus {
                                running: false,
                                code,
                                message,
                                done,
                                total,
                            },
                        );
                        break;
                    }
                    Ok(None) => {}
                    Err(error) => {
                        runner.running.store(false, Ordering::SeqCst);
                        *runner.child.lock().unwrap() = None;
                        let (done, total) = *runner.progress.lock().unwrap();
                        let _ = app.emit(
                            "gtx-prepare",
                            PrepareStatus {
                                running: false,
                                code: None,
                                message: format!("Could not read the preparation process: {error}"),
                                done,
                                total,
                            },
                        );
                        break;
                    }
                }
            }
        });
        Ok(())
    }

    pub fn stop(&self) -> Result<()> {
        let mut guard = self.child.lock().unwrap();
        if let Some(child) = guard.as_mut() {
            self.cancelled.store(true, Ordering::SeqCst);
            child.kill().context("Cancelling shader preparation")?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::parse_shader_progress;

    #[test]
    fn shader_progress_parses_known_cli_formats() {
        assert_eq!(parse_shader_progress("PROGRESS 4/12 compiling"), Some((4, 12)));
        assert_eq!(
            parse_shader_progress(
                "prepared     5/5 shaders (3 cached, 2 newly translated, 3 pipelines, 0 skipped)"
            ),
            Some((5, 5))
        );
        assert_eq!(
            parse_shader_progress("programs     59 translated of 60 (600 IR instructions)"),
            Some((59, 60))
        );
        assert_eq!(parse_shader_progress("PROGRESS 0/0"), None);
        assert_eq!(parse_shader_progress("prepared 2/1 shaders"), None);
        assert_eq!(parse_shader_progress("containers   10 (1 duplicates skipped)"), None);
    }
}

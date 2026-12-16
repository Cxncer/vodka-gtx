use std::{
    io::{BufRead, BufReader},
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

import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { open } from '@tauri-apps/plugin-dialog'
import {
  CONSOLE_CHOICES,
  CREDITS,
  FRAME_GENERATION_MODE,
  GTX_ENV_TOGGLES,
  HIDDEN_GTX_FEATURES,
  UPSCALER_CHOICES,
  UPSCALER_MODE_CHOICES,
  defaultGtxSettings,
  emptyGtxEnv,
  isCoreFileName,
  isValidUpdateRepo,
  parentFolder,
  releaseSummary,
  validateConfig,
  type Bootstrap,
  type Config,
  type GtxEnvKey,
  type SaveResult,
  type TargetStatus,
  type UpdateInfo,
} from './gtx.ts'
import './styles.css'

interface LogLine {
  source: string
  text: string
}

interface ProcessStatus {
  running: boolean
  code: number | null
  message: string
}

const app = document.querySelector<HTMLDivElement>('#app')!

let boot: Bootstrap
let config: Config
let target: TargetStatus
let running = false
let processMessage = 'Ready.'
let notice = ''
let noticeError = false
let saveBusy = false
let saveQueue: Promise<void> = Promise.resolve()
const logs: string[] = []
const MAX_LOGS = 400
let updating = false
let updateInfo: UpdateInfo | null = null
let updateMessage = ''
let updateError = false

function esc(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function options(choices: { value: string; label: string }[], current: string): string {
  return choices
    .map(choice => `<option value="${esc(choice.value)}"${choice.value === current ? ' selected' : ''}>${esc(choice.label)}</option>`)
    .join('')
}

function displayedCorePath(): string {
  return config.gtx.explicitCore ? config.paths.larpExe : target.path
}

function targetBadge(): string {
  if (target.exists && target.isDefault) return '<span class="badge ok">Default target: vodka.exe.smooth2</span>'
  if (target.exists) return '<span class="badge warn">Explicit override</span>'
  return '<span class="badge bad">Executable not found</span>'
}

function runtimePathsHtml(): string {
  const runtime = boot.runtime
  const row = (label: string, value: string | null): string => `
    <p class="card-note path-line"><strong>${esc(label)}</strong> ${value ? `<code>${esc(value)}</code>` : '<span class="bad">Not found</span>'}</p>`
  return `
    <div class="runtime-paths">
      ${row('Working folder', runtime.root)}
      ${row('Data', runtime.dataDir)}
      ${row('Cache', runtime.cacheDir)}
      ${row('Shader replacements', runtime.shaderReplace)}
      ${row('Bindings', runtime.bindings)}
    </div>`
}

function render(): void {
  const corePath = displayedCorePath()
  const envRows = GTX_ENV_TOGGLES.map(toggle => `
    <div class="row">
      <div class="row-copy">
        <label for="env-${toggle.key}">${esc(toggle.label)}</label>
        <code class="env">${toggle.env}</code>
        <p>${esc(toggle.description)}</p>
      </div>
      <select id="env-${toggle.key}" data-env="${toggle.key}">
        ${options(toggle.options, config.gtx.env[toggle.key])}
      </select>
    </div>`).join('')

  app.innerHTML = `
    <div class="shell">
      <header class="topbar">
        <div>
          <h1>VODKA <span>GTX</span></h1>
          <p>GTX 1080 Ti launcher · default target <code>vodka.exe.smooth2</code></p>
        </div>
        <span class="version">v${esc(boot.version)}</span>
      </header>

      <main class="content">
        ${boot.notice || notice ? `<div class="notice${noticeError || boot.notice ? ' error' : ''}" role="status">${esc(notice || boot.notice || '')}</div>` : ''}

        <section class="card">
          <div class="card-head">
            <h2>Game target</h2>
            ${targetBadge()}
          </div>
          <div class="row">
            <div class="row-copy">
              <label for="gameDir">Game folder</label>
              <p>Folder that contains game_scarlett_master.exe.</p>
            </div>
            <div class="path-control">
              <input id="gameDir" type="text" readonly value="${esc(config.paths.gameDir)}" title="${esc(config.paths.gameDir)}" />
              <button type="button" class="btn" data-action="browse-game">Browse…</button>
            </div>
          </div>
          <div class="row">
            <div class="row-copy">
              <label for="coreExe">VODKA GTX executable</label>
              <p>The launcher runs this file. Use the default, or pick another file to override it.</p>
            </div>
            <div class="path-control">
              <input id="coreExe" type="text" readonly value="${esc(corePath)}" title="${esc(corePath)}" />
              <button type="button" class="btn" data-action="browse-exe">Browse…</button>
              <button type="button" class="btn ghost" data-action="use-default" title="Use vodka.exe.smooth2">Use default</button>
            </div>
          </div>
          <p class="status ${target.exists ? 'ok' : 'bad'}" id="target-status">
            ${target.exists ? 'Target found:' : 'Target missing:'} <code>${esc(target.path)}</code>
          </p>
          ${runtimePathsHtml()}
        </section>

        <section class="card">
          <div class="card-head">
            <h2>Play</h2>
            <span class="badge">Frame Generation: ${esc(FRAME_GENERATION_MODE === 'off' ? 'Off (fixed)' : FRAME_GENERATION_MODE)}</span>
          </div>
          <div class="row">
            <div class="row-copy">
              <label for="console">Console profile</label>
              <p>Series S uses less video memory.</p>
            </div>
            <select id="console" data-launch="console">${options(CONSOLE_CHOICES, config.launch.console)}</select>
          </div>
          <div class="row">
            <div class="row-copy">
              <label for="upscaler">Upscaler</label>
              <p>FSR works on the GTX 1080 Ti. DLSS is hidden.</p>
            </div>
            <select id="upscaler" data-gtx="upscaler">${options(UPSCALER_CHOICES, config.gtx.upscaler)}</select>
          </div>
          <div class="row">
            <div class="row-copy">
              <label for="upscalerMode">FSR mode</label>
              <p>Auto follows the game and console profile.</p>
            </div>
            <select id="upscalerMode" data-gtx="upscalerMode"${config.gtx.upscaler === 'off' ? ' disabled' : ''}>${options(UPSCALER_MODE_CHOICES, config.gtx.upscalerMode)}</select>
          </div>
          <div class="row">
            <div class="row-copy">
              <label for="skipIntro">Skip intro movies</label>
            </div>
            <input id="skipIntro" type="checkbox" data-launch="skipIntro"${config.launch.skipIntro ? ' checked' : ''} />
          </div>
          <p class="hidden-note">Hidden on GTX 1080 Ti: ${esc(HIDDEN_GTX_FEATURES.join(' · '))}.</p>
          <div class="actions">
            <button type="button" class="btn primary" id="play-btn" data-action="play"${running || saveBusy ? ' disabled' : ''}>▶ Play</button>
            <button type="button" class="btn danger" id="stop-btn" data-action="stop"${running ? '' : ' disabled'}>■ Stop</button>
            <span class="process" id="process-message" role="status">${esc(processMessage)}</span>
          </div>
          <pre class="log" id="log" aria-label="Game output"></pre>
        </section>

        <section class="card">
          <div class="card-head">
            <h2>GTX 1080 Ti tuning</h2>
            <button type="button" class="btn ghost" data-action="reset-env">Reset tuning</button>
          </div>
          <p class="card-note">Only changed values go to the game process. “Game default (unset)” removes the variable for that launch.</p>
          ${envRows}
        </section>

        <section class="card">
          <div class="card-head">
            <h2>Updates</h2>
            <span class="version">Installed v${esc(boot.version)}</span>
          </div>
          <div class="row">
            <div class="row-copy">
              <label for="updateRepo">Vodka GTX repository</label>
              <p>GitHub owner/repo used for the release check.</p>
            </div>
            <input id="updateRepo" type="text" data-gtx="updateRepo" value="${esc(config.gtx.updateRepo)}" spellcheck="false" />
          </div>
          <div class="row">
            <div class="row-copy">
              <label for="checkOnStartup">Check on startup</label>
              <p>Checks release metadata only. It never downloads or replaces files.</p>
            </div>
            <input id="checkOnStartup" type="checkbox" data-gtx="checkOnStartup"${config.gtx.checkOnStartup ? ' checked' : ''} />
          </div>
          <div class="actions">
            <button type="button" class="btn" data-action="check-update"${updating ? ' disabled' : ''}>Check for updates</button>
            <span class="process" id="update-status" role="status">${esc(updateMessage)}</span>
          </div>
          <div id="update-result">${updateResultHtml()}</div>
          <p class="card-note">The check only reads GitHub release metadata and opens the release page in your browser. It does not change <code>vodka.exe.smooth2</code>, <code>vodka.exe.smooth</code> or <code>launcher-config.json</code>.</p>
        </section>

        <section class="card about">
          <div class="card-head">
            <h2>Credits</h2>
          </div>
          <ul class="credits">
            ${CREDITS.map(credit => `
              <li>
                <strong>${esc(credit.name)}</strong>
                <span>${esc(credit.role)}</span>
                ${credit.url ? `<button type="button" class="link" data-action="open-credit" data-url="${esc(credit.url)}">GitHub</button>` : ''}
              </li>`).join('')}
          </ul>
          <p class="card-note">Vodka GTX launcher · config: <code>${esc(boot.configPath)}</code></p>
          <p class="card-note">This launcher does not modify <code>vodka.exe.smooth2</code>, <code>vodka.exe.smooth</code> or <code>launcher-config.json</code> on startup.</p>
        </section>
      </main>
    </div>`
  const logEl = document.getElementById('log')
  if (logEl) {
    logEl.textContent = logs.join('\n')
    logEl.scrollTop = logEl.scrollHeight
  }
}

function updateResultHtml(): string {
  if (!updateInfo) return ''
  if (!updateInfo.updateAvailable) return '<p class="status ok">You are up to date.</p>'
  const note = releaseSummary(updateInfo.notes, updateInfo.releaseName)
  return `<div class="update-found">
    <p class="status warn">Vodka GTX v${esc(updateInfo.latestVersion)} is available.</p>
    ${note ? `<p class="card-note">${esc(note)}</p>` : ''}
    <button type="button" class="btn" data-action="open-release">Open release page</button>
    <span class="card-note">Download it yourself if you want it. Nothing was changed on your PC.</span>
  </div>`
}

function updateDynamic(): void {
  const play = document.getElementById('play-btn') as HTMLButtonElement | null
  if (play) play.disabled = running || saveBusy
  const stop = document.getElementById('stop-btn') as HTMLButtonElement | null
  if (stop) stop.disabled = !running
  const msg = document.getElementById('process-message')
  if (msg) msg.textContent = processMessage
  const log = document.getElementById('log')
  if (log) {
    log.textContent = logs.join('\n')
    log.scrollTop = log.scrollHeight
  }
  const status = document.getElementById('update-status')
  if (status) {
    status.textContent = updateMessage
    status.classList.toggle('bad', updateError)
  }
  const result = document.getElementById('update-result')
  if (result) result.innerHTML = updateResultHtml()
}

function pushLog(line: string): void {
  logs.push(line)
  if (logs.length > MAX_LOGS) logs.shift()
}

async function saveConfig(): Promise<void> {
  const snapshot = structuredClone(config)
  saveQueue = saveQueue.then(async () => {
    saveBusy = true
    try {
      const saved = await invoke<SaveResult>('save_config', { config: snapshot })
      target = saved.target
      boot.runtime = saved.runtime
      notice = ''
      noticeError = false
    } catch (error) {
      notice = String(error)
      noticeError = true
    } finally {
      saveBusy = false
      render()
    }
  })
  return saveQueue
}

function setNotice(text: string, error = true): void {
  notice = text
  noticeError = error
  render()
}

function changeSetting(key: string, value: unknown): void {
  if (key === 'console' || key === 'skipIntro') {
    ;(config.launch as Record<string, unknown>)[key] = value
  } else if (key === 'upscaler' || key === 'upscalerMode' || key === 'checkOnStartup' || key === 'updateRepo') {
    ;(config.gtx as unknown as Record<string, unknown>)[key] = value
  } else if (key.startsWith('env.')) {
    const envKey = key.slice(4) as GtxEnvKey
    config.gtx.env[envKey] = String(value)
  }
  const errors = validateConfig(config)
  if (errors.length) {
    negativeNotice(errors[0])
    return
  }
  render()
  void saveConfig()
}

function negativeNotice(text: string): void {
  notice = text
  noticeError = true
  render()
}

async function browseGameFolder(): Promise<void> {
  const picked = await open({ title: 'Select the game folder', directory: true, multiple: false })
  if (typeof picked !== 'string') return
  config.paths.gameDir = picked
  render()
  await saveConfig()
}

async function browseCoreExe(): Promise<void> {
  const picked = await open({
    title: 'Select the VODKA GTX executable',
    directory: false,
    multiple: false,
    filters: [{ name: 'VODKA GTX executable', extensions: ['exe', 'smooth', 'smooth2'] }],
  })
  if (typeof picked !== 'string') return
  if (!isCoreFileName(picked)) {
    setNotice('Choose a .exe, .exe.smooth or .exe.smooth2 file.')
    return
  }
  try {
    await invoke('check_path', { key: 'larpExe', path: picked })
  } catch (error) {
    setNotice(String(error))
    return
  }
  config.paths.larpExe = picked
  config.gtx.explicitCore = true
  // Keep the detected runtime folder when the exe is a lone copy elsewhere.
  const folder = parentFolder(picked)
  if (folder && !config.gtx.runtimeDir) config.gtx.runtimeDir = folder
  render()
  await saveConfig()
}

async function useDefaultCore(): Promise<void> {
  // Keep the runtime folder so vodka.exe.smooth2 is still found there.
  const folder = config.gtx.runtimeDir || parentFolder(config.paths.larpExe) || parentFolder(target.path)
  if (folder) config.gtx.runtimeDir = folder
  config.gtx.explicitCore = false
  config.paths.larpExe = ''
  render()
  await saveConfig()
}

async function resetEnv(): Promise<void> {
  config.gtx.env = emptyGtxEnv()
  render()
  await saveConfig()
}

async function play(): Promise<void> {
  if (running) return
  await saveQueue
  const errors = validateConfig(config)
  if (errors.length) {
    setNotice(errors[0])
    return
  }
  try {
    await invoke('start_game', { config })
  } catch (error) {
    processMessage = String(error)
    pushLog(`[launcher] ${processMessage}`)
    updateDynamic()
  }
}

async function stop(): Promise<void> {
  try {
    await invoke('stop_game')
  } catch (error) {
    processMessage = String(error)
    updateDynamic()
  }
}

async function checkUpdates(manual: boolean): Promise<void> {
  if (updating) return
  if (!isValidUpdateRepo(config.gtx.updateRepo)) {
    if (manual) {
      updateError = true
      updateMessage = 'The update repository must look like owner/repo.'
      updateDynamic()
    }
    return
  }
  updating = true
  if (manual) {
    updateError = false
    updateMessage = 'Checking GitHub releases…'
    updateDynamic()
  }
  try {
    updateInfo = await invoke<UpdateInfo>('check_update', { repo: config.gtx.updateRepo })
    updateError = false
    updateMessage = updateInfo.updateAvailable ? '' : "You're up to date."
  } catch (error) {
    if (manual) {
      updateError = true
      updateMessage = String(error)
    } else {
      updateInfo = null
    }
  } finally {
    updating = false
    updateDynamic()
  }
}

async function openUrl(url: string): Promise<void> {
  try {
    await invoke('open_url', { url })
  } catch (error) {
    setNotice(String(error))
  }
}

function wireEvents(): void {
  app.addEventListener('click', async event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-action]')
    if (!button || button.disabled) return
    try {
      switch (button.dataset.action) {
        case 'browse-game':
          await browseGameFolder()
          break
        case 'browse-exe':
          await browseCoreExe()
          break
        case 'use-default':
          await useDefaultCore()
          break
        case 'play':
          await play()
          break
        case 'stop':
          await stop()
          break
        case 'reset-env':
          await resetEnv()
          break
        case 'check-update':
          await checkUpdates(true)
          break
        case 'open-release':
          if (updateInfo) await openUrl(updateInfo.releaseUrl)
          break
        case 'open-credit':
          if (button.dataset.url) await openUrl(button.dataset.url)
          break
      }
    } catch (error) {
      setNotice(String(error))
    }
  })

  app.addEventListener('change', event => {
    const target = event.target
    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return
    const value = target instanceof HTMLInputElement && target.type === 'checkbox'
      ? target.checked
      : target.value
    if (target.dataset.launch) {
      changeSetting(target.dataset.launch, value)
    } else if (target.dataset.gtx) {
      changeSetting(target.dataset.gtx, value)
    } else if (target.dataset.env) {
      changeSetting(`env.${target.dataset.env}`, value)
    }
  })
}

async function start(): Promise<void> {
  let bootError = ''
  try {
    boot = await invoke<Bootstrap>('bootstrap')
  } catch (error) {
    bootError = String(error)
    boot = {
      config: {
        paths: { gameDir: '', larpExe: '', dataDir: '', cacheDir: '', bindings: '', shaderReplace: '', modsDir: '' },
        launch: { console: 'series-s', skipIntro: true },
        gtx: defaultGtxSettings(),
      },
      configPath: 'launcher-config.json',
      version: '0.1.0',
      defaultCoreExe: 'vodka.exe.smooth2',
      target: { path: 'vodka.exe.smooth2', exists: false, isDefault: true },
      runtime: { root: '', dataDir: '', cacheDir: '', shaderReplace: null, fsrDir: '', bindings: null },
      platform: 'windows',
      notice: bootError,
    }
  }
  config = boot.config
  // Fill missing GTX fields from defaults (older configs without a `gtx` block).
  const defaults = defaultGtxSettings()
  config.gtx = {
    ...defaults,
    ...config.gtx,
    env: { ...emptyGtxEnv(), ...(config.gtx?.env ?? {}) },
  }
  target = boot.target
  wireEvents()
  await listen<LogLine>('gtx-log', event => {
    pushLog(`[${event.payload.source}] ${event.payload.text}`)
    updateDynamic()
  })
  await listen<ProcessStatus>('gtx-status', event => {
    running = event.payload.running
    processMessage = event.payload.message
    updateDynamic()
  })
  render()
  if (config.gtx.checkOnStartup) void checkUpdates(false)
}

void start()

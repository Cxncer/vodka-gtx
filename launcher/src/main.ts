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
  type GtxEnvOption,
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

type Tab = 'launch' | 'graphics' | 'about'
type Theme = 'light' | 'dark'

const THEME_KEY = 'vodka-gtx-theme'

const NAV_TABS: { id: Tab; label: string }[] = [
  { id: 'launch', label: 'Launch' },
  { id: 'graphics', label: 'Graphics & LARP' },
  { id: 'about', label: 'Paths & About' },
]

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
let activeTab: Tab = 'launch'
let consoleOpen = true

function loadTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    if (saved === 'dark' || saved === 'light') return saved
  } catch {
    // Storage can be unavailable in some webviews.
  }
  return 'light'
}

let theme: Theme = loadTheme()

function applyTheme(): void {
  document.documentElement.dataset.theme = theme
}

applyTheme()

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

function choiceLabel(choices: GtxEnvOption[], value: string): string {
  return choices.find(choice => choice.value === value)?.label ?? value
}

function displayedCorePath(): string {
  return config.gtx.explicitCore ? config.paths.larpExe : target.path
}

function targetBadge(): string {
  if (target.exists && target.isDefault) return '<span class="badge ok">Default target: vodka.exe.smooth2</span>'
  if (target.exists) return '<span class="badge warn">Explicit override</span>'
  return '<span class="badge bad">Executable not found</span>'
}

function resolutionLabel(): string {
  const raw = config.launch.resolution
  if (typeof raw === 'string') {
    const match = /^\d+x(\d+)$/i.exec(raw.trim())
    if (match) return `${match[1]}p`
  }
  return '1080p'
}

function runtimePathsHtml(): string {
  const runtime = boot.runtime
  const rows: [string, string | null][] = [
    ['Working folder', runtime.root],
    ['Data', runtime.dataDir],
    ['Cache', runtime.cacheDir],
    ['Shader replacements', runtime.shaderReplace],
    ['Bindings', runtime.bindings],
  ]
  return `<dl class="runtime-list">
    ${rows.map(([label, value]) => `<div>
      <dt>${esc(label)}</dt>
      <dd>${value ? `<code>${esc(value)}</code>` : '<span class="missing">Not found</span>'}</dd>
    </div>`).join('')}
  </dl>`
}

function arcIndicator(): string {
  return `<svg class="arc-gauge" viewBox="0 0 190 105" role="img" aria-label="GTX profile gauge">
    <path class="arc-track" d="M 18 92 A 77 77 0 0 1 172 92" fill="none" stroke-width="11" stroke-linecap="round" />
    <path class="arc-value" d="M 18 92 A 77 77 0 0 1 172 92" fill="none" stroke-width="11" stroke-linecap="round" stroke-dasharray="170 242" />
    <line class="arc-needle" x1="152" y1="72" x2="174" y2="46" stroke-width="2.5" stroke-linecap="round" />
    <circle class="arc-hub" cx="95" cy="92" r="6" />
  </svg>`
}

function consoleCardHtml(): string {
  const body = consoleOpen
    ? '<pre class="log" id="log" aria-label="Game output"></pre>'
    : '<p class="console-empty">Console hidden. Show it to view live game output.</p>'
  return `<article class="card console-card">
    <div class="card-head">
      <div>
        <h2>Console log</h2>
        <p class="card-sub">Live output from vodka.exe.smooth2</p>
      </div>
      <button type="button" class="btn-ghost" data-action="toggle-console" aria-expanded="${consoleOpen}">${consoleOpen ? 'Hide' : 'Show'}</button>
    </div>
    ${body}
  </article>`
}

function launchTabHtml(): string {
  const shaderOk = Boolean(boot.runtime.shaderReplace)
  const consoleLabel = choiceLabel(CONSOLE_CHOICES, config.launch.console)
  const upscalerName = config.gtx.upscaler === 'off' ? 'Game Default' : 'FSR'
  const upscalerMode = config.gtx.upscaler === 'off' ? '' : ` ${choiceLabel(UPSCALER_MODE_CHOICES, config.gtx.upscalerMode)}`
  const frameGen = FRAME_GENERATION_MODE === 'off' ? 'Off' : FRAME_GENERATION_MODE
  const ready = target.exists && shaderOk
  const readyLabel = running ? 'Running' : ready ? 'Ready' : 'Not ready'
  const statusText = updateInfo?.updateAvailable
    ? `Vodka GTX v${updateInfo.latestVersion} is available — open Paths & About.`
    : updateMessage
  return `<section class="tab-section">
    <div class="launch-layout">
      <article class="card hero-card">
        <p class="eyebrow">GTX 1080 Ti · ${esc(resolutionLabel())} · vodka.exe.smooth2</p>
        <h1 class="hero-title">Vodka GTX</h1>
        <div class="profile-chips">
          <span class="chip">${esc(consoleLabel)}</span>
          <span class="chip">${esc(upscalerName)}${esc(upscalerMode)}</span>
          <span class="chip">Frame Gen: ${esc(frameGen)}</span>
        </div>
        <div class="hero-readout-row">
          <div class="hero-readout">
            <span class="readout-main">${esc(resolutionLabel())}</span>
            <span class="readout-slash">/</span>
            <span class="readout-sub">GTX 1080 Ti</span>
          </div>
          ${arcIndicator()}
        </div>
        <div class="status-pills">
          <span class="status-pill ${target.exists ? 'ok' : 'bad'}"><i></i>${target.exists ? 'Target found' : 'Target missing'}</span>
          <span class="status-pill ${shaderOk ? 'ok' : 'bad'}"><i></i>${shaderOk ? 'Shader replacements' : 'Shader replacements missing'}</span>
          <span class="status-pill ${running ? 'live' : ready ? 'ok' : 'bad'}"><i></i>${esc(readyLabel)}</span>
        </div>
        <div class="launch-actions">
          <button type="button" class="btn-play" id="play-btn" data-action="play"${running || saveBusy ? ' disabled' : ''}>
            <span class="btn-play-copy">
              <span class="kicker">Launch</span>
              <span class="btn-play-title">Play</span>
              <span class="btn-play-sub">vodka.exe.smooth2</span>
            </span>
            <span class="btn-play-arrow" aria-hidden="true">↗</span>
          </button>
          <button type="button" class="btn-stop" id="stop-btn" data-action="stop"${running ? '' : ' disabled'}>
            <span class="kicker">Process</span>
            <span class="btn-stop-title">Stop</span>
          </button>
        </div>
        <p class="process" id="process-message" role="status">${esc(processMessage)}</p>
        <p class="process update-status${updateError ? ' bad' : ''}" id="update-status" role="status">${esc(statusText)}</p>
      </article>
      ${consoleCardHtml()}
    </div>
  </section>`
}

function graphicsTabHtml(): string {
  const toggles = GTX_ENV_TOGGLES.map(toggle => `<div class="toggle-item">
    <div class="toggle-meta">
      <span class="toggle-label">${esc(toggle.label)}</span>
      <code class="env-code">${esc(toggle.env)}</code>
      <p class="toggle-desc">${esc(toggle.description)}</p>
    </div>
    <select id="env-${toggle.key}" data-env="${toggle.key}" aria-label="${esc(toggle.env)}">
      ${options(toggle.options, config.gtx.env[toggle.key])}
    </select>
  </div>`).join('')
  return `<section class="tab-section">
    <header class="section-head">
      <p class="eyebrow">GTX 1080 Ti environment controls</p>
      <h1>Graphics &amp; LARP</h1>
      <p class="section-sub">Profile settings and tuning variables for the game process.</p>
    </header>
    <article class="card">
      <div class="card-head">
        <div>
          <h2>Play profile</h2>
          <p class="card-sub">These values are applied every time you press Play.</p>
        </div>
      </div>
      <div class="field-grid">
        <div class="field">
          <label for="console">Console profile</label>
          <select id="console" data-launch="console">${options(CONSOLE_CHOICES, config.launch.console)}</select>
        </div>
        <div class="field">
          <label for="upscaler">Upscaler</label>
          <select id="upscaler" data-gtx="upscaler">${options(UPSCALER_CHOICES, config.gtx.upscaler)}</select>
        </div>
        <div class="field">
          <label for="upscalerMode">FSR mode</label>
          <select id="upscalerMode" data-gtx="upscalerMode"${config.gtx.upscaler === 'off' ? ' disabled' : ''}>${options(UPSCALER_MODE_CHOICES, config.gtx.upscalerMode)}</select>
        </div>
        <div class="field">
          <label>Intro</label>
          <label class="check-card">
            <input id="skipIntro" type="checkbox" data-launch="skipIntro"${config.launch.skipIntro ? ' checked' : ''} />
            <span>Skip intro</span>
          </label>
        </div>
      </div>
      <p class="hidden-note">Hidden on GTX 1080 Ti: ${esc(HIDDEN_GTX_FEATURES.join(' · '))}.</p>
    </article>
    <article class="card">
      <div class="card-head">
        <div>
          <h2>LARP toggles</h2>
          <p class="card-sub">Only changed values go to the game process. “Game default (unset)” removes the variable for that launch.</p>
        </div>
        <button type="button" class="btn-ghost" data-action="reset-env">Reset tuning</button>
      </div>
      <div class="toggle-list">${toggles}</div>
    </article>
  </section>`
}

function aboutTabHtml(): string {
  const corePath = displayedCorePath()
  const credits = CREDITS.map(credit => `<li class="credit-item">
    ${credit.url
      ? `<button type="button" class="credit-link" data-action="open-credit" data-url="${esc(credit.url)}">${esc(credit.name)}</button>`
      : `<span class="credit-name">${esc(credit.name)}</span>`}
    <span class="credit-role">${esc(credit.role)}</span>
  </li>`).join('')
  return `<section class="tab-section">
    <header class="section-head">
      <p class="eyebrow">Folders, releases and credits</p>
      <h1>Paths &amp; About</h1>
      <p class="section-sub">Target paths, the GitHub release check and project credits.</p>
    </header>
    <div class="about-grid">
      <article class="card">
        <div class="card-head">
          <div>
            <h2>Game target &amp; paths</h2>
            <p class="card-sub">The launcher runs the selected executable from the runtime folder.</p>
          </div>
          <button type="button" class="btn-ghost" data-action="browse-exe">Browse…</button>
        </div>
        ${targetBadge()}
        <div class="field-group">
          <label for="gameDir">Game folder</label>
          <div class="path-control">
            <input id="gameDir" type="text" readonly value="${esc(config.paths.gameDir)}" title="${esc(config.paths.gameDir)}" />
            <button type="button" class="btn-pill" data-action="browse-game">Browse…</button>
          </div>
          <p class="field-hint">Folder that contains game_scarlett_master.exe.</p>
        </div>
        <div class="field-group">
          <label for="coreExe">vodka.exe.smooth2 executable path</label>
          <div class="path-control">
            <input id="coreExe" type="text" readonly value="${esc(corePath)}" title="${esc(corePath)}" />
            <button type="button" class="btn-pill" data-action="browse-exe">Browse…</button>
            <button type="button" class="btn-pill ghost" data-action="use-default" title="Use vodka.exe.smooth2">Use default</button>
          </div>
          <p class="field-hint">Use the default target or choose another .exe, .exe.smooth or .exe.smooth2 file.</p>
        </div>
        <p class="status ${target.exists ? 'ok' : 'bad'}" id="target-status">
          ${target.exists ? 'Target found:' : 'Target missing:'} <code>${esc(target.path)}</code>
        </p>
        <h3 class="subhead">Resolved paths</h3>
        ${runtimePathsHtml()}
      </article>
      <div class="stack">
        <article class="card updates-card">
          <div class="card-head">
            <div>
              <h2>Updates</h2>
              <p class="card-sub">GitHub release check for Cxncer/vodka-gtx.</p>
            </div>
            <span class="version-tag">Installed v${esc(boot.version)}</span>
          </div>
          <div class="field-group">
            <label for="updateRepo">Vodka GTX repository</label>
            <input id="updateRepo" type="text" data-gtx="updateRepo" value="${esc(config.gtx.updateRepo)}" spellcheck="false" />
            <p class="field-hint">GitHub owner/repo used for the release check.</p>
          </div>
          <label class="check-card">
            <input id="checkOnStartup" type="checkbox" data-gtx="checkOnStartup"${config.gtx.checkOnStartup ? ' checked' : ''} />
            <span>Check on startup</span>
          </label>
          <div class="actions">
            <button type="button" class="btn-pill primary" data-action="check-update"${updating ? ' disabled' : ''}>Check GitHub Release</button>
          </div>
          <div id="update-result">${updateResultHtml()}</div>
          <p class="fineprint">Reads GitHub release metadata only. It never downloads files or changes <code>vodka.exe.smooth2</code>, <code>vodka.exe.smooth</code> or <code>launcher-config.json</code>.</p>
        </article>
        <article class="card credits-card">
          <div class="card-head">
            <div>
              <h2>Credits</h2>
              <p class="card-sub">People who made this launcher and its runtime possible.</p>
            </div>
          </div>
          <ul class="credit-list">${credits}</ul>
        </article>
      </div>
    </div>
    <p class="config-path">Config: <code>${esc(boot.configPath)}</code></p>
  </section>`
}

function contentHtml(): string {
  if (activeTab === 'graphics') return graphicsTabHtml()
  if (activeTab === 'about') return aboutTabHtml()
  return launchTabHtml()
}

function render(): void {
  const noticeText = notice || boot.notice
  const nextTheme = theme === 'light' ? 'dark' : 'light'
  app.innerHTML = `
    <div class="app-shell">
      <header class="topbar">
        <div class="brand">
          <span class="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
              <path d="M4 5l8 14 8-14" />
            </svg>
          </span>
          <span class="wordmark">Vodka GTX</span>
          <span class="version-badge">v${esc(boot.version)}</span>
        </div>
        <div class="topbar-right">
          <nav class="nav-pills" aria-label="Sections">
            ${NAV_TABS.map(tab => `<button type="button" class="nav-pill${activeTab === tab.id ? ' active' : ''}" data-tab="${tab.id}">${esc(tab.label)}</button>`).join('')}
          </nav>
          <button type="button" class="theme-toggle" data-action="toggle-theme" aria-label="Switch to ${nextTheme} mode" title="Switch to ${nextTheme} mode">
            <span class="theme-icon" aria-hidden="true">${theme === 'light' ? '☾' : '☀'}</span>
            <span>${theme === 'light' ? 'Dark' : 'Light'}</span>
          </button>
        </div>
      </header>
      ${noticeText ? `<div class="notice${noticeError || boot.notice ? ' error' : ''}" role="status">${esc(noticeText)}</div>` : ''}
      <main class="content">${contentHtml()}</main>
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
    <button type="button" class="btn-pill primary" data-action="open-release">Open release page</button>
    <span class="fineprint">Download it yourself if you want it. Nothing was changed on your PC.</span>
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
    status.textContent = updateInfo?.updateAvailable
      ? `Vodka GTX v${updateInfo.latestVersion} is available — open Paths & About.`
      : updateMessage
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
  const folder = parentFolder(picked)
  if (folder && !config.gtx.runtimeDir) config.gtx.runtimeDir = folder
  render()
  await saveConfig()
}

async function useDefaultCore(): Promise<void> {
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

function toggleTheme(): void {
  theme = theme === 'light' ? 'dark' : 'light'
  applyTheme()
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    // Theme still applies for this session.
  }
  render()
}

function wireEvents(): void {
  app.addEventListener('click', async event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button')
    if (!button || button.disabled) return
    try {
      if (button.dataset.tab) {
        activeTab = button.dataset.tab as Tab
        render()
        return
      }
      switch (button.dataset.action) {
        case 'toggle-theme':
          toggleTheme()
          break
        case 'toggle-console':
          consoleOpen = !consoleOpen
          render()
          break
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
    const targetEl = event.target
    if (!(targetEl instanceof HTMLInputElement || targetEl instanceof HTMLSelectElement)) return
    const value = targetEl instanceof HTMLInputElement && targetEl.type === 'checkbox'
      ? targetEl.checked
      : targetEl.value
    if (targetEl.dataset.launch) {
      changeSetting(targetEl.dataset.launch, value)
    } else if (targetEl.dataset.gtx) {
      changeSetting(targetEl.dataset.gtx, value)
    } else if (targetEl.dataset.env) {
      changeSetting(`env.${targetEl.dataset.env}`, value)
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

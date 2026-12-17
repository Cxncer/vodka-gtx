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
  gtxEnvEntries,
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

type Tab = 'dashboard' | 'toggles' | 'paths'
type DockTab = 'log' | 'paths' | 'env'

const NAV_TABS: { id: Tab; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'toggles', label: 'LARP Toggles' },
  { id: 'paths', label: 'Paths & Updates' },
]

const DOCK_TABS: { id: DockTab; label: string }[] = [
  { id: 'log', label: 'Console Log' },
  { id: 'paths', label: 'Resolved Paths' },
  { id: 'env', label: 'Env Preview' },
]

const TOGGLE_GROUPS: { title: string; icon: string; glass?: boolean; keys: GtxEnvKey[] }[] = [
  { title: 'Mesh & topology', icon: '◈', keys: ['meshScopedBarriers', 'topologyQuads'] },
  { title: 'Ambient probes', icon: '◎', glass: true, keys: ['ambientProbeGrid', 'ambientAoTaps'] },
  { title: 'Resolve & aliasing', icon: '∿', glass: true, keys: ['ambientFastResolve', 'aliasShare'] },
  { title: 'Shadow mesh', icon: '◫', keys: ['skipShadowMesh'] },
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
let activeTab: Tab = 'dashboard'
let dockTab: DockTab = 'log'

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

function runtimePathsHtml(theme: 'light' | 'dark'): string {
  const runtime = boot.runtime
  const rows: [string, string | null][] = [
    ['Working folder', runtime.root],
    ['Data', runtime.dataDir],
    ['Cache', runtime.cacheDir],
    ['Shader replacements', runtime.shaderReplace],
    ['Bindings', runtime.bindings],
  ]
  return `<dl class="runtime-list ${theme}">
    ${rows.map(([label, value]) => `<div>
      <dt>${esc(label)}</dt>
      <dd>${value ? `<code>${esc(value)}</code>` : '<span class="missing">Not found</span>'}</dd>
    </div>`).join('')}
  </dl>`
}

function profileControlsHtml(): string {
  return `<div class="profile-controls">
    <label class="pill-field">
      <span>Console</span>
      <select id="console" data-launch="console">${options(CONSOLE_CHOICES, config.launch.console)}</select>
    </label>
    <label class="pill-field">
      <span>Upscaler</span>
      <select id="upscaler" data-gtx="upscaler">${options(UPSCALER_CHOICES, config.gtx.upscaler)}</select>
    </label>
    <label class="pill-field">
      <span>FSR mode</span>
      <select id="upscalerMode" data-gtx="upscalerMode"${config.gtx.upscaler === 'off' ? ' disabled' : ''}>${options(UPSCALER_MODE_CHOICES, config.gtx.upscalerMode)}</select>
    </label>
    <label class="check-field">
      <input id="skipIntro" type="checkbox" data-launch="skipIntro"${config.launch.skipIntro ? ' checked' : ''} />
      <span>Skip intro</span>
    </label>
  </div>`
}

function arcIndicator(): string {
  return `<svg class="arc-gauge" viewBox="0 0 190 105" role="img" aria-label="GTX profile gauge">
    <path d="M 18 92 A 77 77 0 0 1 172 92" fill="none" stroke="rgba(20,20,20,0.10)" stroke-width="11" stroke-linecap="round" />
    <path d="M 18 92 A 77 77 0 0 1 172 92" fill="none" stroke="#141414" stroke-width="11" stroke-linecap="round" stroke-dasharray="170 242" />
    <line x1="152" y1="72" x2="174" y2="46" stroke="#141414" stroke-width="2.5" stroke-linecap="round" />
    <circle cx="95" cy="92" r="6" fill="#141414" />
    <circle cx="95" cy="92" r="2.2" fill="#F7F6F2" />
  </svg>`
}

function heroBlock(mode: Tab): string {
  const consoleLabel = choiceLabel(CONSOLE_CHOICES, config.launch.console)
  const upscalerName = config.gtx.upscaler === 'off' ? 'Game Default' : 'FSR'
  const upscalerMode = config.gtx.upscaler === 'off' ? '' : ` ${choiceLabel(UPSCALER_MODE_CHOICES, config.gtx.upscalerMode)}`
  const heading = mode === 'toggles' ? 'LARP Tuning' : 'Vodka GTX'
  const sub = mode === 'toggles' ? 'GTX 1080 Ti environment controls' : 'GTX 1080 Ti launcher profile'
  return `<section class="hero-panel">
    <p class="eyebrow">${esc(sub)}</p>
    <h1 class="hero-title">${esc(heading)}</h1>
    <div class="profile-chips">
      <span class="chip">${esc(consoleLabel)}</span>
      <span class="chip">${esc(upscalerName)}${esc(upscalerMode)}</span>
      <span class="chip">Frame Gen: ${esc(FRAME_GENERATION_MODE === 'off' ? 'Off' : FRAME_GENERATION_MODE)}</span>
    </div>
    <div class="hero-readout-row">
      <div class="hero-readout">
        <span class="readout-main">${esc(resolutionLabel())}</span>
        <span class="readout-slash">/</span>
        <span class="readout-sub">GTX 1080 Ti</span>
      </div>
      ${arcIndicator()}
    </div>
    ${mode === 'dashboard'
      ? profileControlsHtml()
      : `<p class="hero-note">Only changed values go to the game process. “Game default (unset)” removes the variable for that launch.</p>
         <button type="button" class="btn-pill" data-action="reset-env">Reset tuning</button>`}
    <p class="hidden-note">Hidden on GTX 1080 Ti: ${esc(HIDDEN_GTX_FEATURES.join(' · '))}.</p>
  </section>`
}

function envSelectHtml(toggle: (typeof GTX_ENV_TOGGLES)[number]): string {
  return `<select id="env-${toggle.key}" data-env="${toggle.key}" aria-label="${esc(toggle.env)}">
    ${options(toggle.options, config.gtx.env[toggle.key])}
  </select>`
}

function toggleCardsHtml(): string {
  const byKey = new Map(GTX_ENV_TOGGLES.map(toggle => [toggle.key, toggle]))
  return TOGGLE_GROUPS.map(group => {
    const rows = group.keys.map(key => {
      const toggle = byKey.get(key)
      if (!toggle) return ''
      return `<div class="toggle-row" title="${esc(toggle.description)}">
        <div class="toggle-meta">
          <span class="toggle-label">${esc(toggle.label)}</span>
          <code class="env-code">${esc(toggle.env)}</code>
        </div>
        ${envSelectHtml(toggle)}
      </div>`
    }).join('')
    const extra = group.keys.includes('skipShadowMesh')
      ? '<p class="card-footnote">Shadow cascades stay close to the game default when unset.</p>'
      : ''
    return `<article class="bento-card${group.glass ? ' glass' : ''}">
      <div class="bento-head">
        <span class="icon-badge" aria-hidden="true">${group.icon}</span>
        <button type="button" class="card-arrow" data-action="open-paths" aria-label="Open paths and updates" title="Paths &amp; Updates">↗</button>
      </div>
      <h3>${esc(group.title)}</h3>
      <div class="toggle-stack">${rows}</div>
      ${extra}
    </article>`
  }).join('')
}

function pathsViewHtml(): string {
  const corePath = displayedCorePath()
  return `<section class="paths-view">
    <article class="panel-card target-panel">
      <div class="bento-head">
        <span class="icon-badge" aria-hidden="true">⌂</span>
        <button type="button" class="card-arrow" data-action="browse-exe" aria-label="Choose executable" title="Choose executable">↗</button>
      </div>
      <div class="panel-title-row">
        <h2>Game target &amp; paths</h2>
        ${targetBadge()}
      </div>
      <div class="field-group">
        <label for="gameDir">Game folder</label>
        <div class="path-control">
          <input id="gameDir" type="text" readonly value="${esc(config.paths.gameDir)}" title="${esc(config.paths.gameDir)}" />
          <button type="button" class="btn-pill" data-action="browse-game">Browse…</button>
        </div>
        <p class="field-hint">Folder that contains game_scarlett_master.exe.</p>
      </div>
      <div class="field-group">
        <label for="coreExe">VODKA GTX executable</label>
        <div class="path-control">
          <input id="coreExe" type="text" readonly value="${esc(corePath)}" title="${esc(corePath)}" />
          <button type="button" class="btn-pill" data-action="browse-exe">Browse…</button>
          <button type="button" class="btn-pill ghost" data-action="use-default" title="Use vodka.exe.smooth2">Use default</button>
        </div>
        <p class="field-hint">The launcher runs this file from the runtime folder.</p>
      </div>
      <p class="status ${target.exists ? 'ok' : 'bad'}" id="target-status">
        ${target.exists ? 'Target found:' : 'Target missing:'} <code>${esc(target.path)}</code>
      </p>
      ${runtimePathsHtml('light')}
    </article>
    <div class="paths-side">
      <article class="panel-card">
        <div class="bento-head">
          <span class="icon-badge" aria-hidden="true">◐</span>
          <span class="icon-spacer"></span>
        </div>
        <h2>Play profile</h2>
        ${profileControlsHtml()}
      </article>
      <article class="panel-card updates-card">
        <div class="bento-head">
          <span class="icon-badge" aria-hidden="true">↻</span>
          <button type="button" class="card-arrow" data-action="check-update"${updating ? ' disabled' : ''} aria-label="Check GitHub releases" title="Check GitHub releases">↗</button>
        </div>
        <div class="panel-title-row">
          <h2>Updates</h2>
          <span class="version-tag">Installed v${esc(boot.version)}</span>
        </div>
        <div class="field-group">
          <label for="updateRepo">Vodka GTX repository</label>
          <input id="updateRepo" type="text" data-gtx="updateRepo" value="${esc(config.gtx.updateRepo)}" spellcheck="false" />
          <p class="field-hint">GitHub owner/repo used for the release check.</p>
        </div>
        <label class="check-field">
          <input id="checkOnStartup" type="checkbox" data-gtx="checkOnStartup"${config.gtx.checkOnStartup ? ' checked' : ''} />
          <span>Check on startup</span>
        </label>
        <div class="actions">
          <button type="button" class="btn-pill" data-action="check-update"${updating ? ' disabled' : ''}>Check for updates</button>
        </div>
        <div id="update-result">${updateResultHtml()}</div>
        <p class="fineprint">Reads GitHub release metadata only. It never downloads files or changes <code>vodka.exe.smooth2</code>, <code>vodka.exe.smooth</code> or <code>launcher-config.json</code>.</p>
      </article>
      <p class="config-path">Config: <code>${esc(boot.configPath)}</code></p>
    </div>
  </section>`
}

function lightContentHtml(): string {
  if (activeTab === 'paths') return pathsViewHtml()
  const mode = activeTab
  return `<section class="hero-grid">
    ${heroBlock(mode)}
    <div class="bento-grid">${toggleCardsHtml()}</div>
  </section>`
}

function dockContentHtml(): string {
  if (dockTab === 'paths') return runtimePathsHtml('dark')
  if (dockTab === 'env') {
    const pairs: [string, string][] = [
      ['LARP_LOG', 'info'],
      ['LARP_UPSCALER', config.gtx.upscaler],
    ]
    if (config.gtx.upscaler !== 'off') pairs.push(['LARP_UPSCALER_SCALE', choiceLabel(UPSCALER_MODE_CHOICES, config.gtx.upscalerMode)])
    pairs.push(...gtxEnvEntries(config.gtx.env))
    pairs.push(
      ['LARP_FRAME_GENERATION', 'off'],
      ['LARP_ULTRAWIDE', '0'],
      ['LARP_GAME_DIR', config.paths.gameDir],
      ['LARP_DATA_DIR', boot.runtime.dataDir],
      ['LARP_CACHE_DIR', boot.runtime.cacheDir],
      ['LARP_SHADER_REPLACE', boot.runtime.shaderReplace ?? ''],
      ['LARP_FSR_PATH', boot.runtime.fsrDir],
      ['LARP_MNK_BINDINGS', boot.runtime.bindings ?? ''],
    )
    const visible = pairs.filter((pair) => pair[1] !== '')
    return `<pre class="env-preview" aria-label="Environment preview">${esc(visible.map(([key, value]) => `${key}=${value}`).join('\n'))}</pre>`
  }
  return '<pre class="log" id="log" aria-label="Game output"></pre>'
}

function darkPanelHtml(): string {
  const shaderOk = Boolean(boot.runtime.shaderReplace)
  const exitLabel = running ? 'Game running' : processMessage
  const statusText = updateInfo?.updateAvailable
    ? `Vodka GTX v${updateInfo.latestVersion} is available — open Paths & Updates.`
    : updateMessage
  return `<section class="dark-zone">
    <div class="dark-grid">
      <div class="console-panel">
        <div class="console-top">
          <div class="status-chips">
            <span class="status-chip ${target.exists ? 'ok' : 'bad'}"><i></i>${target.exists ? 'Target found' : 'Target missing'}</span>
            <span class="status-chip ${shaderOk ? 'ok' : 'bad'}"><i></i>${shaderOk ? 'Shader replacements' : 'Shader replacements missing'}</span>
            <span class="status-chip neutral"><i></i>${esc(exitLabel)}</span>
          </div>
          <div class="dock-tabs">
            ${DOCK_TABS.map(tab => `<button type="button" class="dock-pill${dockTab === tab.id ? ' active' : ''}" data-dock="${tab.id}">${esc(tab.label)}</button>`).join('')}
          </div>
        </div>
        <div class="dock-body">${dockContentHtml()}</div>
      </div>
      <aside class="launch-panel">
        <button type="button" class="launch-card launch-play" id="play-btn" data-action="play"${running || saveBusy ? ' disabled' : ''}>
          <span class="launch-copy">
            <span class="launch-kicker">Launch</span>
            <span class="launch-title">Play</span>
            <span class="launch-sub">vodka.exe.smooth2</span>
          </span>
          <span class="launch-arrow" aria-hidden="true">↗</span>
        </button>
        <div class="launch-row">
          <button type="button" class="launch-card launch-stop" id="stop-btn" data-action="stop"${running ? '' : ' disabled'}>
            <span class="launch-kicker">Process</span>
            <span class="launch-small-title">Stop</span>
          </button>
          <button type="button" class="launch-card launch-update" data-action="check-update"${updating ? ' disabled' : ''}>
            <span class="launch-kicker">GitHub</span>
            <span class="launch-small-title">Check GitHub Release</span>
            <span class="launch-sub">${esc(config.gtx.updateRepo)}</span>
          </button>
        </div>
        <p class="process" id="process-message" role="status">${esc(processMessage)}</p>
        <p class="process update-status${updateError ? ' bad' : ''}" id="update-status" role="status">${esc(statusText)}</p>
        <footer class="credits-footer">
          <span class="credits-label">Credits</span>
          ${CREDITS.map(credit => `<span class="credit-item">
            ${credit.url
              ? `<button type="button" class="credit-link" data-action="open-credit" data-url="${esc(credit.url)}">${esc(credit.name)}</button>`
              : `<span class="credit-name">${esc(credit.name)}</span>`}
            <span class="credit-role">${esc(credit.role)}</span>
          </span>`).join('<span class="credit-dot">·</span>')}
        </footer>
      </aside>
    </div>
  </section>`
}

function render(): void {
  const noticeText = notice || boot.notice
  app.innerHTML = `
    <div class="app-shell">
      <section class="light-zone">
        <div class="light-glow" aria-hidden="true"></div>
        <header class="topbar">
          <div class="brand">
            <span class="brand-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
                <path d="M5 7h14M5 12h10M5 17h14" />
              </svg>
            </span>
            <span class="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                <path d="M4 5l8 14 8-14" />
              </svg>
            </span>
            <span class="wordmark">Vodka GTX</span>
            <span class="version-badge">v${esc(boot.version)}</span>
          </div>
          <nav class="nav-pills" aria-label="Sections">
            ${NAV_TABS.map(tab => `<button type="button" class="nav-pill${activeTab === tab.id ? ' active' : ''}" data-tab="${tab.id}">${esc(tab.label)}</button>`).join('')}
          </nav>
        </header>
        ${noticeText ? `<div class="notice${noticeError || boot.notice ? ' error' : ''}" role="status">${esc(noticeText)}</div>` : ''}
        <main class="light-content">${lightContentHtml()}</main>
      </section>
      ${darkPanelHtml()}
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
      ? `Vodka GTX v${updateInfo.latestVersion} is available — open Paths & Updates.`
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
      if (button.dataset.dock) {
        dockTab = button.dataset.dock as DockTab
        render()
        return
      }
      switch (button.dataset.action) {
        case 'open-paths':
          activeTab = 'paths'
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

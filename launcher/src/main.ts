import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { open } from '@tauri-apps/plugin-dialog'
import {
  CONSOLE_CHOICES,
  CREDITS,
  GTX_ENV_TOGGLES,
  HIDDEN_GTX_FEATURES,
  UPSCALER_CHOICES,
  UPSCALER_MODE_CHOICES,
  defaultGtxSettings,
  emptyGtxEnv,
  isCoreFileName,
  isValidUpdateRepo,
  parentFolder,
  parseLaunchOverrides,
  releaseSummary,
  runtimesReady,
  validateConfig,
  type Bootstrap,
  type Config,
  type GtxEnvKey,
  type GtxEnvOption,
  type LaunchOverrides,
  type RuntimeAudit,
  type RuntimeProgress,
  type RuntimeState,
  type SaveResult,
  type SystemSpecs,
  type TargetStatus,
  type UpdateInfo,
} from './gtx.ts'
import dogUrl from './assets/vodka-dog.jpg'
import {
  GAME_SETTINGS,
  GAME_SETTING_GROUPS,
  currentSettingValue,
  settingOptions,
  type GameSettingDef,
  type GameSettingsSnapshot,
} from './gameSettings.ts'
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

interface PrepareStatus {
  running: boolean
  code: number | null
  message: string
  done: number | null
  total: number | null
}

type Tab = 'launch' | 'graphics' | 'larp' | 'runtimes' | 'about'
type Theme = 'light' | 'dark'

const THEME_KEY = 'vodka-gtx-theme'

const NAV_TABS: { id: Tab; label: string }[] = [
  { id: 'launch', label: 'Launch' },
  { id: 'graphics', label: 'Graphics' },
  { id: 'larp', label: 'LARP' },
  { id: 'runtimes', label: 'Runtimes' },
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
let gameSettings: GameSettingsSnapshot | null = null
let gameSettingsError = ''
let gameSettingsLoading = false
let preparing = false
let prepareMessage = 'Idle.'
let prepareDone: number | null = null
let prepareTotal: number | null = null
let prepareStartedAt: number | null = null
let prepareElapsedMs = 0
let prepareTimer: number | null = null
let runtimeAudit: RuntimeAudit | null = null
let runtimesError = ''
let runtimesBusy = false
let runtimesMessage = ''
let runtimesMessageError = false
let copiedPath = false
let runtimeActiveId: string | null = null
let systemSpecs: SystemSpecs | null = null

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

function displayedCorePath(): string {
  return config.gtx.explicitCore ? config.paths.larpExe : target.path
}

function targetBadge(): string {
  if (target.exists && target.isDefault) return '<span class="badge ok">Default target: vodka.exe</span>'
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
    ['Runtimes folder', runtime.runtimesDir],
    ['SDL3 runtime', runtime.sdlDir],
    ['FSR runtime', runtime.fsrDir],
    ['D3D12 runtime', runtime.d3d12Dir],
    ['Bindings', runtime.bindings],
  ]
  return `<dl class="runtime-list">
    ${rows.map(([label, value]) => `<div>
      <dt>${esc(label)}</dt>
      <dd>${value ? `<code>${esc(value)}</code>` : '<span class="missing">Not found</span>'}</dd>
    </div>`).join('')}
  </dl>`
}

const RUNTIME_STATUS_LABEL: Record<RuntimeState, string> = {
  verified: 'Verified',
  missing: 'Missing',
  mismatch: 'Mismatch',
}

function runtimeStatusBadge(status: RuntimeState, id: string): string {
  if (runtimesBusy && runtimeActiveId === id) {
    return `<span class="badge sha-badge warn" data-runtime-sha="${esc(id)}">Downloading…</span>`
  }
  const cls = status === 'verified' ? 'ok' : status === 'missing' ? 'bad' : 'warn'
  return `<span class="badge sha-badge ${cls}" data-runtime-sha="${esc(id)}">${RUNTIME_STATUS_LABEL[status]}</span>`
}

function runtimesPromptHtml(): string {
  if (!runtimeAudit || activeTab === 'runtimes' || runtimesReady(runtimeAudit)) return ''
  const missing = runtimeAudit.runtimes.filter(runtime => runtime.status !== 'verified')
  const names = missing.map(runtime => runtime.name).join(', ')
  return `<div class="notice runtime-prompt" role="status">
    <div>
      <strong>First launch:</strong> ${missing.length} of ${runtimeAudit.total} required runtimes need attention (${esc(names)}).
      Open the Runtimes tab and click Download Missing once, or import verified files.
    </div>
    <button type="button" class="btn-pill primary" data-action="open-runtimes">Open Runtimes</button>
  </div>`
}

function runtimesTabHtml(): string {
  if (runtimesError) {
    return `<section class="tab-section"><header class="section-head"><p class="eyebrow">Runtime audit</p><h1>Runtimes</h1></header><article class="card runtimes-summary-card"><p class="status bad" role="status">${esc(runtimesError)}</p></article></section>`
  }
  if (!runtimeAudit) {
    return `<section class="tab-section"><header class="section-head"><p class="eyebrow">Runtime audit</p><h1>Runtimes</h1></header><article class="card runtimes-summary-card"><p class="status" role="status">Checking runtimes…</p></article></section>`
  }
  const audit = runtimeAudit
  const allOk = runtimesReady(audit)
  const rows = audit.runtimes.map(runtime => `<div class="runtime-row">
    <span class="runtime-dot ${runtime.status === 'verified' ? 'ok' : runtime.status === 'missing' ? 'bad' : 'warn'}" aria-hidden="true"></span>
    <div class="runtime-meta">
      <span class="runtime-name">${esc(runtime.name)} <span class="runtime-version">${esc(runtime.version)}</span></span>
      <span class="runtime-detail">${runtime.status === 'missing'
        ? `Missing: ${esc(runtime.missing.join(', '))}`
        : runtime.status === 'mismatch'
          ? `SHA-256 mismatch: ${esc(runtime.mismatched.join(', '))}`
          : 'SHA-256 verified'}</span>
    </div>
    <code class="runtime-folder-badge" title="${esc(runtime.path)}">runtimes\\${esc(runtime.folder)}</code>
    ${runtimeStatusBadge(runtime.status, runtime.id)}
    <div class="runtime-actions">
      <button type="button" class="btn-ghost" data-action="runtime-download" data-id="${esc(runtime.id)}" data-force="${runtime.status === 'verified' ? '1' : '0'}"${runtimesBusy ? ' disabled' : ''}>${runtime.status === 'verified' ? 'Re-download' : 'Download'}</button>
      <button type="button" class="btn-ghost" data-action="runtime-import" data-id="${esc(runtime.id)}"${runtimesBusy ? ' disabled' : ''}>Import</button>
      <button type="button" class="btn-ghost" data-action="runtime-folder" data-id="${esc(runtime.id)}">Folder</button>
    </div>
  </div>`).join('')
  const message = runtimesMessage
    ? `<p class="inline-message${runtimesMessageError ? ' bad' : ' ok'}" id="runtimes-message" role="status">${esc(runtimesMessage)}</p>`
    : '<p class="inline-message" id="runtimes-message" role="status"></p>'
  return `<section class="tab-section tab-fixed runtimes-tab">
    <header class="section-head">
      <h1>Runtimes</h1>
      <p class="section-sub">Stored under <code>runtimes\\</code> and checked by SHA-256.</p>
    </header>
    <article class="card runtimes-summary-card">
      <div class="card-head">
        <div>
          <h2>Runtime audit</h2>
          <p class="card-sub">${allOk ? 'All Runtimes Verified' : 'Download the missing files once.'}</p>
        </div>
        <span class="badge ${allOk ? 'ok' : 'warn'}">${audit.verified} / ${audit.total} Verified · SHA-256</span>
      </div>
      <div class="runtime-path-line">
        <code title="${esc(audit.runtimesDir)}">${esc(audit.runtimesDir)}</code>
        <button type="button" class="btn-ghost" data-action="runtimes-copy">${copiedPath ? 'Copied' : 'Copy'}</button>
      </div>
      <div class="actions runtime-summary-actions">
        <button type="button" class="btn-pill${allOk ? '' : ' primary'}" data-action="runtimes-download"${allOk || runtimesBusy ? ' disabled' : ''}>${runtimesBusy ? 'Working…' : allOk ? 'All Runtimes Verified' : 'Download Missing'}</button>
        <button type="button" class="btn-pill" data-action="runtimes-browse"${runtimesBusy ? ' disabled' : ''}>Change Folder…</button>
        ${config.gtx.runtimesDir ? `<button type="button" class="btn-pill ghost" data-action="runtimes-reset-folder"${runtimesBusy ? ' disabled' : ''}>Use Default</button>` : ''}
        <button type="button" class="btn-pill" data-action="runtimes-recheck"${runtimesBusy ? ' disabled' : ''}>Recheck</button>
        <button type="button" class="btn-pill ghost" data-action="runtimes-open-folder">Open Folder</button>
      </div>
      ${message}
    </article>
    <article class="card runtimes-list-card">
      <div class="runtime-rows">${rows}</div>
    </article>
  </section>`
}

function consoleCardHtml(): string {
  const body = consoleOpen
    ? '<pre class="log" id="log" aria-label="Game output"></pre>'
    : '<p class="console-empty">Console hidden. Show it to view live game output.</p>'
  return `<article class="card console-card">
    <div class="card-head">
      <div>
        <h2>Console log</h2>
        <p class="card-sub">Live output from vodka.exe</p>
      </div>
      <button type="button" class="btn-ghost" data-action="toggle-console" aria-expanded="${consoleOpen}">${consoleOpen ? 'Hide' : 'Show'}</button>
    </div>
    <div class="console-body">${body}</div>
  </article>`
}

function lockIcon(): string {
  return '<svg class="lock-icon" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.2" y="7" width="9.6" height="6.5" rx="1.5" /><path d="M5.4 7V5.2a2.6 2.6 0 0 1 5.2 0V7" /></svg>'
}

const LOCKED_LABEL = 'Locked while preparing shaders'

function overrideMessageHtml(parsed: LaunchOverrides): string {
  if (parsed.error) {
    return `<p class="inline-message bad" id="override-message" role="status">${esc(parsed.error)}</p>`
  }
  if (parsed.entries.length) {
    const list = parsed.entries.map(([key, value]) => `${key}=${value}`).join(', ')
    const count = parsed.entries.length === 1 ? '1 override' : `${parsed.entries.length} overrides`
    return `<p class="inline-message ok" id="override-message" role="status">${count} active: <code>${esc(list)}</code></p>`
  }
  return '<p class="inline-message" id="override-message" role="status"></p>'
}

function preparePercent(): number {
  if (prepareTotal && prepareTotal > 0 && prepareDone != null) {
    return Math.max(0, Math.min(100, Math.round((prepareDone / prepareTotal) * 100)))
  }
  return 0
}

function prepareCountLabel(): string {
  if (prepareTotal != null && prepareTotal > 0) {
    return `${prepareDone ?? 0} / ${prepareTotal} shaders`
  }
  if (preparing) return 'Scanning shaders…'
  return 'No shader count yet'
}

function formatElapsed(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0')
  const ss = String(seconds % 60).padStart(2, '0')
  return `${mm}:${ss}`
}

function prepareElapsedMsNow(): number {
  if (preparing && prepareStartedAt != null) return Date.now() - prepareStartedAt
  return prepareElapsedMs
}

function startPrepareTimer(): void {
  stopPrepareTimer()
  prepareTimer = window.setInterval(() => {
    const elapsed = document.getElementById('prepare-elapsed')
    if (elapsed) elapsed.textContent = formatElapsed(prepareElapsedMsNow())
  }, 250)
}

function stopPrepareTimer(): void {
  if (prepareTimer != null) {
    window.clearInterval(prepareTimer)
    prepareTimer = null
  }
}

function specText(value: string | undefined): string {
  return value && value.trim() ? esc(value) : 'N/A'
}

function pcSpecsCardHtml(): string {
  const specs = systemSpecs
  const psuOverride = config.gtx.psuOverride ?? ''
  const rows: [string, string][] = [
    ['Windows', specText(specs?.os)],
    ['CPU', specText(specs?.cpu)],
    ['GPU', specText(specs?.gpu)],
    ['RAM', specText(specs?.ram)],
    ['Storage', specText(specs?.storage)],
  ]
  return `<article class="card specs-card">
    <div class="card-head">
      <h2>PC Specs</h2>
    </div>
    <dl class="specs-list">
      ${rows.map(([label, value]) => `<div class="spec-row">
        <dt>${label}</dt>
        <dd title="${value}">${value}</dd>
      </div>`).join('')}
      <div class="spec-row spec-row-psu">
        <dt><label for="psuOverride">PSU</label></dt>
        <dd><input id="psuOverride" type="text" data-gtx="psuOverride" value="${esc(psuOverride)}" placeholder="${esc(specs?.psu ?? 'N/A')}" spellcheck="false" autocomplete="off" title="Windows does not report the PSU. Enter your PSU model or wattage." /></dd>
      </div>
    </dl>
  </article>`
}

function launchTabHtml(): string {
  const shaderOk = Boolean(boot.runtime.shaderReplace)
  const runtimesOk = runtimesReady(runtimeAudit)
  const ready = target.exists && shaderOk && runtimesOk
  const readyLabel = running ? 'Running' : ready ? 'Ready' : 'Not ready'
  const runtimesLabel = runtimeAudit
    ? `${runtimeAudit.verified} / ${runtimeAudit.total} Verified`
    : 'Checking runtimes…'
  const statusText = updateInfo?.updateAvailable
    ? `Vodka GTX v${updateInfo.latestVersion} is available — open Paths & About.`
    : updateMessage
  const locked = preparing
  const parsedOverrides = parseLaunchOverrides(config.gtx.launchOverrides ?? '')
  const overrideError = Boolean(parsedOverrides.error)
  const percent = preparePercent()
  const indeterminate = preparing && (prepareTotal == null || prepareTotal <= 0)
  const elapsedText = formatElapsed(prepareElapsedMsNow())
  return `<section class="tab-section">
    <div class="launch-layout">
      <article class="card play-card">
        <div class="card-head">
          <div class="play-head-copy">
            <h2>Play</h2>
            <p class="card-sub" title="${esc(target.path)}">${esc(target.path)} · ${esc(resolutionLabel())}</p>
          </div>
          <span class="status-pill ${running ? 'live' : ready ? 'ok' : 'bad'}"><i></i>${esc(readyLabel)}</span>
        </div>
        <div class="status-pills">
          <span class="status-pill ${target.exists ? 'ok' : 'bad'}"><i></i>${target.exists ? 'Target found' : 'Target missing'}</span>
          <span class="status-pill ${shaderOk ? 'ok' : 'bad'}"><i></i>${shaderOk ? 'Shaders found' : 'Shaders missing'}</span>
          <span class="status-pill ${runtimesOk ? 'ok' : 'bad'}" title="${esc(runtimeAudit?.runtimesDir ?? '')}"><i></i>${esc(runtimesLabel)}</span>
        </div>
        <div class="launch-actions">
          <button type="button" class="btn-play${locked ? ' locked' : ''}" id="play-btn" data-action="play"${running || saveBusy || locked || !runtimesOk ? ' disabled' : ''}${locked ? ` title="${LOCKED_LABEL}"` : !runtimesOk ? ' title="Download the required runtimes in the Runtimes tab."' : ''}>
            <span class="btn-play-copy">
              <span class="kicker">Launch</span>
              <span class="btn-play-title">Play</span>
              <span class="btn-play-sub">${locked ? `${lockIcon()} ${LOCKED_LABEL}` : !runtimesOk ? 'Runtimes missing' : 'vodka.exe'}</span>
            </span>
            <span class="btn-play-arrow" aria-hidden="true">${locked ? lockIcon() : '↗'}</span>
          </button>
          <button type="button" class="btn-stop" id="stop-btn" data-action="stop"${running ? '' : ' disabled'}>
            <span class="kicker">Process</span>
            <span class="btn-stop-title">Stop</span>
          </button>
        </div>
        <p class="process" id="process-message" role="status">${esc(processMessage)}</p>
        <p class="process update-status${updateError ? ' bad' : ''}" id="update-status" role="status">${esc(statusText)}</p>
      </article>
      ${pcSpecsCardHtml()}
      <article class="card launch-command-card">
        <div class="card-head">
          <div>
            <h2>Launch Command</h2>
          </div>
        </div>
        <div class="field-group command-field">
          <label for="launchOverrides">Environment overrides</label>
          <input id="launchOverrides" type="text" data-gtx="launchOverrides" value="${esc(config.gtx.launchOverrides ?? '')}" placeholder="e.g. LARP_PROMOTE_BINDINGS=0, LARP_ALIAS_SHARE=0" spellcheck="false" autocomplete="off" />
          <p class="field-hint">Comma-separated KEY=VALUE pairs. They override the LARP toggles.</p>
          ${overrideMessageHtml(parsedOverrides)}
        </div>
        <div class="actions">
          <button type="button" class="btn-pill primary relaunch-btn" id="relaunch-btn" data-action="relaunch"${saveBusy || locked || overrideError ? ' disabled' : ''}${locked ? ` title="${LOCKED_LABEL}"` : ''}>
            ${locked ? `${lockIcon()} Relaunch` : 'Relaunch'}
          </button>
          <span class="fineprint relaunch-hint">${locked ? LOCKED_LABEL : 'Restarts vodka.exe with these settings.'}</span>
        </div>
      </article>
      <article class="card prepare-card">
        <div class="card-head">
          <div>
            <h2>Prepare Shaders</h2>
          </div>
          <button type="button" class="btn-pill${preparing ? ' danger' : ' primary'}" id="prepare-btn" data-action="${preparing ? 'cancel-prepare' : 'prepare-shaders'}"${!preparing && (saveBusy || overrideError) ? ' disabled' : ''}>
            ${preparing ? 'Cancel' : 'Prepare Shaders'}
          </button>
        </div>
        <div class="prepare-progress-row">
          <div class="progress-track${indeterminate ? ' indeterminate' : ''}" id="prepare-progress" role="progressbar" aria-label="Shader preparation progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}">
            <div class="progress-fill" style="width:${indeterminate ? 35 : percent}%"></div>
          </div>
          <span class="prepare-percent" id="prepare-percent">${indeterminate ? '…' : `${percent}%`}</span>
        </div>
        <div class="prepare-stats">
          <span class="prepare-count" id="prepare-count">${esc(prepareCountLabel())}</span>
          <span class="prepare-elapsed" id="prepare-elapsed" title="Elapsed time">${esc(elapsedText)}</span>
        </div>
        <p class="process" id="prepare-message" role="status">${esc(prepareMessage)}</p>
      </article>
    </div>
    ${consoleCardHtml()}
  </section>`
}

function syncStatusHtml(snapshot: GameSettingsSnapshot | null): string {
  if (gameSettingsError) {
    return `<p class="status bad" role="status">${esc(gameSettingsError)}</p>`
  }
  if (!snapshot) {
    return '<p class="status" role="status">Loading settings.ini…</p>'
  }
  const prefix = snapshot.exists
    ? 'Synced with'
    : 'File not found yet. The first change creates'
  return `<p class="status ${snapshot.exists ? 'ok' : 'warn'}" id="settings-sync-status" role="status" title="${esc(snapshot.path)}">${prefix} <code>${esc(snapshot.path)}</code></p>`
}

function gameSettingItemHtml(def: GameSettingDef, values: Record<string, string>): string {
  const current = currentSettingValue(values, def.key)
  const choices = settingOptions(def, current)
    .map(choice => `<option value="${esc(choice.value)}"${choice.value === current ? ' selected' : ''}>${esc(choice.label)}</option>`)
    .join('')
  const badge = def.restart
    ? `<span class="restart-badge" title="The game needs a restart to apply this setting: ${esc(def.whenNote)}">Restart</span>`
    : ''
  return `<div class="setting-item">
    <div class="setting-meta">
      <div class="setting-title-row">
        <label for="set-${esc(def.key)}">${esc(def.label)}</label>
        ${badge}
      </div>
      <p class="setting-desc">${esc(def.about)}</p>
      <code class="env-code">[${esc(def.section)}] ${esc(def.key)}</code>
    </div>
    <select id="set-${esc(def.key)}" data-setting="${esc(def.key)}" aria-label="${esc(def.label)}">${choices}</select>
  </div>`
}

function graphicsTabHtml(): string {
  const snapshot = gameSettings
  const values = snapshot?.values ?? {}
  const groups = GAME_SETTING_GROUPS
    .filter(group => group.keys.length > 0)
    .map(group => `<article class="card settings-group">
      <div class="card-head">
        <div>
          <h2>${esc(group.title)}</h2>
          <p class="card-sub">${esc(group.description)}</p>
        </div>
        <span class="version-tag">${group.keys.length} settings</span>
      </div>
      <div class="settings-list">
        ${group.keys.map(key => {
          const def = GAME_SETTINGS.find(setting => setting.key === key)!
          return gameSettingItemHtml(def, values)
        }).join('')}
      </div>
    </article>`).join('')
  return `<section class="tab-section">
    <header class="section-head">
      <h1>Graphics</h1>
      <p class="section-sub">Game picture settings from <code>settings.ini</code>, shared with the F10 menu.</p>
    </header>
    <article class="card settings-toolbar">
      <div class="card-head">
        <div>
          <h2>settings.ini sync</h2>
          <p class="card-sub">Changes save straight to the game file. <span class="restart-badge">Restart</span> settings apply at the next game start.</p>
        </div>
        <button type="button" class="btn-ghost" data-action="reload-settings"${gameSettingsLoading ? ' disabled' : ''}>Reload</button>
      </div>
      ${syncStatusHtml(snapshot)}
    </article>
    ${groups}
  </section>`
}

function larpTabHtml(): string {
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
      <h1>LARP</h1>
      <p class="section-sub">Console profile, upscaler and LARP_* toggles for the game process.</p>
    </header>
    <article class="card play-profile-card">
      <div class="card-head">
        <div>
          <h2>Play profile</h2>
          <p class="card-sub">Applied every time you press Play.</p>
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
      <p class="hidden-note">Hidden on this GTX profile: ${esc(HIDDEN_GTX_FEATURES.join(' · '))}.</p>
    </article>
    <article class="card larp-toggles-card">
      <div class="card-head">
        <div>
          <h2>LARP toggles</h2>
          <p class="card-sub">Only changed values are sent to the game process. “Game default (unset)” removes the variable.</p>
        </div>
        <button type="button" class="btn-ghost" data-action="reset-env">Reset tuning</button>
      </div>
      <div class="toggle-scroll"><div class="toggle-list">${toggles}</div></div>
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
      <h1>Paths &amp; About</h1>
      <p class="section-sub">Target paths, release check and credits.</p>
    </header>
    <div class="about-grid">
      <article class="card target-card">
        <div class="card-head">
          <div>
            <h2>Game target &amp; paths</h2>
            <p class="card-sub">The launcher runs the selected executable from the runtime folder.</p>
          </div>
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
          <label for="coreExe">vodka.exe executable path</label>
          <div class="path-control">
            <input id="coreExe" type="text" readonly value="${esc(corePath)}" title="${esc(corePath)}" />
            <button type="button" class="btn-pill" data-action="browse-exe">Browse…</button>
            <button type="button" class="btn-pill ghost" data-action="use-default" title="Use vodka.exe">Use default</button>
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
          <p class="fineprint">Reads GitHub release metadata only. It never downloads files or changes <code>vodka.exe</code>, <code>vodka.exe.smooth</code> or <code>launcher-config.json</code>.</p>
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
  if (activeTab === 'larp') return larpTabHtml()
  if (activeTab === 'runtimes') return runtimesTabHtml()
  if (activeTab === 'about') return aboutTabHtml()
  return launchTabHtml()
}

function render(): void {
  const noticeText = notice || boot.notice
  const nextTheme = theme === 'light' ? 'dark' : 'light'
  const prevContent = app.querySelector<HTMLElement>('.content')
  const contentScroll = prevContent?.scrollTop ?? 0
  const innerScrolls = new Map<string, number>()
  app.querySelectorAll<HTMLElement>('[data-scroll]').forEach(el => {
    if (el.dataset.scroll && el.scrollTop > 0) innerScrolls.set(el.dataset.scroll, el.scrollTop)
  })
  app.innerHTML = `
    <div class="app-shell">
      <header class="topbar" data-tauri-drag-region>
        <div class="brand" data-tauri-drag-region>
          <span class="brand-mark" aria-hidden="true"><img src="${dogUrl}" alt="" /></span>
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
        <div class="window-controls">
          <button type="button" class="window-btn" data-action="window-minimize" aria-label="Minimize" title="Minimize">
            <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" aria-hidden="true"><path d="M2 6h8" /></svg>
          </button>
          <button type="button" class="window-btn" data-action="window-maximize" aria-label="Maximize or restore" title="Maximize or restore">
            <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" aria-hidden="true"><rect x="2.2" y="2.2" width="7.6" height="7.6" rx="1" /></svg>
          </button>
          <button type="button" class="window-btn close" data-action="window-close" aria-label="Close" title="Close">
            <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" aria-hidden="true"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7" /></svg>
          </button>
        </div>
      </header>
      ${noticeText ? `<div class="notice${noticeError || boot.notice ? ' error' : ''}" role="status">${esc(noticeText)}</div>` : ''}
      ${runtimesPromptHtml()}
      <main class="content">${contentHtml()}</main>
    </div>`
  const content = app.querySelector<HTMLElement>('.content')
  if (content) content.scrollTop = contentScroll
  app.querySelectorAll<HTMLElement>('[data-scroll]').forEach(el => {
    const saved = el.dataset.scroll ? innerScrolls.get(el.dataset.scroll) : undefined
    if (saved) el.scrollTop = saved
  })
  const logEl = document.getElementById('log')
  if (logEl) {
    logEl.textContent = logs.join('\n')
    logEl.scrollTop = logEl.scrollHeight
  }
}

async function loadGameSettings(renderAfter: boolean): Promise<void> {
  gameSettingsLoading = true
  try {
    gameSettings = await invoke<GameSettingsSnapshot>('read_game_settings')
    gameSettingsError = ''
  } catch (error) {
    gameSettingsError = String(error)
  } finally {
    gameSettingsLoading = false
  }
  if (renderAfter && activeTab === 'graphics') {
    const before = document.querySelector<HTMLElement>('.content')
    const top = before?.scrollTop ?? 0
    render()
    const after = document.querySelector<HTMLElement>('.content')
    if (after) after.scrollTop = top
  }
}

async function writeGameSetting(key: string, value: string): Promise<void> {
  try {
    gameSettings = await invoke<GameSettingsSnapshot>('write_game_setting', { key, value })
    gameSettingsError = ''
    const snapshot = gameSettings
    const current = document.getElementById('settings-sync-status')
    if (current) {
      current.outerHTML = syncStatusHtml(snapshot)
    } else {
      const toolbar = document.querySelector<HTMLElement>('.settings-toolbar')
      if (toolbar) {
        const holder = document.createElement('div')
        holder.innerHTML = syncStatusHtml(snapshot)
        if (holder.firstElementChild) toolbar.appendChild(holder.firstElementChild)
      }
    }
  } catch (error) {
    setNotice(String(error))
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
  if (play) play.disabled = running || saveBusy || preparing || !runtimesReady(runtimeAudit)
  const stop = document.getElementById('stop-btn') as HTMLButtonElement | null
  if (stop) stop.disabled = !running
  const relaunchBtn = document.getElementById('relaunch-btn') as HTMLButtonElement | null
  if (relaunchBtn) {
    relaunchBtn.disabled = saveBusy || preparing || Boolean(parseLaunchOverrides(config.gtx.launchOverrides ?? '').error)
  }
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

async function copyText(text: string): Promise<void> {
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(text)
      return
    }
  } catch {
    // Fall back to the selection copy below.
  }
  const area = document.createElement('textarea')
  area.value = text
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  document.execCommand('copy')
  area.remove()
}

async function loadSpecs(): Promise<void> {
  try {
    systemSpecs = await invoke<SystemSpecs>('read_specs')
  } catch {
    systemSpecs = null
  }
  render()
}

async function loadRuntimes(): Promise<void> {
  try {
    runtimeAudit = await invoke<RuntimeAudit>('audit_runtimes', { config })
    runtimesError = ''
  } catch (error) {
    runtimesError = String(error)
  }
  render()
}

async function browseRuntimesFolder(): Promise<void> {
  if (runtimesBusy) return
  const picked = await open({ title: 'Select the runtimes folder', directory: true, multiple: false })
  if (typeof picked !== 'string') return
  config.gtx.runtimesDir = picked
  render()
  await saveConfig()
  await loadRuntimes()
}

async function resetRuntimesFolder(): Promise<void> {
  if (runtimesBusy) return
  config.gtx.runtimesDir = ''
  render()
  await saveConfig()
  await loadRuntimes()
}

async function downloadRuntimes(): Promise<void> {
  if (runtimesBusy) return
  await saveQueue
  runtimesBusy = true
  runtimeActiveId = null
  runtimesMessageError = false
  runtimesMessage = 'Preparing download…'
  render()
  try {
    runtimeAudit = await invoke<RuntimeAudit>('download_runtimes', { config })
    runtimesError = ''
    runtimesMessage = runtimesReady(runtimeAudit) ? 'All runtimes verified.' : 'Some runtimes still need attention.'
    runtimesMessageError = !runtimesReady(runtimeAudit)
  } catch (error) {
    runtimesMessage = String(error)
    runtimesMessageError = true
  } finally {
    runtimesBusy = false
    runtimeActiveId = null
    try {
      runtimeAudit = await invoke<RuntimeAudit>('audit_runtimes', { config })
    } catch {
      // Keep the previous audit if a recheck fails.
    }
    render()
  }
}

async function downloadRuntime(id: string, force: boolean): Promise<void> {
  if (runtimesBusy) return
  await saveQueue
  runtimesBusy = true
  runtimeActiveId = id
  runtimesMessageError = false
  runtimesMessage = force ? 'Re-downloading and verifying…' : 'Downloading and verifying…'
  render()
  try {
    runtimeAudit = await invoke<RuntimeAudit>('download_runtime', { config, id, force })
    runtimesError = ''
    runtimesMessage = 'Runtime verified.'
  } catch (error) {
    runtimesMessage = String(error)
    runtimesMessageError = true
  } finally {
    runtimesBusy = false
    runtimeActiveId = null
    try {
      runtimeAudit = await invoke<RuntimeAudit>('audit_runtimes', { config })
    } catch {
      // Keep the previous audit if a recheck fails.
    }
    render()
  }
}

async function importRuntime(id: string): Promise<void> {
  if (runtimesBusy) return
  const picked = await open({
    title: 'Select runtime files or archive',
    directory: false,
    multiple: true,
    filters: [{ name: 'Runtime files', extensions: ['dll', 'zip', 'nupkg', 'txt', 'md'] }],
  })
  const files = Array.isArray(picked) ? picked : typeof picked === 'string' ? [picked] : []
  if (!files.length) return
  await saveQueue
  runtimesBusy = true
  runtimesMessageError = false
  runtimesMessage = 'Importing and verifying files…'
  render()
  try {
    runtimeAudit = await invoke<RuntimeAudit>('import_runtime', { config, id, files })
    runtimesError = ''
    runtimesMessage = 'Import finished.'
  } catch (error) {
    runtimesMessage = String(error)
    runtimesMessageError = true
  } finally {
    runtimesBusy = false
    render()
  }
}

async function openRuntimeFolder(id?: string): Promise<void> {
  try {
    await invoke('open_runtime_folder', { config, id: id ?? null })
  } catch (error) {
    runtimesMessage = String(error)
    runtimesMessageError = true
    render()
  }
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
  } else if (key === 'upscaler' || key === 'upscalerMode' || key === 'checkOnStartup' || key === 'updateRepo' || key === 'launchOverrides' || key === 'psuOverride') {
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

async function launchInputsReady(): Promise<boolean> {
  await saveQueue
  const errors = validateConfig(config)
  if (errors.length) {
    setNotice(errors[0])
    return false
  }
  const parsed = parseLaunchOverrides(config.gtx.launchOverrides ?? '')
  if (parsed.error) {
    setNotice(parsed.error)
    return false
  }
  return true
}

async function relaunch(): Promise<void> {
  if (preparing || !(await launchInputsReady())) return
  try {
    await invoke('relaunch_game', { config })
  } catch (error) {
    processMessage = String(error)
    pushLog(`[launcher] ${processMessage}`)
    updateDynamic()
  }
}

async function prepareShaders(): Promise<void> {
  if (preparing || !(await launchInputsReady())) return
  try {
    await invoke('start_prepare_shaders', { config })
  } catch (error) {
    prepareMessage = String(error)
    pushLog(`[launcher] ${prepareMessage}`)
    render()
  }
}

async function cancelPrepare(): Promise<void> {
  try {
    await invoke('cancel_prepare_shaders')
  } catch (error) {
    setNotice(String(error))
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
        if (activeTab === 'graphics') void loadGameSettings(true)
        if (activeTab === 'runtimes') void loadRuntimes()
        return
      }
      switch (button.dataset.action) {
        case 'reload-settings':
          await loadGameSettings(true)
          break
        case 'window-minimize':
          await getCurrentWindow().minimize()
          break
        case 'window-maximize':
          await getCurrentWindow().toggleMaximize()
          break
        case 'window-close':
          await getCurrentWindow().close()
          break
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
        case 'relaunch':
          await relaunch()
          break
        case 'prepare-shaders':
          await prepareShaders()
          break
        case 'cancel-prepare':
          await cancelPrepare()
          break
        case 'reset-env':
          await resetEnv()
          break
        case 'open-runtimes':
          activeTab = 'runtimes'
          render()
          void loadRuntimes()
          break
        case 'runtimes-recheck':
          await loadRuntimes()
          break
        case 'runtimes-download':
          await downloadRuntimes()
          break
        case 'runtime-download':
          if (button.dataset.id) await downloadRuntime(button.dataset.id, button.dataset.force === '1')
          break
        case 'runtimes-browse':
          await browseRuntimesFolder()
          break
        case 'runtimes-reset-folder':
          await resetRuntimesFolder()
          break
        case 'runtimes-open-folder':
          await openRuntimeFolder()
          break
        case 'runtimes-copy':
          if (runtimeAudit) {
            await copyText(runtimeAudit.runtimesDir)
            copiedPath = true
            render()
            window.setTimeout(() => {
              copiedPath = false
              render()
            }, 1500)
          }
          break
        case 'runtime-import':
          if (button.dataset.id) await importRuntime(button.dataset.id)
          break
        case 'runtime-folder':
          await openRuntimeFolder(button.dataset.id)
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

  app.addEventListener('dblclick', event => {
    const el = event.target as HTMLElement | null
    if (!el || !el.hasAttribute('data-tauri-drag-region')) return
    void getCurrentWindow().toggleMaximize()
  })

  app.addEventListener('change', async event => {
    const targetEl = event.target
    if (!(targetEl instanceof HTMLInputElement || targetEl instanceof HTMLSelectElement)) return
    const value = targetEl instanceof HTMLInputElement && targetEl.type === 'checkbox'
      ? targetEl.checked
      : targetEl.value
    if (targetEl.dataset.setting) {
      await writeGameSetting(targetEl.dataset.setting, String(value))
      return
    }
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
      defaultCoreExe: 'vodka.exe',
      target: { path: 'vodka.exe', exists: false, isDefault: true },
      runtime: { root: '', dataDir: '', cacheDir: '', shaderReplace: null, runtimesDir: '', sdlDir: '', fsrDir: '', d3d12Dir: '', bindings: null },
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
  await listen<RuntimeProgress>('gtx-runtimes', event => {
    if (!runtimesBusy) return
    runtimesMessage = event.payload.message
    runtimeActiveId = event.payload.id
    const message = document.getElementById('runtimes-message')
    if (message) message.textContent = runtimesMessage
    if (runtimeActiveId) {
      const badge = document.querySelector<HTMLElement>(`[data-runtime-sha="${runtimeActiveId}"]`)
      if (badge) {
        badge.textContent = 'Downloading…'
        badge.className = 'badge sha-badge warn'
      }
    }
  })
  await listen<PrepareStatus>('gtx-prepare', event => {
    const payload = event.payload
    if (payload.running && !preparing) {
      preparing = true
      prepareStartedAt = Date.now()
      prepareElapsedMs = 0
      prepareDone = null
      prepareTotal = null
      startPrepareTimer()
    }
    if (!payload.running && preparing) {
      if (prepareStartedAt != null) prepareElapsedMs = Date.now() - prepareStartedAt
      prepareStartedAt = null
      preparing = false
      stopPrepareTimer()
    }
    prepareMessage = payload.message
    if (payload.done != null) prepareDone = payload.done
    if (payload.total != null) prepareTotal = payload.total
    render()
  })
  window.addEventListener('focus', () => {
    if (activeTab === 'graphics' && !gameSettingsLoading) void loadGameSettings(true)
  })
  render()
  void loadSpecs()
  void loadRuntimes()
  if (config.gtx.checkOnStartup) void checkUpdates(false)
}

void start()

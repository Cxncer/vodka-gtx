// Pure rules for the Vodka GTX launcher. No DOM or Tauri imports, so Node tests
// can run this file directly.

export const DEFAULT_CORE_EXE = 'vodka.exe'
export const LEGACY_CORE_EXES = ['vodka.exe', 'larp.exe'] as const
export const GAME_EXE = 'game_scarlett_master.exe'
export const DEFAULT_UPDATE_REPO = 'Cxncer/vodka-gtx'
export const CURRENT_VERSION = '0.1.0'
export const FRAME_GENERATION_MODE = 'off'

export const HIDDEN_GTX_FEATURES = [
  'DLSS upscaling and DLSS frame generation',
  'MVFG / multi-frame generation',
  'Ultrawide',
  'Ray Reconstruction',
  'Neural Rendering (DLSS 5)',
  'Reflex 2 Frame Warp',
] as const

export interface Credit {
  name: string
  role: string
  url: string | null
}

export const CREDITS: Credit[] = [
  { name: 'SKUZA', role: 'Original VODKA creator', url: 'https://github.com/skuza-oss/vodka' },
  { name: 'cgz12345', role: 'NoMesh work (Vodka Legacy)', url: 'https://github.com/cgz12345/larp-nomesh-patch' },
  { name: 'Cxncer', role: 'Vodka GTX', url: 'https://github.com/Cxncer/vodka-gtx' },
]

export interface GtxEnv {
  meshScopedBarriers: string
  ambientProbeGrid: string
  ambientFastResolve: string
  ambientAoTaps: string
  skipShadowMesh: string
  topologyQuads: string
  aliasShare: string
  asyncCompute: string
}

export type GtxEnvKey = keyof GtxEnv

export interface GtxEnvOption {
  value: string
  label: string
}

export interface GtxEnvToggle {
  key: GtxEnvKey
  env: string
  label: string
  description: string
  options: GtxEnvOption[]
}

const unset: GtxEnvOption = { value: '', label: 'Game default (unset)' }
const onOff: GtxEnvOption[] = [unset, { value: '1', label: 'On (1)' }, { value: '0', label: 'Off (0)' }]

export const GTX_ENV_TOGGLES: GtxEnvToggle[] = [
  {
    key: 'meshScopedBarriers',
    env: 'LARP_MESH_SCOPED_BARRIERS',
    label: 'Mesh scoped barriers',
    description: 'Limit D3D12 barriers to the mesh work that needs them.',
    options: onOff,
  },
  {
    key: 'ambientProbeGrid',
    env: 'LARP_AMBIENT_PROBE_GRID',
    label: 'Ambient probe grid',
    description: 'Probe grid size for the non-RT ambient lighting pass.',
    options: [
      unset,
      { value: '80x45', label: '80×45' },
      { value: '48x27', label: '48×27' },
      { value: '64x36', label: '64×36' },
      { value: '96x54', label: '96×54' },
    ],
  },
  {
    key: 'ambientFastResolve',
    env: 'LARP_AMBIENT_FAST_RESOLVE',
    label: 'Ambient fast resolve',
    description: 'Use the faster ambient probe resolve path.',
    options: onOff,
  },
  {
    key: 'ambientAoTaps',
    env: 'LARP_AMBIENT_AO_TAPS',
    label: 'Ambient AO taps',
    description: 'Depth ambient-occlusion sample count.',
    options: [
      unset,
      { value: '4', label: '4 taps' },
      { value: '6', label: '6 taps' },
      { value: '8', label: '8 taps' },
      { value: '12', label: '12 taps' },
      { value: '16', label: '16 taps' },
    ],
  },
  {
    key: 'skipShadowMesh',
    env: 'LARP_SKIP_SHADOW_MESH',
    label: 'Skip shadow mesh',
    description: 'Skip shadow mesh work for far cascades or all shadow meshes.',
    options: [
      unset,
      { value: '1', label: 'All shadow meshes (1)' },
      { value: 'far', label: 'Far cascades (far)' },
      { value: 'keep=1', label: 'Keep 1 (keep=1)' },
      { value: 'keep=2', label: 'Keep 2 (keep=2)' },
      { value: 'keep=4', label: 'Keep 4 (keep=4)' },
    ],
  },
  {
    key: 'topologyQuads',
    env: 'LARP_TOPOLOGY_QUADS',
    label: 'Topology quads',
    description: 'Quad topology path for the emulated mesh work.',
    options: onOff,
  },
  {
    key: 'aliasShare',
    env: 'LARP_ALIAS_SHARE',
    label: 'Alias share',
    description: 'Share aliased memory slabs on the card.',
    options: onOff,
  },
  {
    key: 'asyncCompute',
    env: 'LARP_ASYNC_COMPUTE',
    label: 'Async compute',
    description: 'Use the asynchronous compute queue for compute work.',
    options: onOff,
  },
]

export const GTX_ENV_KEYS: string[] = GTX_ENV_TOGGLES.map(t => t.env)

export const UPSCALER_CHOICES: GtxEnvOption[] = [
  { value: 'fsr', label: 'FSR' },
  { value: 'off', label: 'Game Default (TAAU)' },
]

export const UPSCALER_MODE_CHOICES: GtxEnvOption[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'quality', label: 'Quality' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'performance', label: 'Performance' },
  { value: 'ultra performance', label: 'Ultra Performance' },
]

export const CONSOLE_CHOICES: GtxEnvOption[] = [
  { value: 'series-s', label: 'Series S' },
  { value: 'series-x', label: 'Series X' },
]

export interface GtxSettings {
  env: GtxEnv
  runtimeDir: string
  upscaler: string
  upscalerMode: string
  checkOnStartup: boolean
  updateRepo: string
  explicitCore: boolean
  launchOverrides: string
  psuOverride: string
  runtimesDir: string
}

export interface Paths {
  gameDir: string
  larpExe: string
  dataDir: string
  cacheDir: string
  bindings: string
  shaderReplace: string
  modsDir: string
}

export interface LaunchSettings {
  console: string
  skipIntro: boolean
  [key: string]: unknown
}

export interface Config {
  paths: Paths
  launch: LaunchSettings
  gtx: GtxSettings
  [key: string]: unknown
}

export interface UpdateInfo {
  currentVersion: string
  latestVersion: string
  updateAvailable: boolean
  releaseName: string
  releaseUrl: string
  notes: string
  publishedAt: string
}

export interface TargetStatus {
  path: string
  exists: boolean
  isDefault: boolean
}

export interface SystemSpecs {
  os: string
  cpu: string
  gpu: string
  ram: string
  storage: string
  psu: string
}

export interface RuntimeInfo {
  root: string
  dataDir: string
  cacheDir: string
  shaderReplace: string | null
  runtimesDir: string
  sdlDir: string
  fsrDir: string
  d3d12Dir: string
  bindings: string | null
}

export type RuntimeState = 'verified' | 'missing' | 'mismatch'

export interface RuntimeStatus {
  id: string
  name: string
  version: string
  folder: string
  path: string
  status: RuntimeState
  missing: string[]
  mismatched: string[]
}

export interface RuntimeAudit {
  root: string
  runtimesDir: string
  verified: number
  total: number
  runtimes: RuntimeStatus[]
}

export interface RuntimeProgress {
  id: string | null
  message: string
}

/// True when all three required runtimes are present and verified by SHA-256.
export function runtimesReady(audit: RuntimeAudit | null): boolean {
  return Boolean(audit && audit.total > 0 && audit.verified === audit.total)
}

export interface SaveResult {
  target: TargetStatus
  runtime: RuntimeInfo
}

export interface Bootstrap {
  config: Config
  configPath: string
  version: string
  defaultCoreExe: string
  target: TargetStatus
  runtime: RuntimeInfo
  platform: string
  notice: string | null
}

export function emptyGtxEnv(): GtxEnv {
  return {
    meshScopedBarriers: '',
    ambientProbeGrid: '',
    ambientFastResolve: '',
    ambientAoTaps: '',
    skipShadowMesh: '',
    topologyQuads: '',
    aliasShare: '',
    asyncCompute: '',
  }
}

export interface LaunchOverrides {
  entries: [string, string][]
  error: string
}

/** Parse comma-separated KEY=VALUE overrides. Empty segments are skipped. */
export function parseLaunchOverrides(raw: string): LaunchOverrides {
  const entries: [string, string][] = []
  for (const segment of raw.split(',')) {
    const piece = segment.trim()
    if (!piece) continue
    const eq = piece.indexOf('=')
    if (eq < 0) {
      return { entries: [], error: `Malformed entry "${piece}". Use KEY=VALUE pairs separated by commas.` }
    }
    const key = piece.slice(0, eq).trim()
    const value = piece.slice(eq + 1).trim()
    if (!key) {
      return { entries: [], error: `Malformed entry "${piece}". The key must not be empty.` }
    }
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      return { entries: [], error: `Malformed key "${key}" in "${piece}". Use letters, digits and underscores.` }
    }
    entries.push([key, value])
  }
  return { entries, error: '' }
}

export function defaultGtxSettings(): GtxSettings {
  return {
    env: emptyGtxEnv(),
    runtimeDir: '',
    upscaler: 'fsr',
    upscalerMode: 'auto',
    checkOnStartup: true,
    updateRepo: DEFAULT_UPDATE_REPO,
    explicitCore: false,
    launchOverrides: '',
    psuOverride: '',
    runtimesDir: '',
  }
}

export function isValidEnvValue(key: GtxEnvKey, value: string): boolean {
  if (value === '') return true
  switch (key) {
    case 'ambientProbeGrid': {
      const match = /^(\d{1,3})x(\d{1,3})$/.exec(value)
      if (!match) return false
      const w = Number(match[1])
      const h = Number(match[2])
      return w >= 8 && w <= 512 && h >= 8 && h <= 512
    }
    case 'ambientAoTaps':
      return /^\d{1,2}$/.test(value) && Number(value) >= 1 && Number(value) <= 64
    case 'skipShadowMesh':
      if (value === '1' || value === 'far') return true
      if (/^keep=\d{1,2}$/.test(value)) {
        const keep = Number(value.slice(5))
        return keep >= 0 && keep <= 32
      }
      return false
    default:
      return value === '0' || value === '1'
  }
}

export function validateGtxEnv(env: Partial<GtxEnv>): string[] {
  const errors: string[] = []
  for (const toggle of GTX_ENV_TOGGLES) {
    const value = env[toggle.key] ?? ''
    if (typeof value !== 'string' || !isValidEnvValue(toggle.key, value)) {
      errors.push(`${toggle.env} has an unsupported value: ${String(value)}`)
    }
  }
  return errors
}

export function gtxEnvEntries(env: Partial<GtxEnv>): [string, string][] {
  const entries: [string, string][] = []
  for (const toggle of GTX_ENV_TOGGLES) {
    const value = env[toggle.key] ?? ''
    if (value !== '') entries.push([toggle.env, value])
  }
  return entries
}

export function isValidUpdateRepo(repo: string): boolean {
  const parts = repo.split('/')
  return parts.length === 2 && parts.every(part =>
    part.length > 0 && part !== '.' && part !== '..' && !part.includes('..') && /^[A-Za-z0-9_.-]+$/.test(part))
}

export function isCoreFileName(name: string): boolean {
  const lower = name.toLowerCase()
  return lower.endsWith('.exe') || lower.endsWith('.exe.smooth') || lower.endsWith('.exe.smooth2')
}

/// Parent folder of a Windows or POSIX path. Used to keep the runtime folder
/// when the target changes.
export function parentFolder(path: string): string {
  const trimmed = path.replace(/[\\/]+$/, '')
  const slash = Math.max(trimmed.lastIndexOf('\\'), trimmed.lastIndexOf('/'))
  if (slash < 0) return ''
  if (slash === 2 && trimmed[1] === ':') return trimmed.slice(0, 3)
  return trimmed.slice(0, slash)
}

export function validateConfig(config: Config): string[] {
  const errors: string[] = []
  if (!CONSOLE_CHOICES.some(choice => choice.value === config.launch.console)) {
    errors.push('Choose a supported console profile.')
  }
  if (!UPSCALER_CHOICES.some(choice => choice.value === config.gtx.upscaler)) {
    errors.push('Choose FSR or Game Default (TAAU) as the upscaler.')
  }
  if (!UPSCALER_MODE_CHOICES.some(choice => choice.value === config.gtx.upscalerMode)) {
    errors.push('Choose a supported FSR mode.')
  }
  if (!isValidUpdateRepo(config.gtx.updateRepo)) {
    errors.push('The update repository must look like owner/repo.')
  }
  const runtimeDir = config.gtx.runtimeDir ?? ''
  if (runtimeDir && !/^(?:[A-Za-z]:[\\/]|\/|\\\\)/.test(runtimeDir)) {
    errors.push('Choose an absolute runtime folder.')
  }
  const runtimesDir = config.gtx.runtimesDir ?? ''
  if (runtimesDir && !/^(?:[A-Za-z]:[\\/]|\/|\\\\)/.test(runtimesDir)) {
    errors.push('Choose an absolute runtimes folder.')
  }
  errors.push(...validateGtxEnv(config.gtx.env))
  return errors
}

export function parseVersion(raw: string): [number, number, number] | null {
  let text = raw.trim()
  if (text.startsWith('v') || text.startsWith('V')) text = text.slice(1)
  text = text.split('+')[0].split('-')[0]
  const parts = text.split('.')
  if (parts.length < 1 || parts.length > 3) return null
  const numbers: number[] = []
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null
    numbers.push(Number(part))
  }
  while (numbers.length < 3) numbers.push(0)
  return [numbers[0], numbers[1], numbers[2]]
}

export function isNewerVersion(current: string, latest: string): boolean {
  const a = parseVersion(current)
  const b = parseVersion(latest)
  if (!a || !b) return false
  for (let i = 0; i < 3; i++) {
    if (b[i] !== a[i]) return b[i] > a[i]
  }
  return false
}

export function releaseSummary(notes: string, fallback: string): string {
  const lines = notes.split(/\r?\n/).map(line => line.trim())
  const first = lines.find(line => line && !line.startsWith('#') && !line.startsWith('<!--'))
  return (first ?? fallback).replace(/^[-*+]\s+/, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*`]/g, '')
}

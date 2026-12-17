import assert from 'node:assert/strict'
import test from 'node:test'
import {
  CREDITS,
  CURRENT_VERSION,
  DEFAULT_CORE_EXE,
  DEFAULT_UPDATE_REPO,
  FRAME_GENERATION_MODE,
  GTX_ENV_KEYS,
  GTX_ENV_TOGGLES,
  HIDDEN_GTX_FEATURES,
  UPSCALER_CHOICES,
  UPSCALER_MODE_CHOICES,
  defaultGtxSettings,
  emptyGtxEnv,
  gtxEnvEntries,
  isCoreFileName,
  isNewerVersion,
  isValidEnvValue,
  isValidUpdateRepo,
  parentFolder,
  parseLaunchOverrides,
  releaseSummary,
  runtimesReady,
  validateConfig,
  validateGtxEnv,
} from '../src/gtx.ts'

test('defaults target vodka.exe with FSR and frame generation off', () => {
  assert.equal(DEFAULT_CORE_EXE, 'vodka.exe')
  const gtx = defaultGtxSettings()
  assert.equal(gtx.explicitCore, false)
  assert.equal(gtx.runtimeDir, '')
  assert.equal(gtx.upscaler, 'fsr')
  assert.equal(gtx.upscalerMode, 'auto')
  assert.equal(gtx.runtimesDir, '')
  assert.equal(FRAME_GENERATION_MODE, 'off')
  assert.deepEqual(gtx.env, emptyGtxEnv())
  assert.equal(gtx.updateRepo, DEFAULT_UPDATE_REPO)
})

test('all eight LARP toggles are exposed with unique env names', () => {
  assert.deepEqual(GTX_ENV_KEYS, [
    'LARP_MESH_SCOPED_BARRIERS',
    'LARP_AMBIENT_PROBE_GRID',
    'LARP_AMBIENT_FAST_RESOLVE',
    'LARP_AMBIENT_AO_TAPS',
    'LARP_SKIP_SHADOW_MESH',
    'LARP_TOPOLOGY_QUADS',
    'LARP_ALIAS_SHARE',
    'LARP_ASYNC_COMPUTE',
  ])
  assert.equal(new Set(GTX_ENV_KEYS).size, 8)
  for (const toggle of GTX_ENV_TOGGLES) {
    assert.equal(toggle.options[0].value, '', 'first option is unset')
    assert.ok(toggle.options.some(option => option.value !== ''), toggle.env)
  }
})

test('env toggles reject bad values and only enabled ones are injected', () => {
  const env = emptyGtxEnv()
  for (const key of Object.keys(env)) assert.equal(isValidEnvValue(key, ''), true)
  assert.equal(isValidEnvValue('meshScopedBarriers', '1'), true)
  assert.equal(isValidEnvValue('meshScopedBarriers', 'yes'), false)
  assert.equal(isValidEnvValue('ambientProbeGrid', '48x27'), true)
  assert.equal(isValidEnvValue('ambientProbeGrid', '48*27'), false)
  assert.equal(isValidEnvValue('ambientAoTaps', '8'), true)
  assert.equal(isValidEnvValue('ambientAoTaps', '0'), false)
  assert.equal(isValidEnvValue('skipShadowMesh', 'far'), true)
  assert.equal(isValidEnvValue('skipShadowMesh', 'keep=2'), true)
  assert.equal(isValidEnvValue('skipShadowMesh', 'keep=x'), false)
  assert.equal(isValidEnvValue('aliasShare', '0'), true)
  assert.equal(isValidEnvValue('aliasShare', '2'), false)
  assert.deepEqual(gtxEnvEntries(env), [])

  env.meshScopedBarriers = '1'
  env.ambientProbeGrid = '48x27'
  env.ambientAoTaps = '8'
  env.skipShadowMesh = 'far'
  env.aliasShare = '1'
  assert.deepEqual(gtxEnvEntries(env), [
    ['LARP_MESH_SCOPED_BARRIERS', '1'],
    ['LARP_AMBIENT_PROBE_GRID', '48x27'],
    ['LARP_AMBIENT_AO_TAPS', '8'],
    ['LARP_SKIP_SHADOW_MESH', 'far'],
    ['LARP_ALIAS_SHARE', '1'],
  ])

  env.ambientProbeGrid = 'bad'
  assert.equal(validateGtxEnv(env).length, 1)
})

test('GTX feature policy hides DLSS, MVFG and Ultrawide but keeps FSR', () => {
  const hidden = HIDDEN_GTX_FEATURES.join(' ').toLowerCase()
  assert.ok(hidden.includes('dlss'))
  assert.ok(hidden.includes('multi-frame'))
  assert.ok(hidden.includes('ultrawide'))
  assert.deepEqual(UPSCALER_CHOICES.map(c => c.value), ['fsr', 'off'])
  assert.deepEqual(UPSCALER_MODE_CHOICES.map(c => c.value), ['auto', 'quality', 'balanced', 'performance', 'ultra performance'])
})

test('config validation accepts defaults and reports bad fields', () => {
  const valid = {
    paths: { gameDir: 'C:/Game', larpExe: 'C:/Vodka/vodka.exe.smooth2', dataDir: '', cacheDir: '', bindings: '', shaderReplace: '', modsDir: '' },
    launch: { console: 'series-s', skipIntro: true },
    gtx: defaultGtxSettings(),
  }
  assert.deepEqual(validateConfig(valid), [])
  assert.ok(validateConfig({ ...valid, launch: { ...valid.launch, console: 'series-x' } }).length === 0)
  assert.equal(validateConfig({ ...valid, gtx: { ...valid.gtx, upscaler: 'dlss' } }).length, 1)
  assert.equal(validateConfig({ ...valid, gtx: { ...valid.gtx, updateRepo: 'not a repo' } }).length, 1)
  assert.equal(validateConfig({ ...valid, gtx: { ...valid.gtx, runtimeDir: 'relative\\runtime' } }).length, 1)
  assert.equal(validateConfig({ ...valid, gtx: { ...valid.gtx, runtimeDir: 'D:\\Vodka\\runtime' } }).length, 0)
  assert.equal(validateConfig({ ...valid, gtx: { ...valid.gtx, runtimesDir: 'relative\\runtimes' } }).length, 1)
  assert.equal(validateConfig({ ...valid, gtx: { ...valid.gtx, runtimesDir: 'D:\\Vodka\\runtimes' } }).length, 0)
  assert.equal(isValidUpdateRepo('Cxncer/vodka-gtx'), true)
  assert.equal(isValidUpdateRepo('https://github.com/Cxncer/vodka-gtx'), false)
  assert.equal(isValidUpdateRepo('Cxncer/..'), false)
  assert.equal(isValidUpdateRepo('Cxncer/'), false)
})

test('parentFolder keeps the runtime folder from Windows and POSIX paths', () => {
  assert.equal(parentFolder('D:\\DAK EY RERNG NHOM\\vodka-nomesh-v0.8.5-win64\\vodka.exe.smooth2'), 'D:\\DAK EY RERNG NHOM\\vodka-nomesh-v0.8.5-win64')
  assert.equal(parentFolder('D:\\vodka.exe.smooth2'), 'D:\\')
  assert.equal(parentFolder('/opt/vodka/vodka.exe.smooth2'), '/opt/vodka')
  assert.equal(parentFolder('vodka.exe.smooth2'), '')
})

test('core executable names accept smooth and smooth2, and reject others', () => {
  assert.ok(isCoreFileName('vodka.exe.smooth2'))
  assert.ok(isCoreFileName('VODKA.EXE.SMOOTH'))
  assert.ok(isCoreFileName('vodka.exe'))
  assert.ok(!isCoreFileName('vodka.txt'))
  assert.ok(!isCoreFileName('config.json'))
})

test('update version comparison is numeric and ignores a v prefix', () => {
  assert.equal(isNewerVersion(CURRENT_VERSION, 'v0.2.0'), true)
  assert.equal(isNewerVersion('0.10.0', '0.9.0'), false)
  assert.equal(isNewerVersion('0.1.0', '0.1.0'), false)
  assert.equal(isNewerVersion('0.1.0', '1.0'), true)
  assert.equal(isNewerVersion('0.1.0', 'not-a-version'), false)
  assert.equal(releaseSummary('# Title\n\n- Adds GTX tuning', 'Fallback'), 'Adds GTX tuning')
  assert.equal(releaseSummary('', 'Fallback'), 'Fallback')
})

test('launch command parses KEY=VALUE overrides and reports malformed entries', () => {
  assert.deepEqual(parseLaunchOverrides(''), { entries: [], error: '' })
  assert.deepEqual(parseLaunchOverrides(' , , '), { entries: [], error: '' })
  assert.deepEqual(
    parseLaunchOverrides(' LARP_PROMOTE_BINDINGS=0 ,, LARP_ALIAS_SHARE=0 '),
    { entries: [['LARP_PROMOTE_BINDINGS', '0'], ['LARP_ALIAS_SHARE', '0']], error: '' },
  )
  assert.match(parseLaunchOverrides('LARP_OK=1, not a pair').error, /Malformed entry/)
  assert.match(parseLaunchOverrides('=1').error, /key must not be empty/)
  assert.match(parseLaunchOverrides('1BAD=1').error, /Malformed key/)
  assert.equal(parseLaunchOverrides('LARP_SPACED = yes ').entries[0][1], 'yes')
})

test('async compute toggle has unset, 1 and 0 choices', () => {
  const toggle = GTX_ENV_TOGGLES.find(t => t.env === 'LARP_ASYNC_COMPUTE')
  assert.ok(toggle)
  assert.deepEqual(toggle.options.map(option => option.value), ['', '1', '0'])
  assert.equal(isValidEnvValue(toggle.key, '1'), true)
  assert.equal(isValidEnvValue(toggle.key, '0'), true)
  assert.equal(isValidEnvValue(toggle.key, '2'), false)
})

test('runtimesReady requires all three runtimes to be verified', () => {
  assert.equal(runtimesReady(null), false)
  const make = (status) => ({
    root: 'C:/Vodka',
    runtimesDir: 'C:/Vodka/runtimes',
    verified: status === 'verified' ? 3 : 2,
    total: 3,
    runtimes: ['d3d12', 'sdl3', 'fsr'].map(id => ({
      id, name: id, version: '1', folder: id, path: '', status: id === 'fsr' ? status : 'verified', missing: [], mismatched: [],
    })),
  })
  assert.equal(runtimesReady(make('verified')), true)
  assert.equal(runtimesReady(make('missing')), false)
  assert.equal(runtimesReady(make('mismatch')), false)
  assert.equal(runtimesReady({ root: '', runtimesDir: '', verified: 0, total: 0, runtimes: [] }), false)
})

test('credits name SKUZA, cgz12345 and Cxncer with clear roles', () => {
  const names = CREDITS.map(c => c.name)
  assert.deepEqual(names, ['SKUZA', 'cgz12345', 'Cxncer'])
  assert.match(CREDITS[0].role, /Original VODKA creator/)
  assert.match(CREDITS[1].role, /NoMesh/)
  assert.match(CREDITS[2].role, /Vodka GTX/)
})

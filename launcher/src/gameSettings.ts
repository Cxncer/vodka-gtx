// Grouping and helpers for the settings.ini [picture] and [untested] options.
// Pure rules, no DOM or Tauri imports, so Node tests can run this file directly.

export {
  GAME_SETTINGS,
  GAME_SETTINGS_BY_KEY,
  type GameSettingChoice,
  type GameSettingDef,
} from './gameSettingsData.ts'

import { GAME_SETTINGS, type GameSettingDef } from './gameSettingsData.ts'

export interface GameSettingsSnapshot {
  path: string
  exists: boolean
  values: Record<string, string>
}

export interface GameSettingGroup {
  id: string
  title: string
  description: string
  keys: string[]
}

const GROUP_DEFS: { id: string; title: string; description: string; match: (key: string) => boolean }[] = [
  {
    id: 'output',
    title: 'Resolution & output',
    description: 'Output size, window mode, frame rate, HDR and gamma.',
    match: key => [
      'resolution', 'display_mode', 'hdr', 'hdr_peak_brightness', 'hdr_black_level',
      'hdr_brightness', 'hdr_paper_white', 'frame_rate', 'sync_interval', 'gamma',
      'scaling_mode', 'taa',
    ].includes(key),
  },
  {
    id: 'upscaling',
    title: 'Upscaling & frame generation',
    description: 'Upscaler, render scale, sharpening, latency and frame generation.',
    match: key => [
      'upscaler', 'upscaler_mode', 'upscaler_sharpening', 'upscaler_sharpener',
      'ray_reconstruction', 'neural_rendering', 'neural_rendering_scale',
      'frame_generation', 'frame_generator', 'reflex', 'frame_warp', 'frame_warp_reach',
    ].includes(key),
  },
  {
    id: 'textures',
    title: 'Textures & texture quality',
    description: 'Texture quality, streaming, texture detail and memory limits.',
    match: key => [
      'texture_detail', 'texture_quality', 'texture_streaming_quality', 'manual_mip_bias',
      'max_tex_upgrades_per_frame', 'decal_quality', 'decoration_resolution_shift',
      'ped_max_texture_quality', 'ped_prop_max_texture_quality', 'vehicle_max_texture_quality',
      'weapon_max_texture_quality', 'pom_quality', 'fur_display_quality',
      'hair_gpu_memory_budget', 'sharpen_intensity',
    ].includes(key),
  },
  {
    id: 'distance',
    title: 'Draw distance, LOD & density',
    description: 'Draw distance scales, view distance, grass, LOD and crowd density.',
    match: key => [
      'draw_scale', 'lod_scale', 'grass_lod', 'small_cull_threshold', 'vehicle_lod_bias',
      'vehicle_hd_count', 'crowd_density', 'traffic_density', 'desired_fps', 'imposter_quality',
    ].includes(key) || key.startsWith('tex_lod_scale_'),
  },
  {
    id: 'effects',
    title: 'Screen effects',
    description: 'Motion blur, depth of field, vignette, film grain style effects and heat haze.',
    match: key => [
      'motion_blur', 'motion_blur_limit', 'motion_blur_scale', 'depth_of_field',
      'vignette', 'aim_vignette', 'dark_edges', 'heat_haze',
      'lens_flares_screen_res_div_exponent',
    ].includes(key),
  },
  {
    id: 'overlay',
    title: 'First person & overlays',
    description: 'First-person view, overlay size, performance alerts and rain fix.',
    match: key => [
      'first_person', 'first_person_fov', 'panel_scale', 'perf_alerts', 'rain_fix',
    ].includes(key),
  },
  {
    id: 'world',
    title: 'World, lighting & shadows',
    description: 'Presets, lighting, shadows, reflections, water, foliage and other world quality.',
    match: () => true,
  },
]

const GROUP_BY_KEY = new Map<string, string>()
for (const setting of GAME_SETTINGS) {
  const group = GROUP_DEFS.find(candidate => candidate.match(setting.key))!
  GROUP_BY_KEY.set(setting.key, group.id)
}

export const GAME_SETTING_GROUPS: GameSettingGroup[] = GROUP_DEFS.map(group => ({
  id: group.id,
  title: group.title,
  description: group.description,
  keys: GAME_SETTINGS
    .filter(setting => GROUP_BY_KEY.get(setting.key) === group.id)
    .map(setting => setting.key),
}))

export function defaultLabelFor(setting: GameSettingDef): string {
  if (setting.key === 'hdr' || setting.key === 'frame_generation' || setting.key === 'depth_of_field') {
    return 'Game default (off)'
  }
  return 'Game default (default)'
}

/** Current value: a missing key means the game's own default. */
export function currentSettingValue(values: Record<string, string>, key: string): string {
  const value = values[key]
  return typeof value === 'string' && value.length > 0 ? value : 'default'
}

/** Select choices for one setting, adding a custom value from the file if needed. */
export function settingOptions(setting: GameSettingDef, current: string): { value: string; label: string }[] {
  const list = [
    { value: 'default', label: defaultLabelFor(setting) },
    ...setting.choices.map(choice => ({ value: choice.value, label: choice.label })),
  ]
  if (current !== 'default' && !list.some(option => option.value === current)) {
    list.push({ value: current, label: `${current} (from settings.ini)` })
  }
  return list
}

export function countRestartSettings(settings: GameSettingDef[]): number {
  return settings.filter(setting => setting.restart).length
}

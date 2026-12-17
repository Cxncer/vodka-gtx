// Generated from vodka-v0.7.6/crates/larp-game/src/settings.rs. Pure data, no DOM/Tauri imports.

export interface GameSettingChoice { value: string; label: string }

export interface GameSettingDef {
  key: string
  section: 'picture' | 'untested'
  label: string
  about: string
  choices: GameSettingChoice[]
  restart: boolean
  whenNote: string
  env: string
}

export const GAME_SETTINGS: GameSettingDef[] = [
  {
    "key": "resolution",
    "section": "picture",
    "label": "Resolution",
    "about": "Output size the title renders at: its window, its back buffers and the targets sized from the output (the render size is a part of it).",
    "choices": [
      {
        "value": "3840x2400",
        "label": "3840x2400"
      },
      {
        "value": "3840x2160",
        "label": "3840x2160"
      },
      {
        "value": "3440x1440",
        "label": "3440x1440"
      },
      {
        "value": "2560x1600",
        "label": "2560x1600"
      },
      {
        "value": "2560x1440",
        "label": "2560x1440"
      },
      {
        "value": "1920x1200",
        "label": "1920x1200"
      },
      {
        "value": "1920x1080",
        "label": "1920x1080"
      },
      {
        "value": "1680x1050",
        "label": "1680x1050"
      },
      {
        "value": "1664x936",
        "label": "1664x936"
      },
      {
        "value": "1280x800",
        "label": "1280x800"
      },
      {
        "value": "1280x720",
        "label": "1280x720"
      }
    ],
    "restart": true,
    "whenNote": "the title makes its window and back buffers at this size once, at start",
    "env": "LARP_RESOLUTION"
  },
  {
    "key": "display_mode",
    "section": "picture",
    "label": "Window mode",
    "about": "Borderless: fills the whole monitor with Direct Flip and instant Alt+Tab (default). Windowed: standard movable window with a frame. Alt+Enter toggles while playing.",
    "choices": [
      {
        "value": "borderless",
        "label": "borderless"
      },
      {
        "value": "windowed",
        "label": "windowed"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": "LARP_DISPLAY_MODE"
  },
  {
    "key": "hdr",
    "section": "picture",
    "label": "HDR10",
    "about": "HDR10 output (BT.2020 PQ). Requires Windows HDR turned on for your display; falls back cleanly to SDR otherwise.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "on",
        "label": "on"
      }
    ],
    "restart": true,
    "whenNote": "the title queries HDR capability once at startup",
    "env": "LARP_HDR"
  },
  {
    "key": "hdr_peak_brightness",
    "section": "picture",
    "label": "HDR peak brightness",
    "about": "Brightest highlights in HDR, in nits. Set it to your display's peak brightness. The game's default is 1000.",
    "choices": [
      {
        "value": "400",
        "label": "400"
      },
      {
        "value": "500",
        "label": "500"
      },
      {
        "value": "600",
        "label": "600"
      },
      {
        "value": "700",
        "label": "700"
      },
      {
        "value": "800",
        "label": "800"
      },
      {
        "value": "900",
        "label": "900"
      },
      {
        "value": "1000",
        "label": "1000"
      },
      {
        "value": "1100",
        "label": "1100"
      },
      {
        "value": "1200",
        "label": "1200"
      },
      {
        "value": "1300",
        "label": "1300"
      },
      {
        "value": "1400",
        "label": "1400"
      },
      {
        "value": "1500",
        "label": "1500"
      },
      {
        "value": "1600",
        "label": "1600"
      },
      {
        "value": "1700",
        "label": "1700"
      },
      {
        "value": "1800",
        "label": "1800"
      },
      {
        "value": "1900",
        "label": "1900"
      },
      {
        "value": "2000",
        "label": "2000"
      },
      {
        "value": "2500",
        "label": "2500"
      },
      {
        "value": "3000",
        "label": "3000"
      },
      {
        "value": "4000",
        "label": "4000"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "hdr_black_level",
    "section": "picture",
    "label": "HDR black level",
    "about": "How dark the shadows get in HDR. Lower gives deeper blacks. The game's default is 50.",
    "choices": [
      {
        "value": "0",
        "label": "0"
      },
      {
        "value": "5",
        "label": "5"
      },
      {
        "value": "10",
        "label": "10"
      },
      {
        "value": "15",
        "label": "15"
      },
      {
        "value": "20",
        "label": "20"
      },
      {
        "value": "25",
        "label": "25"
      },
      {
        "value": "30",
        "label": "30"
      },
      {
        "value": "35",
        "label": "35"
      },
      {
        "value": "40",
        "label": "40"
      },
      {
        "value": "45",
        "label": "45"
      },
      {
        "value": "50",
        "label": "50"
      },
      {
        "value": "55",
        "label": "55"
      },
      {
        "value": "60",
        "label": "60"
      },
      {
        "value": "65",
        "label": "65"
      },
      {
        "value": "70",
        "label": "70"
      },
      {
        "value": "75",
        "label": "75"
      },
      {
        "value": "80",
        "label": "80"
      },
      {
        "value": "85",
        "label": "85"
      },
      {
        "value": "90",
        "label": "90"
      },
      {
        "value": "95",
        "label": "95"
      },
      {
        "value": "100",
        "label": "100"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "hdr_brightness",
    "section": "picture",
    "label": "HDR brightness",
    "about": "Overall brightness of the picture in HDR. Highlights stay under the peak brightness. The game's default is 50.",
    "choices": [
      {
        "value": "0",
        "label": "0"
      },
      {
        "value": "5",
        "label": "5"
      },
      {
        "value": "10",
        "label": "10"
      },
      {
        "value": "15",
        "label": "15"
      },
      {
        "value": "20",
        "label": "20"
      },
      {
        "value": "25",
        "label": "25"
      },
      {
        "value": "30",
        "label": "30"
      },
      {
        "value": "35",
        "label": "35"
      },
      {
        "value": "40",
        "label": "40"
      },
      {
        "value": "45",
        "label": "45"
      },
      {
        "value": "50",
        "label": "50"
      },
      {
        "value": "55",
        "label": "55"
      },
      {
        "value": "60",
        "label": "60"
      },
      {
        "value": "65",
        "label": "65"
      },
      {
        "value": "70",
        "label": "70"
      },
      {
        "value": "75",
        "label": "75"
      },
      {
        "value": "80",
        "label": "80"
      },
      {
        "value": "85",
        "label": "85"
      },
      {
        "value": "90",
        "label": "90"
      },
      {
        "value": "95",
        "label": "95"
      },
      {
        "value": "100",
        "label": "100"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "hdr_paper_white",
    "section": "picture",
    "label": "HDR HUD brightness",
    "about": "Brightness of the HUD, the game's menus and the F9 and F10 overlays in HDR, in nits. The default is 150.",
    "choices": [
      {
        "value": "80",
        "label": "80"
      },
      {
        "value": "100",
        "label": "100"
      },
      {
        "value": "120",
        "label": "120"
      },
      {
        "value": "150",
        "label": "150"
      },
      {
        "value": "180",
        "label": "180"
      },
      {
        "value": "203",
        "label": "203"
      },
      {
        "value": "250",
        "label": "250"
      },
      {
        "value": "300",
        "label": "300"
      },
      {
        "value": "400",
        "label": "400"
      },
      {
        "value": "500",
        "label": "500"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": "LARP_HDR_PAPER_WHITE"
  },
  {
    "key": "frame_rate",
    "section": "picture",
    "label": "Frame-rate cap",
    "about": "Frames a second the title aims for: the frame interval it asks for and the least step of its game clock.",
    "choices": [
      {
        "value": "20",
        "label": "20"
      },
      {
        "value": "30",
        "label": "30"
      },
      {
        "value": "40",
        "label": "40"
      },
      {
        "value": "60",
        "label": "60"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": "LARP_FRAME_RATE"
  },
  {
    "key": "upscaler",
    "section": "picture",
    "label": "Upscaler",
    "about": "Game Default (TAAU) uses the game's upscaler. At 1920x1080 it renders at 1280x720. Select DLSS, FSR or XeSS to change the render scale.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "dlss",
        "label": "dlss"
      },
      {
        "value": "fsr",
        "label": "fsr"
      },
      {
        "value": "xess",
        "label": "xess"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": "LARP_UPSCALER"
  },
  {
    "key": "upscaler_mode",
    "section": "picture",
    "label": "Upscaler mode",
    "about": "Series S defaults to Quality (1280x720 at 1920x1080), Series X to Performance. Native DLAA on Series S is experimental up to 2560x1440.",
    "choices": [
      {
        "value": "native",
        "label": "native"
      },
      {
        "value": "ultra quality",
        "label": "ultra quality"
      },
      {
        "value": "quality",
        "label": "quality"
      },
      {
        "value": "balanced",
        "label": "balanced"
      },
      {
        "value": "performance",
        "label": "performance"
      },
      {
        "value": "ultra performance",
        "label": "ultra performance"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": "LARP_UPSCALER_SCALE"
  },
  {
    "key": "upscaler_sharpening",
    "section": "picture",
    "label": "Upscaler sharpening",
    "about": "Sharpening strength for the upscaled picture (off to 1.0): runs AMD RCAS or CAS under DLSS, FSR's own RCAS under FSR, none with the title's own upscaler.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "0.1",
        "label": "0.1"
      },
      {
        "value": "0.2",
        "label": "0.2"
      },
      {
        "value": "0.3",
        "label": "0.3"
      },
      {
        "value": "0.4",
        "label": "0.4"
      },
      {
        "value": "0.5",
        "label": "0.5"
      },
      {
        "value": "0.6",
        "label": "0.6"
      },
      {
        "value": "0.7",
        "label": "0.7"
      },
      {
        "value": "0.8",
        "label": "0.8"
      },
      {
        "value": "0.9",
        "label": "0.9"
      },
      {
        "value": "1",
        "label": "1"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": "LARP_SHARPENING"
  },
  {
    "key": "upscaler_sharpener",
    "section": "picture",
    "label": "DLSS sharpener",
    "about": "Sharpening filter used with DLSS: AMD RCAS (anti-ringing + denoise, default) or AMD CAS (contrast-adaptive micro-contrast). Switches live.",
    "choices": [
      {
        "value": "rcas",
        "label": "rcas"
      },
      {
        "value": "cas",
        "label": "cas"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": "LARP_SHARPENER"
  },
  {
    "key": "ray_reconstruction",
    "section": "picture",
    "label": "Ray Reconstruction",
    "about": "Use DLSS to denoise ray-traced reflections and shadows. Requires nvngx_dlssd.dll. The title's spatial filters are configured at startup.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "on",
        "label": "on"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": "LARP_RR"
  },
  {
    "key": "neural_rendering",
    "section": "picture",
    "label": "Neural Rendering (DLSS 5)",
    "about": "Off by default. Native Windows + upscaler. Get Runtimes in System. RTX 50 uses NVIDIA-signed NGX. RTX 20/30/40 uses hash-pinned openNR.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "on",
        "label": "on"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "neural_rendering_scale",
    "section": "picture",
    "label": "Neural Rendering resolution",
    "about": "Sets the model resolution. Lower settings reduce GPU work and fine detail. The display resolution stays the same.",
    "choices": [
      {
        "value": "100%",
        "label": "100%"
      },
      {
        "value": "75%",
        "label": "75%"
      },
      {
        "value": "50%",
        "label": "50%"
      },
      {
        "value": "25%",
        "label": "25%"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "frame_generation",
    "section": "picture",
    "label": "Frame generation",
    "about": "Pictures generated between the title's frames: one, two or three to each (2x to 4x; FSR is 2x; XeSS is 2x on NVIDIA/AMD and up to 4x on Intel Arc). Needs DLSS, FSR or XeSS upscaling.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "2x",
        "label": "2x"
      },
      {
        "value": "3x",
        "label": "3x"
      },
      {
        "value": "4x",
        "label": "4x"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": "LARP_FRAME_GENERATION"
  },
  {
    "key": "frame_generator",
    "section": "picture",
    "label": "Frame generator",
    "about": "What generates the pictures between the title's frames: NVIDIA DLSS frame generation (Streamline; RTX 40/50 or MFG-Unlocker), AMD FSR (2x on any card), or Intel XeSS (2x on NVIDIA/AMD, 2x-4x on Intel Arc; libxess_fg.dll + libxell.dll in xess\\\\ beside vodka.exe; takes effect on restart).",
    "choices": [
      {
        "value": "dlss",
        "label": "dlss"
      },
      {
        "value": "fsr",
        "label": "fsr"
      },
      {
        "value": "xess",
        "label": "xess"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": "LARP_FRAME_GENERATOR"
  },
  {
    "key": "reflex",
    "section": "picture",
    "label": "NVIDIA Reflex",
    "about": "The driver starts each frame's game tick as late as the card can take the frame, so what the pad does shows sooner. Boost also holds the card at its highest clock. NVIDIA cards.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "on",
        "label": "on"
      },
      {
        "value": "boost",
        "label": "boost"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": "LARP_REFLEX"
  },
  {
    "key": "frame_warp",
    "section": "picture",
    "label": "Reflex 2 Frame Warp",
    "about": "Experimental. Warps the 3D view to your aim. RTX, nvngx_latewarp.dll and an upscaler. Alone or with DLSS FG, not FSR/XeSS FG. Off by default.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "on",
        "label": "on"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "frame_warp_reach",
    "section": "picture",
    "label": "Frame Warp reach",
    "about": "Degrees Frame Warp may turn a frame (less in 3rd person, vehicles, low FPS). Above 1.9 leaves NGX's cleanest kernel: more edge smear.",
    "choices": [
      {
        "value": "1.0",
        "label": "1.0"
      },
      {
        "value": "1.5",
        "label": "1.5"
      },
      {
        "value": "1.9",
        "label": "1.9"
      },
      {
        "value": "2.5",
        "label": "2.5"
      },
      {
        "value": "3.0",
        "label": "3.0"
      },
      {
        "value": "4.0",
        "label": "4.0"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": "LARP_FRAME_WARP_MAX_DEG"
  },
  {
    "key": "texture_detail",
    "section": "picture",
    "label": "Texture detail",
    "about": "Streamed textures one or two levels coarser than the title asks for, at every distance: each level down takes about three quarters off the nearest textures' memory on the card. For a card whose memory fills (the VRAM row of the panel, F9).",
    "choices": [
      {
        "value": "full",
        "label": "full"
      },
      {
        "value": "1 level down",
        "label": "1 level down"
      },
      {
        "value": "2 levels down",
        "label": "2 levels down"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": "LARP_TEXTURE_DETAIL"
  },
  {
    "key": "depth_of_field",
    "section": "picture",
    "label": "Depth of field",
    "about": "Experimental. Off: no depth-of-field blur, everything stays in focus.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "on",
        "label": "on"
      }
    ],
    "restart": true,
    "whenNote": "the title's shaders are translated with it once, at start",
    "env": "LARP_DEPTH_OF_FIELD"
  },
  {
    "key": "first_person",
    "section": "picture",
    "label": "First-person view",
    "about": "Switches to the character's view on foot and while driving. F7 also toggles it. Game build 1.0.2.1 only.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "on",
        "label": "on"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": "LARP_FIRST_PERSON"
  },
  {
    "key": "first_person_fov",
    "section": "picture",
    "label": "First-person FOV",
    "about": "Base horizontal field of view at 16:9. Zoom still works.",
    "choices": [
      {
        "value": "70",
        "label": "70"
      },
      {
        "value": "71",
        "label": "71"
      },
      {
        "value": "72",
        "label": "72"
      },
      {
        "value": "73",
        "label": "73"
      },
      {
        "value": "74",
        "label": "74"
      },
      {
        "value": "75",
        "label": "75"
      },
      {
        "value": "76",
        "label": "76"
      },
      {
        "value": "77",
        "label": "77"
      },
      {
        "value": "78",
        "label": "78"
      },
      {
        "value": "79",
        "label": "79"
      },
      {
        "value": "80",
        "label": "80"
      },
      {
        "value": "81",
        "label": "81"
      },
      {
        "value": "82",
        "label": "82"
      },
      {
        "value": "83",
        "label": "83"
      },
      {
        "value": "84",
        "label": "84"
      },
      {
        "value": "85",
        "label": "85"
      },
      {
        "value": "86",
        "label": "86"
      },
      {
        "value": "87",
        "label": "87"
      },
      {
        "value": "88",
        "label": "88"
      },
      {
        "value": "89",
        "label": "89"
      },
      {
        "value": "90",
        "label": "90"
      },
      {
        "value": "91",
        "label": "91"
      },
      {
        "value": "92",
        "label": "92"
      },
      {
        "value": "93",
        "label": "93"
      },
      {
        "value": "94",
        "label": "94"
      },
      {
        "value": "95",
        "label": "95"
      },
      {
        "value": "96",
        "label": "96"
      },
      {
        "value": "97",
        "label": "97"
      },
      {
        "value": "98",
        "label": "98"
      },
      {
        "value": "99",
        "label": "99"
      },
      {
        "value": "100",
        "label": "100"
      },
      {
        "value": "101",
        "label": "101"
      },
      {
        "value": "102",
        "label": "102"
      },
      {
        "value": "103",
        "label": "103"
      },
      {
        "value": "104",
        "label": "104"
      },
      {
        "value": "105",
        "label": "105"
      },
      {
        "value": "106",
        "label": "106"
      },
      {
        "value": "107",
        "label": "107"
      },
      {
        "value": "108",
        "label": "108"
      },
      {
        "value": "109",
        "label": "109"
      },
      {
        "value": "110",
        "label": "110"
      },
      {
        "value": "111",
        "label": "111"
      },
      {
        "value": "112",
        "label": "112"
      },
      {
        "value": "113",
        "label": "113"
      },
      {
        "value": "114",
        "label": "114"
      },
      {
        "value": "115",
        "label": "115"
      },
      {
        "value": "116",
        "label": "116"
      },
      {
        "value": "117",
        "label": "117"
      },
      {
        "value": "118",
        "label": "118"
      },
      {
        "value": "119",
        "label": "119"
      },
      {
        "value": "120",
        "label": "120"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "vignette",
    "section": "picture",
    "label": "Vignette",
    "about": "Experimental. Off: the corners of the picture are not darkened (the final pass runs a little slower).",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "on",
        "label": "on"
      }
    ],
    "restart": true,
    "whenNote": "the title's shaders are translated with it once, at start",
    "env": "LARP_VIGNETTE"
  },
  {
    "key": "aim_vignette",
    "section": "picture",
    "label": "Aim and speed vignette",
    "about": "Experimental, game build 1.0.2.1 only. Off: no dark vignette when aiming or moving fast; the exposure then stays as it is too.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "on",
        "label": "on"
      }
    ],
    "restart": true,
    "whenNote": "the title's code is patched for it once, before it runs",
    "env": "LARP_AIM_VIGNETTE"
  },
  {
    "key": "dark_edges",
    "section": "picture",
    "label": "Dark screen edges",
    "about": "Experimental, partial: if square blocks show, turn it back on. Off: the top, bottom and sides are not darkened.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "on",
        "label": "on"
      }
    ],
    "restart": true,
    "whenNote": "the title's shaders are translated with it once, at start",
    "env": "LARP_DARK_EDGES"
  },
  {
    "key": "heat_haze",
    "section": "picture",
    "label": "Heat haze",
    "about": "Experimental. Off: skips heat shimmer distortion while keeping sky and atmosphere intact.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "on",
        "label": "on"
      }
    ],
    "restart": true,
    "whenNote": "the title's shaders are translated with it once, at start",
    "env": "LARP_HEAT_HAZE"
  },
  {
    "key": "draw_scale",
    "section": "picture",
    "label": "Draw distance scale",
    "about": "Scales object and grass detail distances and raises small-object culling below 100% to cut CPU draw calls live.",
    "choices": [
      {
        "value": "20%",
        "label": "20%"
      },
      {
        "value": "30%",
        "label": "30%"
      },
      {
        "value": "40%",
        "label": "40%"
      },
      {
        "value": "50%",
        "label": "50%"
      },
      {
        "value": "60%",
        "label": "60%"
      },
      {
        "value": "70%",
        "label": "70%"
      },
      {
        "value": "80%",
        "label": "80%"
      },
      {
        "value": "90%",
        "label": "90%"
      },
      {
        "value": "100%",
        "label": "100%"
      },
      {
        "value": "125%",
        "label": "125%"
      },
      {
        "value": "150%",
        "label": "150%"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": "LARP_DRAW_SCALE"
  },
  {
    "key": "crowd_density",
    "section": "picture",
    "label": "Crowd density",
    "about": "Scales ambient pedestrian and scenario spawn density live (0% to 150%) to cut CPU AI and draw load (1.0.2.1).",
    "choices": [
      {
        "value": "0%",
        "label": "0%"
      },
      {
        "value": "10%",
        "label": "10%"
      },
      {
        "value": "25%",
        "label": "25%"
      },
      {
        "value": "40%",
        "label": "40%"
      },
      {
        "value": "50%",
        "label": "50%"
      },
      {
        "value": "65%",
        "label": "65%"
      },
      {
        "value": "75%",
        "label": "75%"
      },
      {
        "value": "85%",
        "label": "85%"
      },
      {
        "value": "100%",
        "label": "100%"
      },
      {
        "value": "125%",
        "label": "125%"
      },
      {
        "value": "150%",
        "label": "150%"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": "LARP_CROWD_DENSITY"
  },
  {
    "key": "traffic_density",
    "section": "picture",
    "label": "Traffic density",
    "about": "Scales road and parked vehicle spawn density live (0% to 150%) to cut CPU simulation and draw load (1.0.2.1).",
    "choices": [
      {
        "value": "0%",
        "label": "0%"
      },
      {
        "value": "10%",
        "label": "10%"
      },
      {
        "value": "25%",
        "label": "25%"
      },
      {
        "value": "40%",
        "label": "40%"
      },
      {
        "value": "50%",
        "label": "50%"
      },
      {
        "value": "65%",
        "label": "65%"
      },
      {
        "value": "75%",
        "label": "75%"
      },
      {
        "value": "85%",
        "label": "85%"
      },
      {
        "value": "100%",
        "label": "100%"
      },
      {
        "value": "125%",
        "label": "125%"
      },
      {
        "value": "150%",
        "label": "150%"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": "LARP_TRAFFIC_DENSITY"
  },
  {
    "key": "scaling_mode",
    "section": "picture",
    "label": "Render scale (title's)",
    "about": "The title's own render size as a part of the output size; while DLSS or FSR upscales its size is used instead.",
    "choices": [
      {
        "value": "1/1",
        "label": "1/1"
      },
      {
        "value": "1/2",
        "label": "1/2"
      },
      {
        "value": "2/3",
        "label": "2/3"
      },
      {
        "value": "3/4",
        "label": "3/4"
      },
      {
        "value": "4/5",
        "label": "4/5"
      },
      {
        "value": "5/6",
        "label": "5/6"
      },
      {
        "value": "7/8",
        "label": "7/8"
      },
      {
        "value": "9/10",
        "label": "9/10"
      },
      {
        "value": "11/12",
        "label": "11/12"
      },
      {
        "value": "14/15",
        "label": "14/15"
      },
      {
        "value": "29/30",
        "label": "29/30"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "taa",
    "section": "picture",
    "label": "Temporal anti-aliasing",
    "about": "The title's temporal anti-aliasing: 0 turns it off, above 0 on (1 is the title's default).",
    "choices": [
      {
        "value": "0",
        "label": "0"
      },
      {
        "value": "1",
        "label": "1"
      },
      {
        "value": "2",
        "label": "2"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "motion_blur",
    "section": "picture",
    "label": "Motion blur",
    "about": "The title's motion blur.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "on",
        "label": "on"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "motion_blur_limit",
    "section": "picture",
    "label": "Motion blur limit",
    "about": "Longest blur, the limit of the motion blur's length (the title's default is 16).",
    "choices": [
      {
        "value": "4",
        "label": "4"
      },
      {
        "value": "8",
        "label": "8"
      },
      {
        "value": "12",
        "label": "12"
      },
      {
        "value": "16",
        "label": "16"
      },
      {
        "value": "24",
        "label": "24"
      },
      {
        "value": "32",
        "label": "32"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "motion_blur_scale",
    "section": "picture",
    "label": "Motion blur scale",
    "about": "Strength of the motion blur, a factor on its length (the title's default is 1).",
    "choices": [
      {
        "value": "0.25",
        "label": "0.25"
      },
      {
        "value": "0.5",
        "label": "0.5"
      },
      {
        "value": "0.75",
        "label": "0.75"
      },
      {
        "value": "1",
        "label": "1"
      },
      {
        "value": "1.5",
        "label": "1.5"
      },
      {
        "value": "2",
        "label": "2"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "gamma",
    "section": "picture",
    "label": "Gamma",
    "about": "The picture's gamma, 2.4 at the title's default of 15 (gamma x 0.0533 + 1.6).",
    "choices": [
      {
        "value": "0",
        "label": "0"
      },
      {
        "value": "1",
        "label": "1"
      },
      {
        "value": "2",
        "label": "2"
      },
      {
        "value": "3",
        "label": "3"
      },
      {
        "value": "4",
        "label": "4"
      },
      {
        "value": "5",
        "label": "5"
      },
      {
        "value": "6",
        "label": "6"
      },
      {
        "value": "7",
        "label": "7"
      },
      {
        "value": "8",
        "label": "8"
      },
      {
        "value": "9",
        "label": "9"
      },
      {
        "value": "10",
        "label": "10"
      },
      {
        "value": "11",
        "label": "11"
      },
      {
        "value": "12",
        "label": "12"
      },
      {
        "value": "13",
        "label": "13"
      },
      {
        "value": "14",
        "label": "14"
      },
      {
        "value": "15",
        "label": "15"
      },
      {
        "value": "16",
        "label": "16"
      },
      {
        "value": "17",
        "label": "17"
      },
      {
        "value": "18",
        "label": "18"
      },
      {
        "value": "19",
        "label": "19"
      },
      {
        "value": "20",
        "label": "20"
      },
      {
        "value": "21",
        "label": "21"
      },
      {
        "value": "22",
        "label": "22"
      },
      {
        "value": "23",
        "label": "23"
      },
      {
        "value": "24",
        "label": "24"
      },
      {
        "value": "25",
        "label": "25"
      },
      {
        "value": "26",
        "label": "26"
      },
      {
        "value": "27",
        "label": "27"
      },
      {
        "value": "28",
        "label": "28"
      },
      {
        "value": "29",
        "label": "29"
      },
      {
        "value": "30",
        "label": "30"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "sync_interval",
    "section": "picture",
    "label": "Sync interval",
    "about": "Display refreshes a frame; it sets the frame rate only while the frame-rate cap is 0.",
    "choices": [
      {
        "value": "1",
        "label": "1"
      },
      {
        "value": "2",
        "label": "2"
      },
      {
        "value": "3",
        "label": "3"
      },
      {
        "value": "4",
        "label": "4"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "rain_fix",
    "section": "picture",
    "label": "Rain Fix override (F10)",
    "about": "Default follows the launcher. On or Off overrides it immediately. Missions and cutscenes keep their own rain.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "on",
        "label": "on"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "panel_scale",
    "section": "picture",
    "label": "Performance overlay size",
    "about": "Resize the F9 performance overlay and its text. Large sizes shrink to fit the screen.",
    "choices": [
      {
        "value": "75%",
        "label": "75%"
      },
      {
        "value": "100%",
        "label": "100%"
      },
      {
        "value": "125%",
        "label": "125%"
      },
      {
        "value": "150%",
        "label": "150%"
      },
      {
        "value": "200%",
        "label": "200%"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": "LARP_PANEL_SCALE"
  },
  {
    "key": "perf_alerts",
    "section": "picture",
    "label": "Perf Alerts",
    "about": "Auto warns only when VRAM, memory or shader compiling hurts FPS (F11 hides it). Always shows what limits FPS at the top. Off: none.",
    "choices": [
      {
        "value": "auto",
        "label": "auto"
      },
      {
        "value": "always",
        "label": "always"
      },
      {
        "value": "off",
        "label": "off"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "desired_fps",
    "section": "untested",
    "label": "Desired frame rate",
    "about": "A frame rate the title keeps beside the cap; no reader of it was found.",
    "choices": [
      {
        "value": "30",
        "label": "30"
      },
      {
        "value": "40",
        "label": "40"
      },
      {
        "value": "60",
        "label": "60"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "directional_shadow_quality",
    "section": "untested",
    "label": "Sun shadow quality",
    "about": "Quality of the sun's shadows.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "global_illumination_quality",
    "section": "untested",
    "label": "Global illumination quality",
    "about": "Quality of the global illumination.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "graphics_quality_preset",
    "section": "untested",
    "label": "Graphics quality preset",
    "about": "The title's graphics preset number; no reader of it was found.",
    "choices": [
      {
        "value": "0",
        "label": "0"
      },
      {
        "value": "1",
        "label": "1"
      },
      {
        "value": "2",
        "label": "2"
      },
      {
        "value": "3",
        "label": "3"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "lighting_quality",
    "section": "untested",
    "label": "Lighting quality",
    "about": "Quality of the lighting.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "local_shadow_quality",
    "section": "untested",
    "label": "Local shadow quality",
    "about": "Quality of the shadows of local lights.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "mirror_quality",
    "section": "untested",
    "label": "Mirror quality",
    "about": "Quality of mirror reflections.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "particle_quality",
    "section": "untested",
    "label": "Particle quality",
    "about": "Quality of particles.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "reflection_quality",
    "section": "untested",
    "label": "Reflection quality",
    "about": "Quality of reflections.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": true,
    "whenNote": "a crash was reported after changing reflections during play",
    "env": ""
  },
  {
    "key": "subsurface_scatter_quality",
    "section": "untested",
    "label": "Subsurface scattering",
    "about": "Quality of subsurface scattering (skin and the like).",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "tessellation",
    "section": "untested",
    "label": "Tessellation",
    "about": "Tessellation level.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "texture_quality",
    "section": "untested",
    "label": "Texture quality",
    "about": "Texture quality; no reader of it was found.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "volumetrics_quality",
    "section": "untested",
    "label": "Volumetrics quality",
    "about": "Quality of volumetric effects (fog, light shafts).",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "water_quality",
    "section": "untested",
    "label": "Water quality",
    "about": "Quality of water.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "async_compute_enabled",
    "section": "untested",
    "label": "Asynchronous compute",
    "about": "Lets the title run work on its asynchronous compute queue.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "on",
        "label": "on"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "alpha_transmission",
    "section": "untested",
    "label": "Light through thin surfaces",
    "about": "Quality of light through thin surfaces (leaves, cloth).",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "bvh_quality",
    "section": "untested",
    "label": "Ray-tracing structure quality",
    "about": "Quality of the ray-tracing structures.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "damage_models_enabled",
    "section": "untested",
    "label": "Damage models",
    "about": "Damage models of vehicles and objects.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "on",
        "label": "on"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "decal_quality",
    "section": "untested",
    "label": "Decal quality",
    "about": "Quality of decals.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "decoration_resolution_shift",
    "section": "untested",
    "label": "Decoration texture shift",
    "about": "Resolution of decoration textures, as a power-of-two shift down.",
    "choices": [
      {
        "value": "0",
        "label": "0"
      },
      {
        "value": "1",
        "label": "1"
      },
      {
        "value": "2",
        "label": "2"
      },
      {
        "value": "3",
        "label": "3"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "deepsurface_quality",
    "section": "untested",
    "label": "Deep surface quality",
    "about": "Quality of deep surfaces (snow, mud, sand that deforms).",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "directional_screen_space_shadow_quality",
    "section": "untested",
    "label": "Sun screen-space shadows",
    "about": "Quality of the sun's screen-space shadows.",
    "choices": [
      {
        "value": "0",
        "label": "0"
      },
      {
        "value": "1",
        "label": "1"
      },
      {
        "value": "2",
        "label": "2"
      },
      {
        "value": "3",
        "label": "3"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "fur_display_quality",
    "section": "untested",
    "label": "Fur display quality",
    "about": "Quality of fur.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "grass_lod",
    "section": "untested",
    "label": "Grass detail distance",
    "about": "Distance scale of grass detail.",
    "choices": [
      {
        "value": "0.25",
        "label": "0.25"
      },
      {
        "value": "0.5",
        "label": "0.5"
      },
      {
        "value": "0.75",
        "label": "0.75"
      },
      {
        "value": "1",
        "label": "1"
      },
      {
        "value": "1.5",
        "label": "1.5"
      },
      {
        "value": "2",
        "label": "2"
      },
      {
        "value": "4",
        "label": "4"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "hair_gpu_memory_budget",
    "section": "untested",
    "label": "Hair memory budget",
    "about": "Memory budget of hair on the card.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "hair_simulation_quality",
    "section": "untested",
    "label": "Hair simulation quality",
    "about": "Quality of the hair simulation.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "lod_scale",
    "section": "untested",
    "label": "Object detail distance",
    "about": "Distance scale of object detail.",
    "choices": [
      {
        "value": "0.25",
        "label": "0.25"
      },
      {
        "value": "0.5",
        "label": "0.5"
      },
      {
        "value": "0.75",
        "label": "0.75"
      },
      {
        "value": "1",
        "label": "1"
      },
      {
        "value": "1.5",
        "label": "1.5"
      },
      {
        "value": "2",
        "label": "2"
      },
      {
        "value": "4",
        "label": "4"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "tex_lod_scale_global",
    "section": "untested",
    "label": "Texture distance, all",
    "about": "Texture detail distance scale, all textures.",
    "choices": [
      {
        "value": "0.25",
        "label": "0.25"
      },
      {
        "value": "0.5",
        "label": "0.5"
      },
      {
        "value": "0.75",
        "label": "0.75"
      },
      {
        "value": "1",
        "label": "1"
      },
      {
        "value": "1.5",
        "label": "1.5"
      },
      {
        "value": "2",
        "label": "2"
      },
      {
        "value": "4",
        "label": "4"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "tex_lod_scale_mat_high",
    "section": "untested",
    "label": "Texture distance, high mat.",
    "about": "Texture detail distance scale, high-detail materials.",
    "choices": [
      {
        "value": "0.0625",
        "label": "0.0625"
      },
      {
        "value": "0.125",
        "label": "0.125"
      },
      {
        "value": "0.1875",
        "label": "0.1875"
      },
      {
        "value": "0.25",
        "label": "0.25"
      },
      {
        "value": "0.375",
        "label": "0.375"
      },
      {
        "value": "0.5",
        "label": "0.5"
      },
      {
        "value": "1",
        "label": "1"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "tex_lod_scale_mat_med",
    "section": "untested",
    "label": "Texture distance, medium mat.",
    "about": "Texture detail distance scale, medium-detail materials.",
    "choices": [
      {
        "value": "0.125",
        "label": "0.125"
      },
      {
        "value": "0.25",
        "label": "0.25"
      },
      {
        "value": "0.375",
        "label": "0.375"
      },
      {
        "value": "0.5",
        "label": "0.5"
      },
      {
        "value": "0.75",
        "label": "0.75"
      },
      {
        "value": "1",
        "label": "1"
      },
      {
        "value": "2",
        "label": "2"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "tex_lod_scale_mat_low",
    "section": "untested",
    "label": "Texture distance, low mat.",
    "about": "Texture detail distance scale, low-detail materials.",
    "choices": [
      {
        "value": "0.25",
        "label": "0.25"
      },
      {
        "value": "0.5",
        "label": "0.5"
      },
      {
        "value": "0.75",
        "label": "0.75"
      },
      {
        "value": "1",
        "label": "1"
      },
      {
        "value": "1.5",
        "label": "1.5"
      },
      {
        "value": "2",
        "label": "2"
      },
      {
        "value": "4",
        "label": "4"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "tex_lod_scale_buildings",
    "section": "untested",
    "label": "Texture distance, buildings",
    "about": "Texture detail distance scale, buildings.",
    "choices": [
      {
        "value": "0.25",
        "label": "0.25"
      },
      {
        "value": "0.5",
        "label": "0.5"
      },
      {
        "value": "0.75",
        "label": "0.75"
      },
      {
        "value": "1",
        "label": "1"
      },
      {
        "value": "1.5",
        "label": "1.5"
      },
      {
        "value": "2",
        "label": "2"
      },
      {
        "value": "4",
        "label": "4"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "tex_lod_scale_objects",
    "section": "untested",
    "label": "Texture distance, objects",
    "about": "Texture detail distance scale, objects.",
    "choices": [
      {
        "value": "0.25",
        "label": "0.25"
      },
      {
        "value": "0.5",
        "label": "0.5"
      },
      {
        "value": "0.75",
        "label": "0.75"
      },
      {
        "value": "1",
        "label": "1"
      },
      {
        "value": "1.5",
        "label": "1.5"
      },
      {
        "value": "2",
        "label": "2"
      },
      {
        "value": "4",
        "label": "4"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "tex_lod_scale_hd",
    "section": "untested",
    "label": "Texture distance, HD models",
    "about": "Texture detail distance scale, high-detail models.",
    "choices": [
      {
        "value": "0.25",
        "label": "0.25"
      },
      {
        "value": "0.5",
        "label": "0.5"
      },
      {
        "value": "0.75",
        "label": "0.75"
      },
      {
        "value": "1",
        "label": "1"
      },
      {
        "value": "1.5",
        "label": "1.5"
      },
      {
        "value": "2",
        "label": "2"
      },
      {
        "value": "4",
        "label": "4"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "tex_lod_scale_orphan_hd",
    "section": "untested",
    "label": "Texture distance, lone HD",
    "about": "Texture detail distance scale, high-detail models without a parent.",
    "choices": [
      {
        "value": "0.25",
        "label": "0.25"
      },
      {
        "value": "0.5",
        "label": "0.5"
      },
      {
        "value": "0.75",
        "label": "0.75"
      },
      {
        "value": "1",
        "label": "1"
      },
      {
        "value": "1.5",
        "label": "1.5"
      },
      {
        "value": "2",
        "label": "2"
      },
      {
        "value": "4",
        "label": "4"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "tex_lod_scale_lod",
    "section": "untested",
    "label": "Texture distance, distant",
    "about": "Texture detail distance scale, distant models.",
    "choices": [
      {
        "value": "0.5",
        "label": "0.5"
      },
      {
        "value": "1",
        "label": "1"
      },
      {
        "value": "1.5",
        "label": "1.5"
      },
      {
        "value": "2",
        "label": "2"
      },
      {
        "value": "3",
        "label": "3"
      },
      {
        "value": "4",
        "label": "4"
      },
      {
        "value": "8",
        "label": "8"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "tex_lod_scale_slod1",
    "section": "untested",
    "label": "Texture distance, far 1",
    "about": "Texture detail distance scale, far models, level 1.",
    "choices": [
      {
        "value": "1",
        "label": "1"
      },
      {
        "value": "2",
        "label": "2"
      },
      {
        "value": "3",
        "label": "3"
      },
      {
        "value": "4",
        "label": "4"
      },
      {
        "value": "6",
        "label": "6"
      },
      {
        "value": "8",
        "label": "8"
      },
      {
        "value": "16",
        "label": "16"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "tex_lod_scale_slod2",
    "section": "untested",
    "label": "Texture distance, far 2",
    "about": "Texture detail distance scale, far models, level 2.",
    "choices": [
      {
        "value": "2",
        "label": "2"
      },
      {
        "value": "4",
        "label": "4"
      },
      {
        "value": "6",
        "label": "6"
      },
      {
        "value": "8",
        "label": "8"
      },
      {
        "value": "12",
        "label": "12"
      },
      {
        "value": "16",
        "label": "16"
      },
      {
        "value": "32",
        "label": "32"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "tex_lod_scale_slod3",
    "section": "untested",
    "label": "Texture distance, far 3",
    "about": "Texture detail distance scale, far models, level 3.",
    "choices": [
      {
        "value": "4",
        "label": "4"
      },
      {
        "value": "8",
        "label": "8"
      },
      {
        "value": "12",
        "label": "12"
      },
      {
        "value": "16",
        "label": "16"
      },
      {
        "value": "24",
        "label": "24"
      },
      {
        "value": "32",
        "label": "32"
      },
      {
        "value": "64",
        "label": "64"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "tex_lod_scale_slod4",
    "section": "untested",
    "label": "Texture distance, far 4",
    "about": "Texture detail distance scale, far models, level 4.",
    "choices": [
      {
        "value": "8",
        "label": "8"
      },
      {
        "value": "16",
        "label": "16"
      },
      {
        "value": "24",
        "label": "24"
      },
      {
        "value": "32",
        "label": "32"
      },
      {
        "value": "48",
        "label": "48"
      },
      {
        "value": "64",
        "label": "64"
      },
      {
        "value": "128",
        "label": "128"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "small_cull_threshold",
    "section": "untested",
    "label": "Small object cull size",
    "about": "Size under which small objects are not drawn.",
    "choices": [
      {
        "value": "0",
        "label": "0"
      },
      {
        "value": "0.5",
        "label": "0.5"
      },
      {
        "value": "1",
        "label": "1"
      },
      {
        "value": "2",
        "label": "2"
      },
      {
        "value": "4",
        "label": "4"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "max_tex_upgrades_per_frame",
    "section": "untested",
    "label": "Texture upgrades a frame",
    "about": "Texture detail upgrades the streamer makes a frame at most.",
    "choices": [
      {
        "value": "1",
        "label": "1"
      },
      {
        "value": "2",
        "label": "2"
      },
      {
        "value": "5",
        "label": "5"
      },
      {
        "value": "10",
        "label": "10"
      },
      {
        "value": "20",
        "label": "20"
      },
      {
        "value": "40",
        "label": "40"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "texture_streaming_quality",
    "section": "untested",
    "label": "Texture streaming quality",
    "about": "Quality of texture streaming.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "lens_flares_screen_res_div_exponent",
    "section": "untested",
    "label": "Lens flare resolution shift",
    "about": "Resolution of lens flares, as a power-of-two division of the screen.",
    "choices": [
      {
        "value": "0",
        "label": "0"
      },
      {
        "value": "1",
        "label": "1"
      },
      {
        "value": "2",
        "label": "2"
      },
      {
        "value": "3",
        "label": "3"
      },
      {
        "value": "4",
        "label": "4"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "ped_max_texture_quality",
    "section": "untested",
    "label": "People texture limit",
    "about": "Highest texture quality of people.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "ped_prop_max_texture_quality",
    "section": "untested",
    "label": "People props texture limit",
    "about": "Highest texture quality of people's props.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "pom_quality",
    "section": "untested",
    "label": "Parallax occlusion quality",
    "about": "Quality of parallax occlusion mapping.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "rt_directional_shadows",
    "section": "untested",
    "label": "Ray-traced sun shadows",
    "about": "Ray-traced shadows of the sun.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "rt_local_shadows",
    "section": "untested",
    "label": "Ray-traced local shadows",
    "about": "Ray-traced shadows of local lights.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "rt_lod_light_shadows",
    "section": "untested",
    "label": "Ray-traced distant lights",
    "about": "Ray-traced shadows of distant lights.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "on",
        "label": "on"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "rt_dynamic_shadows",
    "section": "untested",
    "label": "Ray-traced moving shadows",
    "about": "Ray-traced shadows of moving objects.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "on",
        "label": "on"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "shadow_alpha_shadow_quality",
    "section": "untested",
    "label": "See-through shadow quality",
    "about": "Quality of shadows of see-through surfaces.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "shadow_alpha_tinted_shadows",
    "section": "untested",
    "label": "Tinted see-through shadows",
    "about": "Tinted shadows of see-through surfaces.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "on",
        "label": "on"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "shadow_grass_shadows",
    "section": "untested",
    "label": "Grass shadows",
    "about": "Quality of grass shadows.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "shadow_long_shadows",
    "section": "untested",
    "label": "Long shadows",
    "about": "Long shadows.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "on",
        "label": "on"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "shadow_particle_shadows",
    "section": "untested",
    "label": "Particle shadows",
    "about": "Shadows of particles.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "on",
        "label": "on"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "shadow_soft_shadows",
    "section": "untested",
    "label": "Soft shadows",
    "about": "Soft shadows.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "sharpen_intensity",
    "section": "untested",
    "label": "Sharpening strength (adv.)",
    "about": "A second sharpening strength, of the advanced part; no reader of it was found.",
    "choices": [
      {
        "value": "0",
        "label": "0"
      },
      {
        "value": "0.25",
        "label": "0.25"
      },
      {
        "value": "0.5",
        "label": "0.5"
      },
      {
        "value": "0.75",
        "label": "0.75"
      },
      {
        "value": "1",
        "label": "1"
      },
      {
        "value": "1.25",
        "label": "1.25"
      },
      {
        "value": "1.5",
        "label": "1.5"
      },
      {
        "value": "2",
        "label": "2"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "ssro_sample_count",
    "section": "untested",
    "label": "Screen-space samples",
    "about": "Samples of the screen-space reflection and occlusion.",
    "choices": [
      {
        "value": "1",
        "label": "1"
      },
      {
        "value": "2",
        "label": "2"
      },
      {
        "value": "4",
        "label": "4"
      },
      {
        "value": "8",
        "label": "8"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "transfer_queues_enabled",
    "section": "untested",
    "label": "Transfer queues",
    "about": "Lets the title use its transfer queues.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "on",
        "label": "on"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "tree_quality",
    "section": "untested",
    "label": "Tree quality",
    "about": "Quality of trees.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "tree_tessellation_enabled",
    "section": "untested",
    "label": "Tree tessellation",
    "about": "Tessellation of trees.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "on",
        "label": "on"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "imposter_quality",
    "section": "untested",
    "label": "Imposter quality",
    "about": "Quality of imposters (flat stand-ins for distant objects).",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "vehicle_lod_bias",
    "section": "untested",
    "label": "Vehicle detail bias",
    "about": "Detail bias of vehicles.",
    "choices": [
      {
        "value": "-1",
        "label": "-1"
      },
      {
        "value": "-0.5",
        "label": "-0.5"
      },
      {
        "value": "0",
        "label": "0"
      },
      {
        "value": "0.5",
        "label": "0.5"
      },
      {
        "value": "1",
        "label": "1"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "vehicle_max_texture_quality",
    "section": "untested",
    "label": "Vehicle texture limit",
    "about": "Highest texture quality of vehicles.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "vehicle_hd_count",
    "section": "untested",
    "label": "High-detail vehicles",
    "about": "Vehicles in high detail at once.",
    "choices": [
      {
        "value": "0",
        "label": "0"
      },
      {
        "value": "1",
        "label": "1"
      },
      {
        "value": "2",
        "label": "2"
      },
      {
        "value": "3",
        "label": "3"
      },
      {
        "value": "4",
        "label": "4"
      },
      {
        "value": "6",
        "label": "6"
      },
      {
        "value": "8",
        "label": "8"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "volumetrics_lighting_quality",
    "section": "untested",
    "label": "Volumetric lighting quality",
    "about": "Quality of the lighting of volumetric effects.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "volumetrics_raymarch_resolution_unclamped",
    "section": "untested",
    "label": "Volumetric full resolution",
    "about": "Ray marching of volumetric effects at an unclamped resolution.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "on",
        "label": "on"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "water_lighting_quality",
    "section": "untested",
    "label": "Water lighting quality",
    "about": "Quality of the lighting of water.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "water_reflection_res_x",
    "section": "untested",
    "label": "Water reflection width",
    "about": "Width of the water reflection.",
    "choices": [
      {
        "value": "256",
        "label": "256"
      },
      {
        "value": "512",
        "label": "512"
      },
      {
        "value": "1024",
        "label": "1024"
      },
      {
        "value": "2048",
        "label": "2048"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "water_reflection_res_y",
    "section": "untested",
    "label": "Water reflection height",
    "about": "Height of the water reflection.",
    "choices": [
      {
        "value": "128",
        "label": "128"
      },
      {
        "value": "256",
        "label": "256"
      },
      {
        "value": "512",
        "label": "512"
      },
      {
        "value": "1024",
        "label": "1024"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "water_reflection_ssr",
    "section": "untested",
    "label": "Water screen-space reflection",
    "about": "Screen-space reflections on water.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "on",
        "label": "on"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "water_simulation_quality",
    "section": "untested",
    "label": "Water simulation quality",
    "about": "Quality of the water simulation.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "water_surface_wave_sim_quality",
    "section": "untested",
    "label": "Water wave simulation",
    "about": "Quality of the water surface wave simulation.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "water_tessellation_quality",
    "section": "untested",
    "label": "Water tessellation",
    "about": "Tessellation of water.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "weapon_max_texture_quality",
    "section": "untested",
    "label": "Weapon texture limit",
    "about": "Highest texture quality of weapons.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "world_height_shadow_quality",
    "section": "untested",
    "label": "Height-map shadow quality",
    "about": "Quality of the world height-map shadows.",
    "choices": [
      {
        "value": "0",
        "label": "0"
      },
      {
        "value": "1",
        "label": "1"
      },
      {
        "value": "2",
        "label": "2"
      },
      {
        "value": "3",
        "label": "3"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "map_msaa",
    "section": "untested",
    "label": "Map multisampling",
    "about": "Multisampling of the map.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "on",
        "label": "on"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "vrs_enabled",
    "section": "untested",
    "label": "Variable-rate shading",
    "about": "Variable-rate shading.",
    "choices": [
      {
        "value": "off",
        "label": "off"
      },
      {
        "value": "on",
        "label": "on"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "timecycle_quality",
    "section": "untested",
    "label": "Time-of-day quality",
    "about": "Quality of the time-of-day effects.",
    "choices": [
      {
        "value": "low",
        "label": "low"
      },
      {
        "value": "medium",
        "label": "medium"
      },
      {
        "value": "high",
        "label": "high"
      },
      {
        "value": "ultra",
        "label": "ultra"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  },
  {
    "key": "manual_mip_bias",
    "section": "untested",
    "label": "Texture level bias",
    "about": "Texture level bias added by hand (below 0 sharper, above 0 blurrier).",
    "choices": [
      {
        "value": "-2",
        "label": "-2"
      },
      {
        "value": "-1",
        "label": "-1"
      },
      {
        "value": "-0.5",
        "label": "-0.5"
      },
      {
        "value": "0",
        "label": "0"
      },
      {
        "value": "0.5",
        "label": "0.5"
      },
      {
        "value": "1",
        "label": "1"
      }
    ],
    "restart": false,
    "whenNote": "",
    "env": ""
  }
]

export const GAME_SETTINGS_BY_KEY: Record<string, GameSettingDef> = Object.fromEntries(GAME_SETTINGS.map(s => [s.key, s]))

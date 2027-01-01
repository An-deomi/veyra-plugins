<div align="center">

# Veyra Plugins

Official on-demand **Desktop & Lock Screen** widget plugins for [Veyra](https://github.com/An-deomi/veyra-dotfiles).

![Plugins 11](https://img.shields.io/badge/Plugins-11-58a6ff?style=flat-square&labelColor=181c28)
![Runtime Quickshell QML](https://img.shields.io/badge/Runtime-Quickshell%20QML-4ee2c0?style=flat-square&labelColor=181c28)
![Catalog On-Demand](https://img.shields.io/badge/Catalog-On--Demand-58a6ff?style=flat-square&labelColor=181c28)
[![License: MIT](https://img.shields.io/badge/License-MIT-4ee2c0?style=flat-square&labelColor=181c28)](LICENSE)

[Install](#install) · [Plugins](#available-plugins) · [Contributing](#contributing) · [Ecosystem](#veyra-ecosystem)

</div>

## Install

- **From Settings:** Open **Veyra Settings (`SUPER + Z`) → Desktop Widgets → Community Plugin Catalog** (strictly on-demand, zero background polling). Installed plugins can be placed on your desktop *or* directly onto your lock screen via **Settings → Lock Screen → Open Lock Screen Editor**.
- **Manual:** Copy any folder under `desktop/<id>/` into `~/.local/share/veyra/plugins/desktop/`.

## Available Plugins

| ID | Name | Version | Author | Description |
| :--- | :--- | :--- | :--- | :--- |
| `nordic-weather` | Nordic Pixel Weather | `1.0.0` | Ove Stokke (Veyra v2 QML port) | Norwegian pixel-art weather scenes (Fjord, Bryggene, Tjern) with static Rust engine and optional MET Norway forecasts. |
| `pixel-clock` | Pixel Flip-Clock | `1.0.0` | veyra | Retro Neo-Cartoon split-flap pixel desk clock with 12H/24H toggle, optional seconds, and Eco-aware timer scheduling. |
| `pixel-focus` | Pixel Focus | `1.0.1` | veyra | Procedural pixel-art desk lamp and Pomodoro focus timer with presets and completion chime. |
| `pixel-moon` | Pixel Moon | `1.0.0` | veyra | Procedural rooftop night-sky diorama with real astronomical moon phases, twinkling stars, shooting stars, Shiero & Kuro silhouettes, and 3 rooftops (City, Damascus, Cottage). |
| `pixel-ren` | Pixel Ren | `1.0.1` | veyra | Live zero-G pixel-art Antigravity companion synced to agent lifecycle hooks with orbiting subagent stars, coffee quirk, and puddle sleep. |
| `pixel-sysmon` | Pixel Cyber-Deck | `1.0.0` | veyra | Segmented pixel LED system monitor for CPU, RAM, temperature, battery, sparklines, and live network throughput. |
| `pixel-terrarium` | Pixel Terrarium | `1.0.0` | veyra | Miniature pixel-art biome terrarium (Moss Jar, Koi Tank, Desert Dome) with real time-of-day lighting, critters, and click-to-feed interaction. |
| `pixel-visualizer` | Pixel Visualizer | `1.0.1` | veyra | Segmented pixel LED audio visualizer with peak-hold caps, mirror/oscilloscope modes, and card/float frames. |
| `pixel-weather` | Pixel Weather | `1.5.1` | ravenZ3 (Veyra v2 QML port) | 7 procedural weather scenes (coast, castle, forest, Old Damascus, Damascene house, Kyoto & Observatory) with scene picker, auto city match, aurora, and wind micro-animations. |
| `quest-notes` | Quest Notes | `1.0.0` | veyra | Retro RPG Active Quests log synced live with Veyra `todo.json`, clickable pixel checkboxes, and XP bar. |
| `vinyl-player` | Vinyl Player | `1.0.1` | veyra | Neo-Cartoon pixel-art turntable synced to live MPRIS media playback. |

## Contributing

- **One plugin per PR** placed under `desktop/<id>/`.
- **Required files:** `manifest.json` (`id` matching `^[a-z0-9][a-z0-9_-]{0,80}$`, `name`, semver `version`, `author`, `description`, `icon`, `entryPoints.desktopWidget`, `defaultWidth`, `defaultHeight`, optional `defaultData`) and `DesktopWidget.qml`.
- **Update `registry.json`:** Add/update `plugins[]` with accurate `path`, sorted `files[]`, and optional `executables[]` (every executable must appear in `files[]`).
- **Safety & limits:** Max **64 files**, max **10 MiB/file**, **no symlinks**; executables, ELF binaries, and `#!` scripts install as `0o755`, all others as `0o644`.
- **Eco-friendly & screenshots:** Keep zero unnecessary idle polling, pause heavy timers when hidden, and attach **dark + light** PR screenshots.

## Veyra Ecosystem

| Repository | Description |
| :--- | :--- |
| [veyra-dotfiles](https://github.com/An-deomi/veyra-dotfiles) | Hyprland (Lua) + Quickshell desktop shell & live-themed dotfiles |
| **[veyra-plugins](https://github.com/An-deomi/veyra-plugins)** | **On-demand community desktop & lock-screen widget plugins (11 plugins)** |
| [veyra-templates](https://github.com/An-deomi/veyra-templates) | On-demand community app-theming templates (10 templates) |
| [veyra-pixel-steam](https://github.com/An-deomi/veyra-pixel-steam) | Standalone indie-pixel Steam theme for Millennium |
| [veyra-pixel-cursors](https://github.com/An-deomi/veyra-pixel-cursors) | Animated pixel-art Hyprcursor & XCursor theme (17 shapes, Light & Dark) |
| [rishot](https://github.com/An-deomi/rishot) | Veyra-themed screenshot annotation tool (`SHIFT + Print`) |

## License

MIT License — see [LICENSE](LICENSE).

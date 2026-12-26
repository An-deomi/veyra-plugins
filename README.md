# Veyra Plugins

Official desktop widget plugins for [Veyra v2](https://github.com/An-deomi/veyra-dotfiles).

Install directly from **Veyra Settings (`SUPER + Z`) → Desktop Widgets → Community Plugin Catalog** (strictly on-demand, zero background polling), or copy any folder under `desktop/` into `~/.local/share/veyra/plugins/desktop/`.

## Available Plugins

| ID | Name | Version | Author | Description |
| :--- | :--- | :--- | :--- | :--- |
| `nordic-weather` | Nordic Pixel Weather | `1.0.0` | Ove Stokke (Veyra v2 QML port) | Norwegian pixel-art weather scenes (Fjord, Bryggene, Tjern) with static Rust engine and optional MET Norway forecasts. |
| `pixel-clock` | Pixel Flip-Clock | `1.0.0` | veyra | Retro Neo-Cartoon split-flap pixel desk clock with 12H/24H toggle, optional seconds, and Eco-aware timer scheduling. |
| `pixel-focus` | Pixel Focus | `1.0.1` | veyra | Procedural pixel-art desk lamp and Pomodoro focus timer with presets and completion chime. |
| `pixel-ren` | Pixel Ren | `1.0.0` | veyra | Live zero-G pixel-art Antigravity companion synced to agent lifecycle hooks with orbiting subagent stars, coffee quirk, and puddle sleep. |
| `pixel-sysmon` | Pixel Cyber-Deck | `1.0.0` | veyra | Segmented pixel LED system monitor for CPU, RAM, temperature, battery, sparklines, and live network throughput. |
| `pixel-visualizer` | Pixel Visualizer | `1.0.0` | veyra | Segmented pixel LED audio visualizer with peak-hold caps, mirror/oscilloscope modes, and card/float frames. |
| `pixel-weather` | Pixel Weather | `1.1.0` | ravenZ3 (Veyra v2 QML port) | Procedural coast & castle pixel-art weather scenes synced to Open-Meteo hourly forecasts. |
| `quest-notes` | Quest Notes | `1.0.0` | veyra | Retro RPG Active Quests log synced live with Veyra `todo.json`, clickable pixel checkboxes, and XP bar. |
| `vinyl-player` | Vinyl Player | `1.0.0` | veyra | Neo-Cartoon pixel-art turntable synced to live MPRIS media playback. |

## Contributing

1. **One plugin per PR** under `desktop/<id>/`.
2. **Required files:**
   - `manifest.json` with `id` (matching the folder name, `^[a-z0-9][a-z0-9_-]{0,80}$`), `name`, `version` (semver), `author`, `description`, `icon`, `entryPoints.desktopWidget`, `defaultWidth`, `defaultHeight`, and optional `defaultData`.
   - `DesktopWidget.qml` (referenced by `entryPoints.desktopWidget`).
3. **Update `registry.json`:** Add/update your entry under `plugins[]` with accurate `path`, sorted `files[]`, and optional `executables[]` (every executable path must also be listed in `files[]`).
4. **Safety & performance rules:**
   - Max **64 files** per plugin, max **10 MiB per file**, and **no symlinks**.
   - Files listed in `executables[]` (plus ELF binaries and `#!` scripts) are installed with mode `0o755`; all other files are `0o644`.
   - Keep widgets Eco-friendly: zero unnecessary idle polling and pause heavy timers when hidden or covered.
5. **Screenshots:** Include both **dark** and **light** screenshots in your PR description.

## Veyra Ecosystem

| Repository | Purpose |
| :--- | :--- |
| [**veyra-dotfiles**](https://github.com/An-deomi/veyra-dotfiles) | Veyra v2 Hyprland + Quickshell shell & dotfiles |
| [**veyra-plugins**](https://github.com/An-deomi/veyra-plugins) | On-demand community desktop widget plugins |
| [**veyra-templates**](https://github.com/An-deomi/veyra-templates) | On-demand community app-theming templates |
| [**veyra-pixel-steam**](https://github.com/An-deomi/veyra-pixel-steam) | Standalone indie-pixel Steam theme for Millennium |
| [**veyra-pixel-cursors**](https://github.com/An-deomi/veyra-pixel-cursors) | Matching pixel-art Xcursor & Hyprcursor theme |
| [**rishot**](https://github.com/An-deomi/rishot) | Veyra-themed screenshot annotation tool (`SHIFT + Print`) |

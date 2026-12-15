# VIDAA Glass

A minimal, glassy home screen for rooted Hisense VIDAA TVs.

![Home](screenshots/home.jpg)

VIDAA Glass replaces the stock VIDAA launcher with a calm home: a frosted-glass dock of your favorite apps over a
rotating wallpaper gallery, one grid with every app and input, and a tvOS-style preferences screen. It runs inside the
TV's own launcher (native SDK, remote keys, app launching and input switching), so there is no extra device and no
browser page.

| All apps and inputs | Preferences |
|---|---|
| ![All](screenshots/todas.jpg) | ![Preferences](screenshots/prefs.jpg) |

![Wallpapers](screenshots/wallpapers.jpg)

## Features

- **Home**: a glass dock with up to 6 favorites, a clock card, and a wallpaper gallery that crossfades every 10 minutes
  and on every return home.
- **All**: favorites, then inputs, then the remaining apps, each section on its own rows. Uniform dark tiles
  with brand-colored logos.
- **Inputs**: named tiles for what is plugged in (e.g. "Switch 2", "PC"), a green dot when a device has signal, and
  **automatic input switching** when a console powers on while the home is showing (can be turned off).
- **Preferences**: hide apps and inputs, choose and reorder favorites, pick a wallpaper (or none), toggle automatic
  switching, choose the language, and see the installed version.
- **Settings**: opens the TV's settings over a blurred wallpaper instead of a black screen.
- **Consent screen**: if VIDAA re-opens its privacy screen only because the declined ACR consent ("enhanced viewing")
  is never stored, the home closes it without ticking anything. This is the same rule VIDAA applies itself in the USA.
  Any other consent change is left for you.

The UI comes in English, Spanish, Ukrainian, German, French, Portuguese, Simplified Chinese, Japanese, Hindi and Arabic
(Preferences > Language; English until you choose). Arabic text runs right to left, the layout itself is not mirrored.
The text of each language is in the `STRINGS` table in `src/home.js`; a new language is one more entry there and in
`LANGS`.

### Device extras (optional, in `device/`)

- `firewall.sh`: IPv6 firewall. VIDAA filters IPv4 only, so every listener (including root SSH) is reachable over
  IPv6; this mirrors the vendor's IPv4 allow-list and blocks the ACR/telemetry endpoints over IPv6 too.
- `re.installer.postinst`: alvidaa's boot re-arm, extended to run the firewall, start **Tailscale** (userspace mode,
  no TUN needed) and restrict root SSH (port 8008) to Tailscale plus an optional LAN address. It only closes the LAN
  once Tailscale is installed and logged in.
- `stremio-720p.user.js`: a userscript for the community Stremio port for VIDAA that makes it render full height on
  the TV's 1280×720 browser viewport (otherwise every page is cut at 65%).
- `switch-home.sh`: swaps the launcher bundle on the TV with one UI restart and an md5 check, with rollback.

## Requirements

- A Hisense VIDAA TV **already rooted with [alvidaa](https://github.com/carteakey/alvidaa)** (root SSH on port 8008).
- Built and tested on a **Hisense U7Q PRO, firmware V0000.09.60I.Q0804** (VIDAA 9). `scripts/build.cjs` pins the
  sha256 of that firmware's stock launcher; other builds need that hash and the SDK adapter checked first.
- Node.js (build), Python 3 with Pillow and cairosvg (asset scripts), SSH.

**Warning.** Rooting and replacing the launcher is at your own risk and may void your warranty. A factory reset
restores the stock system. Keep a way back: `switch-home.sh rollback` restores the stock launcher.

## Build and install

1. Copy the stock launcher bundle from your TV into `build/stock-app.js` (it is Hisense code and is never committed):
   ```sh
   ssh -p 8008 root@TV 'cat /APPS/pkgs/tv.vidaa.app.operationui/CHA/apps/launcher/js/app.js' > build/stock-app.js
   ```
   Do this before installing VIDAA Glass (afterwards that file is the patched one; `switch-home.sh` keeps the original).
2. Put your wallpapers in `wallpapers/` and list them in `GALLERY` at the top of `src/home.js` (see
   `wallpapers/README.md`). Generate the assets:
   ```sh
   python3 scripts/blur-wallpapers.py && python3 scripts/input-icons.py && python3 scripts/focus-shine.py
   python3 scripts/app-icons.py   # needs some icons copied from the TV, see the script header
   ```
3. Copy `device/switch-home.sh` to `/var/local/alvidaa/` on the TV, then:
   ```sh
   export TV_HOST=192.168.x.y TV_KEY=~/.ssh/tv_root_ed25519
   scripts/tv.sh assets
   scripts/tv.sh deploy
   ```
   `tv.sh` also takes screenshots (`tv.sh shot out.png`), taps remote keys (`tv.sh key up right:2 enter`) and backs
   up the device state (`tv.sh backup NAME`).

### Device extras

All optional; files go where the postinst looks for them:

- Firewall: `device/firewall.sh` → `/var/local/alvidaa/firewall.sh`.
- Stremio fix: `device/stremio-720p.user.js` → `/var/local/alvidaa/` (the postinst copies it into the browser's
  userjs folder at every boot).
- Tailscale: the static `linux-arm64` `tailscale` and `tailscaled` from https://pkgs.tailscale.com → `/APPS/tailscale/`
  (VIDAA only allows executables under `/APPS`). Start `tailscaled` with the command in the postinst's Tailscale step, then log in with the printed link:
  ```sh
  /APPS/tailscale/tailscale --socket=/var/local/tailscale/tailscaled.sock up --hostname=vidaa-tv --accept-dns=false
  ```
  Disable key expiry for the TV in the Tailscale admin console.
- Boot re-arm: set `ADMIN_LAN_IP` in `device/re.installer.postinst` if you want a LAN fallback, then copy it over
  `/APPS/pkgs/opkgmeta/info/re.installer.postinst` (back up the original first). Test SSH over Tailscale before you
  reboot.

## Customizing

Everything personal is a constant at the top of `src/home.js`:

- `GALLERY`: wallpapers (id, label, file).
- `INPUTS`, `INPUT_ORDER`: input names, tiles and order; `AUTO_INPUTS`: which inputs trigger automatic switching.
- `APP_ICONS`: app name → tile image; `INPUT_ROW_APPS`, `APP_ORDER`: placement in All.

## Credits

| What | Who | License |
|---|---|---|
| Root chain, SDK adapter (`vendor/native-platform-75u8qtuk.js`), native entry, boot postinst, `switch-home.sh` | [alvidaa](https://github.com/carteakey/alvidaa) by Kartikey Chauhan | MIT |
| The native home component `src/home.js` started from | Free My TV by [JacksonDCollins](https://github.com/JacksonDCollins) | MIT |
| 75U8QTUK port of Free My TV (the SDK adapter's model build) | [Kingpandacc](https://github.com/Kingpandacc) | MIT |
| App logos (SVG) | [Simple Icons](https://simpleicons.org) | CC0 1.0 (logos are trademarks of their owners) |
| PC input icon | [Lucide](https://lucide.dev) | ISC |
| Nuvio logo | [NuvioMedia/NuvioTVSmart](https://github.com/NuvioMedia/NuvioTVSmart) | GPL-3.0 (trademark of NuvioMedia) |
| Stremio port for VIDAA (the userscript targets it, not included) | [noobygains/stremio-vidaa-tv](https://github.com/noobygains/stremio-vidaa-tv) | see its repo |
| Remote access | [Tailscale](https://tailscale.com) (not included) | BSD-3-Clause |

The wallpapers in the screenshots are artworks by their respective artists and are **not** included in this repo.
Details in `vendor/README.md`.

Not affiliated with Hisense or VIDAA. All product names and logos belong to their owners.

## License

MIT, see [LICENSE](LICENSE). Vendored files keep their own licenses (`vendor/`).

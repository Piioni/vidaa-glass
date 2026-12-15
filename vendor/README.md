# Vendored third-party files

## native-platform-75u8qtuk.js, native-entry.js

Copied unmodified from alvidaa (github.com/carteakey/alvidaa) `tools/launcher-host/`
at commit `c091aca`, so the build does not depend on the local alvidaa checkout.

- `native-platform-75u8qtuk.js`: VIDAA SDK adapter (apps, inputs, launch, change source, settings).
- `native-entry.js`: swaps the stock `/Launcher` route component for `src/home.js`.

Licenses: `LICENSE.alvidaa` (MIT), `LICENSE.free-my-tv` (MIT, the scaffold `src/home.js` forks).
To update, copy the files again and record the new commit here.

## simple-icons/

`youtube.svg`, `netflix.svg`, `spotify.svg`, `appletv.svg`, `airplayvideo.svg`, `stremio.svg`, `twitch.svg`, `jellyfin.svg` from Simple Icons 16.39.0
(https://simpleicons.org, CC0 1.0 for the SVG data; the logos remain trademarks of their owners),
used by `scripts/app-icons.py` for the app tiles.

## lucide/

`monitor.svg` from lucide-static 0.460.0 (https://lucide.dev, ISC license), the PC input tile.

## nuvio/

`app_logo_wordmark.png` from NuvioTVSmart (https://github.com/NuvioMedia/NuvioTVSmart, `assets/brand/`, GPL-3.0);
`scripts/app-icons.py` keeps only the play glyph for the Nuvio tile. Nuvio and its logo belong to NuvioMedia.

#!/bin/bash
# VIDAA Glass helper for a rooted Hisense U7Q PRO (firmware Q0804), over root SSH on port 8008.
#   tv.sh deploy              build, upload the candidate, swap it in (one UI restart), verify md5, then `screens`
#   tv.sh screens             replace screenshots/ with a fresh home, all-apps and prefs set
#   tv.sh assets              upload wallpapers/, build/{blur,thumb,inputs,apps,shine.png} to the TV asset dir
#   tv.sh key K[:N] ...       tap keys in order, e.g. `key up right:2 enter` (up down left right enter back home);
#                             refuses unless a screenshot shows Minimal Glass first (--force: you checked it)
#   tv.sh shot OUT.png        HAL screenshot (PNG even if named .jpg), pulled to OUT.png
#   tv.sh backup NAME         device state to backup/tv-minimal-glass-NAME.tar.gz, verified
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
# TV_HOST: the TV's address (LAN or Tailscale). TV_KEY: the private key whose public half alvidaa installed.
: "${TV_HOST:?set TV_HOST to the TV address}"
KEY=${TV_KEY:-$HOME/.ssh/tv_root_ed25519}
CANDIDATE=$ROOT/build/minimal-glass.js
# file:///hisenseUI/var/local/artCache/minimal-glass/ in the home (Art-mode cache, owned by uid 311)
ASSETS=/APPS/hisenseUI_applications/UI/art/cache/minimal-glass
tv() { ssh -o ConnectTimeout=8 -p 8008 -i "$KEY" "root@$TV_HOST" "$@"; }

# The home reads /dev/input/event5 ("Hisense Keypad"); every tap needs EV_KEY + EV_SYN.
# Select is KEY_ENTER (28): KEY_OK (352) does nothing in this home.
key_cmd() {
  python3 - "$@" <<'PY'
import struct, sys
codes = {"up": 103, "down": 108, "left": 105, "right": 106, "enter": 28, "back": 158, "home": 102, "menu": 139}
def ev(t, c, v): return "".join("\\x%02x" % b for b in struct.pack("<LLHHi", 0, 0, t, c, v))
dev = "/dev/input/event5"
taps = []
for token in sys.argv[1:]:
    name, _, n = token.partition(":")
    if name not in codes: sys.exit("unknown key: " + name)
    # ≡ arrives on the remote's consumer device as MSC_SCAN 0xC0040 + KEY_MENU; replay it the same way
    d, scan = ("/dev/input/event4", ev(4, 4, 0xC0040)) if name == "menu" else (dev, "")
    taps += [("printf '%b' '" + scan + ev(1, codes[name], 1) + ev(0, 0, 0) + "' > " + d + " ; "
              "printf '%b' '" + scan + ev(1, codes[name], 0) + ev(0, 0, 0) + "' > " + d)] * int(n or 1)
print(" ; sleep 0.6 ; ".join(taps))
PY
}

shot() { tv 'rm -f /tmp/shot.jpg; /usr/local/bin/screenshot /tmp shot.jpg'; sleep 6; tv 'cat /tmp/shot.jpg' > "$1"; }

# Keys go to whatever is on screen: a vendor dialog (EULA, PIN) once got its consents ticked.
# Only press keys when the Minimal Glass nav capsule is visible: bright label text at all 4 tab centres,
# in any of the UI languages.
ensure_home() {
  local img; img=$(mktemp --suffix=.png); shot "$img"
  python3 - "$img" "$ROOT/src/home.js" <<'PY' || { echo "refusing keys: Minimal Glass is not on screen (see $img)"; exit 3; }
import re, sys
from PIL import Image
im = Image.open(sys.argv[1]).convert("L")
# the tab labels and tabWidth of every language in STRINGS (src/home.js)
src = open(sys.argv[2], encoding="utf-8").read()
TABS = [(re.findall(r'"([^"]*)"', labels), float(char))
        for char, labels in re.findall(r'tabWidth: ([0-9.]+),[^\n]*\n\s*tabs: \[([^\]]*)\]', src)]
def shown(labels, char):
    x = 86
    for label in labels:
        w = round(len(label) * char + 48)
        box = im.crop((x + w // 2 - 30, 92, x + w // 2 + 30, 116))
        if sum(box.histogram()[186:]) < 30: return False
        x += w
    return True
if not TABS or not any(shown(labels, char) for labels, char in TABS): sys.exit(1)
PY
  rm -f "$img"
}

case "$1" in
  deploy)
    node "$ROOT/scripts/build.cjs"
    sum=$(md5sum "$CANDIDATE" | cut -d' ' -f1)
    tv 'cat > /var/local/alvidaa/candidate-native-home.js' < "$CANDIDATE"
    echo "$sum" | tv 'cat > /var/local/alvidaa/candidate.md5'
    # Each UI restart can race VIDAA Plus' consent check, so swap candidate->candidate
    # in one restart; rollback + install is only the fallback when the stock app.js is installed.
    tv '/bin/sh /var/local/alvidaa/switch-home.sh update >/dev/null 2>&1' || true  # a FAIL is read from switch.done below
    done_msg=$(tv 'cat /var/local/alvidaa/switch.done')
    case "$done_msg" in
      OK*) ;;
      *"requires an installed candidate"*)
        tv '/bin/sh /var/local/alvidaa/switch-home.sh rollback >/dev/null 2>&1'; sleep 12
        tv '/bin/sh /var/local/alvidaa/switch-home.sh install >/dev/null 2>&1' ;;
      *) echo "update failed, not falling back to rollback: $done_msg"; exit 1 ;;
    esac
    sleep 22
    tv 'cat /var/local/alvidaa/switch.done'; echo
    installed=$(tv '/bin/md5sum /APPS/pkgs/tv.vidaa.app.operationui/CHA/apps/launcher/js/app.js' | cut -d' ' -f1)
    if [ "$installed" = "$sum" ]; then echo "installed $sum"; else echo "MISMATCH installed=$installed built=$sum"; exit 1; fi
    "$0" screens
    ;;
  screens)
    dir=$ROOT/screenshots
    mkdir -p "$dir"; rm -f "$dir"/*.png
    shot "$dir/home.png"
    "$0" key up right enter;   shot "$dir/todas.png"
    "$0" key up right:3 enter; shot "$dir/prefs.png"
    "$0" key back
    echo "screenshots: $(ls "$dir" | tr '\n' ' ')"
    ;;
  assets)
    tv "mkdir -p $ASSETS/blur $ASSETS/thumb $ASSETS/inputs $ASSETS/apps"
    for f in "$ROOT/wallpapers"/*.jpg; do tv "cat > $ASSETS/$(basename "$f")" < "$f"; done
    for dir in blur thumb inputs apps; do
      for f in "$ROOT/build/$dir"/[a-z]*; do tv "cat > $ASSETS/$dir/$(basename "$f")" < "$f"; done
    done
    tv "cat > $ASSETS/shine.png" < "$ROOT/build/shine.png"
    tv "chown -R 311:311 $ASSETS; chmod 755 $ASSETS $ASSETS/blur $ASSETS/thumb $ASSETS/inputs $ASSETS/apps; chmod 644 $ASSETS/*.jpg $ASSETS/*.png $ASSETS/blur/* $ASSETS/thumb/* $ASSETS/inputs/* $ASSETS/apps/*"
    echo "uploaded wallpapers, blur, thumb, inputs, apps and shine to $ASSETS"
    ;;
  key)
    shift
    # --force skips the screen check; only after reading a fresh screenshot yourself
    if [ "$1" = "--force" ]; then shift; cmd=$(key_cmd "$@"); else cmd=$(key_cmd "$@"); ensure_home; fi
    tv "$cmd"; sleep 0.8 ;;
  shot) shot "$2" ;;
  backup)
    [ -n "$2" ] || { echo "usage: tv.sh backup NAME"; exit 2; }
    out=$ROOT/backup/tv-minimal-glass-$2.tar.gz
    mkdir -p "$ROOT/backup"
    tv "tar czf - -C / APPS/alvidaa APPS/launcher APPS/pkgs/tv.vidaa.app.operationui ${ASSETS#/} var/local/alvidaa 2>/dev/null" > "$out"
    gzip -t "$out"
    app=APPS/pkgs/tv.vidaa.app.operationui/CHA/apps/launcher/js/app.js
    echo "$out: $(du -h "$out" | cut -f1), app.js md5 $(tar xzf "$out" -O $app | md5sum | cut -d' ' -f1)"
    ;;
  *) sed -n '2,9p' "$0"; exit 2 ;;
esac

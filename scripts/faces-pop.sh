#!/bin/bash
# Does a generated face pop?
#
# What a face looks like still is for /procedural/<system> on the dev server,
# and so is how it feels. This is for the one thing about motion that can be
# known without watching it: whether anything appears, vanishes or jumps.
#
# One face, alone on the page, is photographed at five moments 4 ms apart round
# a beat (10 s) and round a minute's turn (60 s), and the four steps between
# them are measured in pixels that changed:
#
#   readout 11:  beat: 0 13 | 11 13   turn: 2 387 | 6 27  POP-INTO
#                      before | after
#
# Something moving changes about as much in one step as in the step beside it.
# Something that pops changes a great deal in one and next to nothing in its
# neighbour, and that step is flagged: POP-INTO for the step that lands on the
# beat or the turn, POP-OUT-OF for the step that leaves it. A dead-beat second
# is flagged at every beat, and is meant to be.
#
#   npx astro dev                              # in another terminal
#   scripts/faces-pop.sh readout 11 23 like:tria
#   scripts/faces-pop.sh mechanism $(seq 1 48)
#
#   PORT=4321   the dev server's port
#   RUNG=4      the rung of the juice ladder to look at; 0 should jump, 1 and up should not
#
# Needs Google Chrome and ImageMagick. One face takes about twenty seconds. Run
# one at a time: several at once and now and then a picture is taken too soon,
# which reads as a pop.
set -uo pipefail

PORT="${PORT:-4321}"
RUNG="${RUNG:-4}"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"

if [ $# -lt 2 ]; then
  sed -n '2,31p' "$0" | sed 's/^# \{0,1\}//'
  exit 64
fi
[ -x "$CHROME" ] || { echo "No Chrome at $CHROME. Set CHROME to a Chrome or Chromium binary." >&2; exit 69; }
command -v magick >/dev/null || { echo "ImageMagick's magick is not on the PATH." >&2; exit 69; }
curl -sf -o /dev/null "http://localhost:$PORT/procedural/$1" || {
  echo "Nothing at http://localhost:$PORT/procedural/$1. Start the dev server, or set PORT." >&2
  exit 69
}

system="$1"
shift
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

# A picture of one face at one moment. A profile of its own each time, so it
# never touches a Chrome that is open; the virtual time lets the page's modules
# load and draw before the picture is taken.
shoot() { # seed, time, file
  local seed
  seed="$(python3 -c 'import sys, urllib.parse; print(urllib.parse.quote(sys.argv[1], safe=""))' "$1")"
  rm -rf "$tmp/profile"
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --no-first-run --no-default-browser-check \
    --user-data-dir="$tmp/profile" --window-size=900,760 --force-device-scale-factor=1 \
    --virtual-time-budget=8000 --screenshot="$tmp/shot.png" \
    "http://localhost:$PORT/procedural/$system#view=one&seeds=$seed&juice=$RUNG&paused=1&t=$2" >/dev/null 2>&1
  # Without the toolbar, whose clock reads differently in every one.
  magick "$tmp/shot.png" -crop 900x650+0+110 +repage "$3"
}

popped=0
for seed in "$@"; do
  line="$system $seed:"
  for moment in "beat 10" "turn 60"; do
    name="${moment% *}"
    at="${moment#* }"
    n=0
    for off in -0.008 -0.004 0 0.004 0.008; do
      n=$((n + 1))
      shoot "$seed" "$(python3 -c "print(round($at + $off, 3))")" "$tmp/frame$n.png"
    done
    d=()
    for k in 1 2 3 4; do
      d+=("$(magick compare -metric AE -fuzz 8% "$tmp/frame$k.png" "$tmp/frame$((k + 1)).png" null: 2>&1 | awk '{print int($1)}')")
    done
    flag=""
    if [ "${d[1]}" -gt $((3 * ${d[0]} + 150)) ]; then flag="$flag POP-INTO"; fi
    if [ "${d[2]}" -gt $((3 * ${d[3]} + 150)) ]; then flag="$flag POP-OUT-OF"; fi
    [ -n "$flag" ] && popped=1
    line="$line  $name: ${d[0]} ${d[1]} | ${d[2]} ${d[3]}$flag"
  done
  echo "$line"
done
exit $popped

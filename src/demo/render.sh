#!/bin/sh
# Renders the GIFs for the docs. Needs vhs (https://github.com/charmbracelet/vhs).
# Everything is mocked (see mock/), so nothing real is installed, deployed or sent.
# Run it from anywhere; it writes src/demo/*.gif.
set -eu
root=$(cd "$(dirname "$0")/../.." && pwd)
cd "$root"
for tape in install deploy; do
  vhs "src/demo/$tape.tape"
done

# Sourced by the tapes. Everything runs in a throwaway directory, with mock tools first on PATH.
export POP_DEMO_ROOT
POP_DEMO_ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)
POP_DEMO_TMP=$(mktemp -d /tmp/pop-demo.XXXXXX)
export HOME=$POP_DEMO_TMP/home
mkdir -p "$HOME" "$POP_DEMO_TMP/work"
cd "$POP_DEMO_TMP/work" || return
# Only node is borrowed from the real system, through a symlink, so no real pnpm, gh or pop is reachable.
mkdir -p "$POP_DEMO_TMP/node-bin"
ln -s "$(command -v node)" "$POP_DEMO_TMP/node-bin/node"
export PATH="$POP_DEMO_ROOT/src/demo/mock/bin:$POP_DEMO_TMP/node-bin:$HOME/.local/bin:/usr/bin:/bin"
[ "$(command -v curl)" = "$POP_DEMO_ROOT/src/demo/mock/bin/curl" ] || { echo "demo: mocks are not on PATH, refusing to continue" >&2; exit 1; }
export SHELL=/bin/zsh
export TERM=xterm-256color
unset POP_URL POP_KEY POP_CHANNEL POP_INSTALL_DIR POP_DIR POP_REPO POP_VERSION XDG_CONFIG_HOME
export PS1='\[\e[32m\]❯\[\e[0m\] '
pop_demo_cleanup() { cd /tmp && rm -rf "$POP_DEMO_TMP"; }

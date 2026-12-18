#!/bin/sh
# Installs the pop CLI.
#   curl -fsSL https://raw.githubusercontent.com/zion-off/pop/main/install.sh | sh
# Environment:
#   POP_VERSION      Release tag to install, such as v0.1.0 (default the latest)
#   POP_INSTALL_DIR  Install directory (default ~/.local/bin)
#   POP_MAN_DIR      Manual page directory (default share/man/man1 beside the install directory)
set -eu

repo=https://github.com/zion-off/pop
dir="${POP_INSTALL_DIR:-$HOME/.local/bin}"
man_dir="${POP_MAN_DIR:-$(dirname "$dir")/share/man/man1}"
if [ -n "${POP_VERSION:-}" ]; then
  base="$repo/releases/download/$POP_VERSION"
  release="$POP_VERSION"
else
  base="$repo/releases/latest/download"
  release="latest release"
fi

# Drawing. The gutter goes to stderr and is plain when it is not a terminal.
tty=""
if [ -t 2 ] && [ -z "${NO_COLOR:-}" ] && [ "${TERM:-}" != dumb ]; then tty=1; fi
if [ -n "$tty" ]; then
  esc="$(printf '\033')"
  reset="$esc[0m"; bold="$esc[1m"; gray="$esc[90m"
  badge="$esc[1;97;48;2;38;75;150m"
  blue="$esc[38;2;92;159;212m"; green="$esc[38;2;63;185;80m"
  amber="$esc[38;2;249;167;62m"; red="$esc[38;2;229;83;75m"
else
  esc=""; reset=""; bold=""; gray=""; badge=""; blue=""; green=""; amber=""; red=""
fi
bar="${gray}│${reset}"

tilde() {
  case "$1" in
    "$HOME"/*) printf '~%s' "${1#"$HOME"}" ;;
    *) printf '%s' "$1" ;;
  esac
}

gap() { printf '  %s\n' "$bar" >&2; }
step() { printf '  %s  %s%s%s\n' "${blue}●${reset}" "$bold" "$1" "$reset" >&2; }
ok() { printf '  %s  %s  %s\n' "$bar" "${green}✔${reset}" "$1" >&2; }
warn() {
  printf '  %s  %s  %s%s%s\n' "$bar" "${amber}▲${reset}" "$amber" "$1" "$reset" >&2
  [ -z "${2:-}" ] || printf '  %s     %s-> %s%s\n' "$bar" "$gray" "$2" "$reset" >&2
}

spid=""
files=""
cleanup() {
  [ -z "$spid" ] || kill "$spid" 2>/dev/null || true
  # shellcheck disable=SC2086
  [ -z "$files" ] || rm -f $files
}
trap cleanup EXIT
trap 'printf "\r%s" "${esc:+$esc[K}" >&2; exit 130' INT TERM

fail() {
  printf '  %s  %s  %s%s%s\n' "$bar" "${red}■${reset}" "$red" "$1" "$reset" >&2
  [ -z "${2:-}" ] || printf '  %s     %s-> %s%s\n' "$bar" "$gray" "$2" "$reset" >&2
  gap
  printf '  %s  Stopped. Fix the problem above and run this again.\n' "${gray}└${reset}" >&2
  exit 1
}

# Runs a command in the background behind a spinner line on a terminal.
spin() {
  msg="$1"; shift
  if [ -z "$tty" ]; then "$@"; return; fi
  "$@" &
  spid=$!
  i=0
  while kill -0 "$spid" 2>/dev/null; do
    case $((i % 10)) in
      0) f=⠋ ;; 1) f=⠙ ;; 2) f=⠹ ;; 3) f=⠸ ;; 4) f=⠼ ;; 5) f=⠴ ;; 6) f=⠦ ;; 7) f=⠧ ;; 8) f=⠇ ;; *) f=⠏ ;;
    esac
    printf '\r%s[K  %s  %s%s%s  %s' "$esc" "$bar" "$blue" "$f" "$reset" "$msg" >&2
    i=$((i + 1))
    sleep 0.1
  done
  if wait "$spid"; then rc=0; else rc=$?; fi
  spid=""
  printf '\r%s[K' "$esc" >&2
  return "$rc"
}

verify() {
  if command -v sha256sum >/dev/null 2>&1; then got="$(sha256sum "$1" | cut -d' ' -f1)"
  elif command -v shasum >/dev/null 2>&1; then got="$(shasum -a 256 "$1" | cut -d' ' -f1)"
  else got=""; fi
  want="$(printf '%s\n' "$sums" | awk -v name="$2" '$2 == name { print $1 }')"
  if [ -z "$got" ] || [ -z "$want" ]; then
    warn "could not verify the checksum of $2" "continuing without verification"
  elif [ "$got" != "$want" ]; then
    return 1
  fi
}

printf '\n  %s   %s pop %s  install\n' "${gray}┌${reset}" "$badge" "$reset" >&2
gap

step "Checking your system"
command -v node >/dev/null 2>&1 || fail "Node.js is not installed" "install Node.js 22 or newer from https://nodejs.org"
node_major="$(node -p 'process.versions.node.split(".")[0]')"
[ "$node_major" -ge 22 ] || fail "Node.js $node_major is too old" "install Node.js 22 or newer from https://nodejs.org"
ok "node $(node -p 'process.versions.node')"
command -v curl >/dev/null 2>&1 || fail "curl is not installed" "install curl and run this again"
ok "$release"
gap

step "Installing pop"
mkdir -p "$dir" || fail "cannot create $(tilde "$dir")" "set POP_INSTALL_DIR to a directory you can write to"
tmp="$(mktemp "$dir/.pop.XXXXXX")" || fail "cannot write to $(tilde "$dir")" "set POP_INSTALL_DIR to a directory you can write to"
sumsf="$(mktemp "${TMPDIR:-/tmp}/pop.sums.XXXXXX")" || fail "cannot create a temporary file" "set TMPDIR to a writable directory"
files="$tmp $sumsf"
spin "downloading pop…" curl -fsSL "$base/pop" -o "$tmp" || fail "download from $base/pop failed" "check your network and POP_VERSION, then run this again"
head -n 1 "$tmp" | grep -q '^#!' || fail "downloaded file is not the pop CLI" "check POP_VERSION, then run this again"
curl -fsSL "$base/checksums.txt" -o "$sumsf" 2>/dev/null || : >"$sumsf"
sums="$(cat "$sumsf")"
verify "$tmp" pop || fail "checksum mismatch for pop" "the download may be corrupt; run this again"
chmod 755 "$tmp"
mv "$tmp" "$dir/pop"
ok "installed $(tilde "$dir/pop")"

man_tmp="$(mktemp "$man_dir/.pop.1.XXXXXX" 2>/dev/null)" || {
  mkdir -p "$man_dir" 2>/dev/null && man_tmp="$(mktemp "$man_dir/.pop.1.XXXXXX" 2>/dev/null)" || man_tmp=""
}
if [ -n "$man_tmp" ]; then files="$files $man_tmp"; fi
if [ -n "$man_tmp" ] && curl -fsSL "$base/pop.1" -o "$man_tmp" 2>/dev/null && verify "$man_tmp" pop.1; then
  chmod 644 "$man_tmp"
  mv "$man_tmp" "$man_dir/pop.1"
  ok "installed $(tilde "$man_dir/pop.1")"
else
  warn "could not install the manual page in $(tilde "$man_dir")" "set POP_MAN_DIR to a writable directory"
fi
gap

step "Setting up your shell"
next="Run: pop --help"
case ":$PATH:" in
  *":$dir:"*) ok "$(tilde "$dir") is on your PATH" ;;
  *)
    case "$(basename "${SHELL:-}")" in
      zsh) rc="${ZDOTDIR:-$HOME}/.zshrc" ;;
      bash) if [ -f "$HOME/.bashrc" ] || [ ! -f "$HOME/.bash_profile" ]; then rc="$HOME/.bashrc"; else rc="$HOME/.bash_profile"; fi ;;
      *) rc="" ;;
    esac
    line="export PATH=\"$dir:\$PATH\""
    if [ -z "$rc" ]; then
      warn "$(tilde "$dir") is not on your PATH" "add it to your shell profile: $line"
    elif grep -qsF "$line" "$rc"; then
      ok "$(tilde "$dir") is already in $(tilde "$rc")"
      next="Restart your shell or run: . $(tilde "$rc")"
    else
      printf '\n# pop\n%s\n' "$line" >>"$rc"
      ok "added $(tilde "$dir") to PATH in $(tilde "$rc")"
      next="Restart your shell or run: . $(tilde "$rc")"
    fi
    ;;
esac
gap
printf '  %s  Done. %s\n\n' "${gray}└${reset}" "$next" >&2

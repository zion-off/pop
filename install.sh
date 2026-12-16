#!/bin/sh
# Installs the pop CLI.
#   curl -fsSL https://raw.githubusercontent.com/zion-off/pop/main/install.sh | sh
# Environment:
#   POP_VERSION      Release tag to install, such as v0.1.0 (default the latest)
#   POP_INSTALL_DIR  Install directory (default ~/.local/bin)
set -eu

repo=https://github.com/zion-off/pop
dir="${POP_INSTALL_DIR:-$HOME/.local/bin}"
if [ -n "${POP_VERSION:-}" ]; then
  base="$repo/releases/download/$POP_VERSION"
else
  base="$repo/releases/latest/download"
fi

die() {
  echo "install: $*" >&2
  exit 1
}

command -v node >/dev/null 2>&1 || die "Node.js 22 or newer is required"
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ] || die "Node.js 22 or newer is required"
command -v curl >/dev/null 2>&1 || die "curl is required"

mkdir -p "$dir"
tmp="$(mktemp "$dir/.pop.XXXXXX")"
trap 'rm -f "$tmp"' EXIT
curl -fsSL "$base/pop" -o "$tmp" || die "download from $base/pop failed"
head -n 1 "$tmp" | grep -q '^#!' || die "downloaded file is not the pop CLI"

if command -v sha256sum >/dev/null 2>&1; then got="$(sha256sum "$tmp" | cut -d' ' -f1)"
elif command -v shasum >/dev/null 2>&1; then got="$(shasum -a 256 "$tmp" | cut -d' ' -f1)"
else got=""; fi
want="$(curl -fsSL "$base/checksums.txt" 2>/dev/null | awk '$2 == "pop" { print $1 }')" || want=""
if [ -z "$got" ] || [ -z "$want" ]; then
  echo "install: warning: could not verify the checksum; continuing" >&2
elif [ "$got" != "$want" ]; then
  die "checksum mismatch for $base/pop"
fi

chmod 755 "$tmp"
mv "$tmp" "$dir/pop"
echo "Installed $dir/pop"

case ":$PATH:" in
  *":$dir:"*) exit 0 ;;
esac

case "$(basename "${SHELL:-}")" in
  zsh) rc="${ZDOTDIR:-$HOME}/.zshrc" ;;
  bash) if [ -f "$HOME/.bashrc" ] || [ ! -f "$HOME/.bash_profile" ]; then rc="$HOME/.bashrc"; else rc="$HOME/.bash_profile"; fi ;;
  *) rc="" ;;
esac

line="export PATH=\"$dir:\$PATH\""
if [ -z "$rc" ]; then
  echo "Add $dir to your PATH:  $line"
elif grep -qsF "$line" "$rc"; then
  echo "$dir is already in $rc; restart your shell"
else
  printf '\n# pop\n%s\n' "$line" >>"$rc"
  echo "Added $dir to PATH in $rc; restart your shell or run: . $rc"
fi

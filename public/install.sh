#!/bin/sh
# Installs the pop CLI.
#   curl -fsSL https://pop.zzzzion.com/install.sh | sh
# Environment:
#   POP_URL          Server to download from (default https://pop.zzzzion.com)
#   POP_INSTALL_DIR  Install directory (default ~/.local/bin)
set -eu

url="${POP_URL:-https://pop.zzzzion.com}"
url="${url%/}"
dir="${POP_INSTALL_DIR:-$HOME/.local/bin}"

die() {
  echo "install: $*" >&2
  exit 1
}

command -v node >/dev/null 2>&1 || die "Node.js 24 or newer is required"
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 24 ] || die "Node.js 24 or newer is required"
command -v curl >/dev/null 2>&1 || die "curl is required"

mkdir -p "$dir"
tmp="$(mktemp "$dir/.pop.XXXXXX")"
trap 'rm -f "$tmp"' EXIT
curl -fsSL "$url/pop" -o "$tmp" || die "download from $url/pop failed"
head -n 1 "$tmp" | grep -q '^#!' || die "downloaded file is not the pop CLI"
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

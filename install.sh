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
trap 'rm -f "$tmp" "${man_tmp:-}"' EXIT
curl -fsSL "$base/pop" -o "$tmp" || die "download from $base/pop failed"
head -n 1 "$tmp" | grep -q '^#!' || die "downloaded file is not the pop CLI"

sums="$(curl -fsSL "$base/checksums.txt" 2>/dev/null)" || sums=""

verify() {
  if command -v sha256sum >/dev/null 2>&1; then got="$(sha256sum "$1" | cut -d' ' -f1)"
  elif command -v shasum >/dev/null 2>&1; then got="$(shasum -a 256 "$1" | cut -d' ' -f1)"
  else got=""; fi
  want="$(printf '%s\n' "$sums" | awk -v name="$2" '$2 == name { print $1 }')"
  if [ -z "$got" ] || [ -z "$want" ]; then
    echo "install: warning: could not verify the checksum of $2; continuing" >&2
  elif [ "$got" != "$want" ]; then
    echo "install: checksum mismatch for $base/$2" >&2
    return 1
  fi
}

verify "$tmp" pop || exit 1

chmod 755 "$tmp"
mv "$tmp" "$dir/pop"
echo "Installed $dir/pop"

if mkdir -p "$man_dir" 2>/dev/null && man_tmp="$(mktemp "$man_dir/.pop.1.XXXXXX" 2>/dev/null)" &&
  curl -fsSL "$base/pop.1" -o "$man_tmp" 2>/dev/null && verify "$man_tmp" pop.1; then
  chmod 644 "$man_tmp"
  mv "$man_tmp" "$man_dir/pop.1"
  echo "Installed $man_dir/pop.1"
else
  echo "install: warning: could not install the manual page in $man_dir" >&2
fi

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

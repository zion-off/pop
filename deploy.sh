#!/bin/sh
# Deploys your own pop instance to Cloudflare, step by step.
#   curl -fsSL https://raw.githubusercontent.com/zion-off/pop/main/deploy.sh | sh
# Environment:
#   POP_REPO  Repository to fork (default zion-off/pop)
#   POP_DIR   Directory to clone into (default ./pop)
# Safe to re-run: every step checks first, and existing secrets are never replaced.
set -u

REPO=${POP_REPO:-zion-off/pop}
DIR=${POP_DIR:-pop}

ORIG_PATH=$PATH
TMP=$(mktemp -d) && trap 'rm -rf "$TMP"' EXIT

if [ -t 1 ] && [ -z "${NO_COLOR:-}" ] && [ "${TERM:-}" != dumb ]; then
  E=$(printf '\033')
  R="$E[38;2;229;83;75m" G="$E[38;2;63;185;80m" Y="$E[38;2;249;167;62m" A="$E[38;2;92;159;212m"
  M="$E[90m" D="$E[2m" B="$E[1m" Z="$E[0m" BADGE="$E[48;2;38;75;150m$E[38;2;255;255;255m$E[1m"
else R="" G="" Y="" A="" M="" D="" B="" Z="" BADGE=""; fi

BAR="${M}│${Z}"

# Text is wrapped to the terminal (at most 100 columns) so a long line never escapes the gutter.
COLS=${COLUMNS:-$(tput cols 2>/dev/null || echo 80)}
[ "$COLS" -gt 100 ] && COLS=100
[ "$COLS" -ge 40 ] || COLS=40

# wrapped <indent> <style> <text>: prints text in the gutter, indented by <indent> columns.
wrapped() {
  printf '%s\n' "$3" | fold -s -w $((COLS - 4 - $1)) | while IFS= read -r w_line; do
    printf '  %s%*s%s%s%s\n' "$BAR" "$1" "" "$2" "$w_line" "$Z"
  done
}

intro() { printf '\n  %s┌%s  %s pop %s %s%s%s\n' "$M" "$Z" "$BADGE" "$Z" "$B" "$*" "$Z"; }
outro() { printf '  %s\n  %s└%s  %s%s%s\n\n' "$BAR" "$M" "$Z" "$1" "$2" "$Z"; }
hint() {
  printf '%s\n' "$1" | fold -s -w $((COLS - 12)) | {
    IFS= read -r h_line && printf '  %s     %s->%s %s%s%s\n' "$BAR" "$M" "$Z" "$D" "$h_line" "$Z"
    while IFS= read -r h_line; do printf '  %s        %s%s%s\n' "$BAR" "$D" "$h_line" "$Z"; done
  }
}
ok() { printf '  %s  %s✔%s  %s\n' "$BAR" "$G" "$Z" "$*"; }
info() { wrapped 2 "$D" "$*"; }
warn() { printf '  %s  %s▲%s  %s%s%s\n' "$BAR" "$Y" "$Z" "$Y" "$1" "$Z"; [ -n "${2:-}" ] && hint "$2"; return 0; }
title() { printf '  %s\n  %s●%s  %s%s%s\n' "$BAR" "$A" "$Z" "$B" "$*" "$Z"; }
die() {
  printf '  %s  %s■%s  %s%s%s\n' "$BAR" "$R" "$Z" "$R" "$1" "$Z"
  [ -n "${2:-}" ] && hint "$2"
  outro "$R" "Stopped. Fix the problem above and run this again."
  exit 1
}

# Spinner on the gutter for quiet commands; output is shown only on failure.
spin() {
  sp_t=$1; shift
  if [ ! -t 1 ] || [ -z "$G" ]; then "$@"; return; fi
  sp_out="$TMP/spin.out"
  "$@" >"$sp_out" 2>&1 &
  sp_pid=$!
  sp_i=0
  trap 'kill $sp_pid 2>/dev/null; printf "\r\033[K"; exit 130' INT
  while kill -0 "$sp_pid" 2>/dev/null; do
    case $((sp_i % 10)) in 0) f=⠋ ;; 1) f=⠙ ;; 2) f=⠹ ;; 3) f=⠸ ;; 4) f=⠼ ;; 5) f=⠴ ;; 6) f=⠦ ;; 7) f=⠧ ;; 8) f=⠇ ;; *) f=⠏ ;; esac
    printf '\r\033[K  %s  %s%s%s  %s%s…%s' "$BAR" "$A" "$f" "$Z" "$sp_t" "$M" "$Z"
    sp_i=$((sp_i + 1)); sleep 0.08
  done
  wait "$sp_pid"; sp_rc=$?
  trap - INT
  printf '\r\033[K'
  [ "$sp_rc" -ne 0 ] && sed "s/^/  $BAR     $D/; s/\$/$Z/" "$sp_out"
  return $sp_rc
}

# When piped to sh, stdin is the script, so every question and interactive command uses the terminal.
[ -r /dev/tty ] || { echo "deploy: needs a terminal to ask questions" >&2; exit 1; }

confirm() {
  printf '  %s\n  %s◆%s  %s%s%s %s[Y/n]%s ' "$BAR" "$A" "$Z" "$B" "$1" "$Z" "$M" "$Z"
  read -r ans </dev/tty || return 1
  case $ans in n | N | no | NO) return 1 ;; *) return 0 ;; esac
}

# Streams a command's output down the gutter, dimmed and indented, and returns its status.
gutter_run() {
  rm -f "$TMP/rc"
  { "$@" 2>&1 </dev/tty; echo $? >"$TMP/rc"; } | while IFS= read -r gr_line; do
    wrapped 5 "$D" "$gr_line"
  done
  return "$(cat "$TMP/rc")"
}

# Interactive tools (logins, wrangler deploy) get the terminal as stdin.
tty_run() { "$@" </dev/tty; }

have() { command -v "$1" >/dev/null 2>&1; }

# Re-asks after a failed step so you can fix things in another window.
retry_or_die() { # retry_or_die <message> <fix>
  warn "$1" "$2"
  confirm "Try again?" || die "$1" "$2"
}

main() {
intro "deploy your own instance"

# ---------- tools ----------

title "Checking tools"

have git || die "git is missing" "install git, then run this again"
ok "git"

if have node && node -p 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 18) ? 0 : 1)' >/dev/null 2>&1; then
  ok "node $(node -v)"
else
  die "Node.js 22.18 or newer is required" "install it from https://nodejs.org (or: nvm install --lts), then run this again"
fi

if ! have pnpm; then
  warn "pnpm is missing"
  if have corepack && confirm "Enable pnpm with corepack?"; then
    spin "enabling pnpm" corepack enable pnpm || die "corepack could not enable pnpm" "run: npm install -g pnpm"
  elif have npm && confirm "Install pnpm with npm (npm install -g pnpm)?"; then
    spin "installing pnpm" npm install -g pnpm || die "could not install pnpm" "run: sudo npm install -g pnpm"
  fi
  have pnpm || die "pnpm is required" "install it from https://pnpm.io/installation, then run this again"
fi
ok "pnpm $(pnpm -v 2>/dev/null)"

# ---------- GitHub and fork ----------

title "GitHub"

if ! have gh; then
  warn "the GitHub CLI (gh) is missing" "install it from https://cli.github.com"
  if have brew && confirm "Install it with Homebrew (brew install gh)?"; then
    spin "installing gh" brew install gh || die "brew could not install gh" "run: brew install gh"
  fi
  have gh || die "gh is required to fork the repository" "install it from https://cli.github.com, then run this again"
fi

while ! gh auth status >/dev/null 2>&1; do
  warn "not logged in to GitHub"
  confirm "Log in now (gh auth login)?" || die "GitHub login is required to fork" "run: gh auth login"
  tty_run gh auth login || true
done
ok "logged in as $(gh api user --jq .login 2>/dev/null || echo you)"

if [ -f wrangler.jsonc ] && grep -q '"name": "pop"' wrangler.jsonc 2>/dev/null; then
  DIR=.
  ok "using the pop checkout in the current directory"
elif [ -f "$DIR/wrangler.jsonc" ]; then
  ok "using the existing checkout in $DIR"
else
  [ -e "$DIR" ] && die "$DIR already exists and is not a pop checkout" "set POP_DIR to another directory, or remove it"
  LOGIN=$(gh api user --jq .login)
  while ! { [ "${REPO%%/*}" = "$LOGIN" ] || spin "forking $REPO" gh repo fork "$REPO" --clone=false; } ||
    ! spin "cloning into $DIR" gh repo clone "$LOGIN/${REPO#*/}" "$DIR"; do
    retry_or_die "could not fork and clone $REPO" "check the output above, or run: gh repo fork $REPO --clone"
  done
  ok "forked $REPO and cloned it into $DIR"

  # The maintainer's own deployment files are useless in a fork, and its workflows would fail there.
  if [ "${REPO%%/*}" != "$LOGIN" ] && (cd "$DIR" && [ -n "$(git ls-files infra .github)" ]); then
    (
      cd "$DIR" &&
        git rm -rq infra .github &&
        git commit -qm "Remove the maintainer's deployment files" &&
        git -c credential.helper='!gh auth git-credential' push -q origin HEAD
    ) >"$TMP/prune.log" 2>&1 &&
      ok "removed infra/ and .github/ from your fork" ||
      warn "could not remove infra/ and .github/ from your fork" "delete them yourself and push, or ignore them; the deploy does not use them"
  fi
fi
cd "$DIR" || die "cannot enter $DIR"

# ---------- dependencies and wrangler ----------

title "Wrangler"

while ! spin "installing dependencies" pnpm install --frozen-lockfile; do
  retry_or_die "pnpm install failed" "check the output above"
done
ok "dependencies installed"

WR="pnpm exec wrangler"
if ! $WR --version >/dev/null 2>&1; then
  warn "wrangler is missing"
  confirm "Install it (pnpm add -D wrangler)?" || die "wrangler is required" "run: pnpm add -D wrangler"
  spin "installing wrangler" pnpm add -D wrangler || die "could not install wrangler" "run: pnpm add -D wrangler"
fi
ok "wrangler $($WR --version 2>/dev/null | tail -n 1)"

# ---------- Cloudflare login ----------

title "Cloudflare"

while ! $WR whoami >"$TMP/whoami" 2>&1 || ! grep -q "You are logged in" "$TMP/whoami"; do
  warn "not logged in to Cloudflare"
  confirm "Log in now (opens your browser)?" || die "Cloudflare login is required" "run: pnpm exec wrangler login"
  tty_run $WR login || true
done
ok "logged in to Cloudflare"

# ---------- secrets ----------

title "Secrets"

# Generated now, uploaded once the Worker exists. Nothing is written to the repository.
node -e "
crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign']).then(async p=>{
  const j=await crypto.subtle.exportKey('jwk',p.privateKey);
  const b=x=>Buffer.from(x).toString('base64url');
  console.log(JSON.stringify({
    SETUP_TOKEN:b(crypto.getRandomValues(new Uint8Array(24))),
    VAPID_PUBLIC_KEY:b(await crypto.subtle.exportKey('raw',p.publicKey)),
    VAPID_PRIVATE_KEY:j.d}))})" >"$TMP/secrets.json" 2>/dev/null || die "could not generate keys" "check that node works: node -v"
chmod 600 "$TMP/secrets.json"
SETUP_TOKEN=$(node -p "require('$TMP/secrets.json').SETUP_TOKEN")
ok "generated a Web Push key pair and a setup token"
info "they are only uploaded if this instance has none yet"

# ---------- deploy ----------

title "Deploying"

while ! spin "building" pnpm run build; do
  retry_or_die "build failed" "check the output above"
done
ok "built"

info "wrangler creates the D1 database on the first deploy"
while ! WRANGLER_OUTPUT_FILE_PATH="$TMP/wrangler-out.json" gutter_run $WR deploy; do
  retry_or_die "deploy failed" "check the output above"
done
URL=$(grep -Eo 'https://[A-Za-z0-9.-]+\.workers\.dev' "$TMP/wrangler-out.json" 2>/dev/null | head -n 1)
ok "deployed${URL:+ to $URL}"

UPLOADED=0
if ! $WR secret list --format json >"$TMP/secret-list.json" 2>"$TMP/secret-list.err"; then
  warn "could not check the existing secrets, so none were uploaded" "set them with: pnpm exec wrangler secret put SETUP_TOKEN (and VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)"
elif grep -q '"SETUP_TOKEN"' "$TMP/secret-list.json"; then
  ok "secrets already exist, leaving them as they are"
else
  while ! gutter_run $WR secret bulk "$TMP/secrets.json"; do
    retry_or_die "could not upload the secrets" "check the output above"
  done
  UPLOADED=1
  ok "secrets uploaded"
fi

# ---------- pop CLI ----------

title "pop CLI"

if [ -z "$URL" ]; then
  printf '  %s  Your instance URL: ' "$BAR"
  read -r URL </dev/tty
  URL=${URL%/}
fi
[ -n "$URL" ] || die "no instance URL" "run: pop config url <your URL> after installing the CLI"

POP_BIN="${POP_INSTALL_DIR:-$HOME/.local/bin}"
PATH="$POP_BIN:$PATH"
if have pop; then
  ok "pop is already installed"
elif confirm "Install the pop CLI?"; then
  while ! spin "installing pop" sh -c "curl -fsSL 'https://raw.githubusercontent.com/zion-off/pop/main/install.sh' | sh"; do
    retry_or_die "could not install the CLI" "run: curl -fsSL https://raw.githubusercontent.com/zion-off/pop/main/install.sh | sh"
  done
  ok "installed pop into $POP_BIN"
  case ":$ORIG_PATH:" in
    *":$POP_BIN:"*) ;;
    *) warn "$POP_BIN is not on your PATH" "add it to your shell profile: export PATH=\"$POP_BIN:\$PATH\"" ;;
  esac
else
  info "skipped; install later with: curl -fsSL https://raw.githubusercontent.com/zion-off/pop/main/install.sh | sh"
fi

if have pop; then
  pop config url "$URL" >/dev/null 2>&1 && ok "pop points at $URL" || warn "could not set the URL" "run: pop config url $URL"
fi

title "First sign-in"
info "On your phone, open $URL in Safari and add it to your Home Screen."
info "Open it from the Home Screen, enter the setup token, register a passkey,"
info "turn on notifications and create a channel. Copy its API key, it is shown once."
if [ "$UPLOADED" = 1 ]; then
  printf '  %s     %sSetup token: %s%s\n' "$BAR" "$B" "$SETUP_TOKEN" "$Z"
  info "Save it now. It is not stored anywhere else."
else
  info "Use the setup token from your first deploy. It is not stored anywhere."
fi

if ! have pop; then
  info "later: pop login <channel>, then pop send -c <channel> \"hello\""
elif confirm "Created a channel and copied its key?"; then
  printf '  %s  Channel name: ' "$BAR"
  read -r CHANNEL </dev/tty
  if [ -n "$CHANNEL" ]; then
    printf '  %s  ' "$BAR"
    tty_run pop login "$CHANNEL" || warn "login did not complete" "run: pop login $CHANNEL"
    if pop send -c "$CHANNEL" "pop is live" >/dev/null 2>&1; then
      ok "sent a test message, check your device"
    else
      warn "could not send a test message" "run: pop send -c $CHANNEL \"hello\""
    fi
  fi
else
  info "later: pop login <channel>, then pop send -c <channel> \"hello\""
fi

outro "$G" "Done. Your instance is at $URL"
}

# The whole script is read before main runs, so stdin can safely become the terminal.
main </dev/tty

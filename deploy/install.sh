#!/usr/bin/env bash
#
# Installs/updates the Corellium MCP server as a private systemd service.
#
# Run as root on the controller host, from the deployed tree (the gonk deploy
# rsyncs this repository root into $INSTALL_DIR):
#
#   /usr/share/corellium/corellium-mcp/deploy/install.sh
#
# Idempotent. It creates the dedicated user/group, installs production
# dependencies with the controller's Node 22 toolchain, seeds the
# credential-free environment file only when absent, installs the unit and
# restarts the service.
#
# Dependency installation happens BEFORE the running service is touched, and the
# new tree is installed aside and swapped in on success, so a registry/auth
# failure leaves the currently deployed node_modules untouched.
#
# Overridable: MCP_INSTALL_DIR, NODE_BIN, NPM_CI_ARGS (e.g. --offline together
# with a pre-populated npm cache on a host without registry access).
set -euo pipefail

NODE_BIN="${NODE_BIN:-/usr/share/corellium/nvm/versions/node/v22.23.3/bin/node}"
NODE_DIR="$(dirname -- "$NODE_BIN")"
INSTALL_DIR="${MCP_INSTALL_DIR:-/usr/share/corellium/corellium-mcp}"
SERVICE_USER=corellium-mcp
CONFIG_DIR=/etc/corellium
CONFIG_FILE="$CONFIG_DIR/corellium-mcp.env"
STATE_DIR="/var/lib/$SERVICE_USER"
UNIT_FILE="/etc/systemd/system/$SERVICE_USER.service"
HEALTH_URL="http://127.0.0.1:3100/health"
NPM_CI_ARGS="${NPM_CI_ARGS:-}"
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"

log() { printf 'install: %s\n' "$*"; }
die() { printf 'install: %s\n' "$*" >&2; exit 1; }

# --- Preconditions: fail before anything on the host changes ---------------
[ "$(id -u)" -eq 0 ] || die 'must run as root'
[ -x "$NODE_BIN" ] || die "no node at $NODE_BIN (override with NODE_BIN=...)"
[ -x "$NODE_DIR/npm" ] || die "no npm next to $NODE_BIN"
[ -f "$INSTALL_DIR/package.json" ] && [ -f "$INSTALL_DIR/package-lock.json" ] ||
  die "$INSTALL_DIR is not a deployed corellium-mcp tree"
[ -f "$INSTALL_DIR/dist/index.js" ] ||
  die "$INSTALL_DIR/dist/index.js is missing - build before deploying (npm ci && npm run build)"
[ -f "$SCRIPT_DIR/corellium-mcp.service" ] || die "corellium-mcp.service not found next to this script"

# --- Dedicated account and its state directory -----------------------------
getent group "$SERVICE_USER" >/dev/null || {
  groupadd --system "$SERVICE_USER"
  log "created group $SERVICE_USER"
}
id -u "$SERVICE_USER" >/dev/null 2>&1 || {
  useradd --system --gid "$SERVICE_USER" --home-dir "$STATE_DIR" --shell /usr/sbin/nologin "$SERVICE_USER"
  log "created user $SERVICE_USER"
}
install -d -o "$SERVICE_USER" -g "$SERVICE_USER" -m 0700 "$STATE_DIR"

# --- Production dependencies (before the service is restarted) -------------
STAGING="$(mktemp -d "$INSTALL_DIR/.install-staging.XXXXXX")"
trap 'rm -rf "$STAGING" "$INSTALL_DIR/node_modules.old"' EXIT
cp "$INSTALL_DIR/package.json" "$INSTALL_DIR/package-lock.json" "$STAGING/"
log "npm ci --omit=dev with $("$NODE_BIN" --version)"
# .npmrc is deliberately never copied: registry credentials stay out of the
# deployed tree. Use NPM_CI_ARGS=--offline with a pre-populated npm cache when
# the host cannot reach the registry.
PATH="$NODE_DIR:$PATH" "$NODE_DIR/npm" --prefix "$STAGING" ci --omit=dev --no-audit --no-fund $NPM_CI_ARGS ||
  die "npm ci failed; $INSTALL_DIR/node_modules left untouched and the service was not restarted"
chmod -R a+rX "$STAGING/node_modules"
[ -d "$INSTALL_DIR/node_modules" ] && mv "$INSTALL_DIR/node_modules" "$INSTALL_DIR/node_modules.old"
mv "$STAGING/node_modules" "$INSTALL_DIR/node_modules"
rm -rf "$INSTALL_DIR/node_modules.old"

# --- Environment file: seed non-secret defaults, never overwrite -----------
if [ ! -f "$CONFIG_FILE" ]; then
  install -d -m 0755 "$CONFIG_DIR"
  cat > "$CONFIG_FILE" <<'ENVFILE'
# Corellium MCP (HTTP mode) deployment settings. Credential-free by design:
# every request carries the caller's own Corellium Bearer token.
MCP_COORDINATOR_URL=http://127.0.0.1:1111
# Trust only the controller-local reverse proxy, never arbitrary forwarding headers.
MCP_TRUSTED_PROXIES=127.0.0.1,::1
# Browser origins allowed to call /mcp directly, comma-separated. Non-browser
# clients send no Origin and are unaffected. Example:
# MCP_ALLOWED_ORIGINS=https://controller.example.com
ENVFILE
  chmod 0600 "$CONFIG_FILE"
  log "seeded $CONFIG_FILE"
else
  log "kept existing $CONFIG_FILE"
fi

# --- Unit and service ------------------------------------------------------
install -m 0644 "$SCRIPT_DIR/corellium-mcp.service" "$UNIT_FILE"
systemctl daemon-reload
systemctl enable corellium-mcp >/dev/null
systemctl restart corellium-mcp

for _ in $(seq 1 15); do
  if curl -fsS -m 2 "$HEALTH_URL" >/dev/null 2>&1; then
    log "corellium-mcp healthy at $HEALTH_URL"
    exit 0
  fi
  sleep 1
done

systemctl status --no-pager --lines 20 corellium-mcp || true
die "corellium-mcp did not answer $HEALTH_URL within 15s"

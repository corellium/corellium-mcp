# Corellium MCP

A [Model Context Protocol (MCP)](https://modelcontextprotocol.io) server that exposes **72 tools** for AI agents to manage Corellium virtual mobile devices, run MATRIX security assessments, and administer platform resources.

## Table of Contents

- [Overview](#overview)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Configuration](#configuration)
- [Running the Server](#running-the-server)
  - [stdio Mode (local)](#stdio-mode-local)
  - [HTTP Mode (hosted)](#http-mode-hosted)
  - [Docker](#docker)
- [Connecting an AI Client](#connecting-an-ai-client)
  - [Claude Desktop](#claude-desktop)
  - [HTTP Clients](#http-clients)
- [Tool Reference](#tool-reference)
  - [Workflow Helper](#workflow-helper)
  - [Projects](#projects)
  - [Devices](#devices)
  - [Device Lifecycle](#device-lifecycle)
  - [Device Interaction](#device-interaction)
  - [Apps](#apps)
  - [Snapshots](#snapshots)
  - [Network Monitoring](#network-monitoring)
  - [Console & Debugging](#console--debugging)
  - [System & Configuration](#system--configuration)
  - [Device Files](#device-files)
  - [iOS Profiles](#ios-profiles)
  - [Images](#images)
  - [MATRIX Assessments](#matrix-assessments)
  - [Supported Devices & Firmware](#supported-devices--firmware)
  - [Admin](#admin)
- [MATRIX Assessment Workflow](#matrix-assessment-workflow)
- [Architecture](#architecture)
- [Development](#development)
- [Deployment](#deployment)
- [Compatibility](#compatibility)
- [Known Limitations](#known-limitations)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)
- [License](#license)

---

## Overview

Corellium MCP bridges AI agents and the [Corellium](https://corellium.com) platform. Agents can:

- Provision and manage virtual iOS and Android devices
- Install and interact with apps
- Run automated MATRIX mobile application security tests (MAST)
- Capture screenshots, network traffic (PCAP), console logs, and kernel panics
- Manage snapshots, profiles, users, teams, and roles

The server supports two transports:

| Transport | Use case |
|-----------|----------|
| **stdio** | Local development; single-user; used by Claude Desktop and similar clients |
| **HTTP (StreamableHTTP + SSE)** | Multi-user hosted deployment; sits behind a reverse proxy |

---

## Prerequisites

- **Node.js >= 22**
- A Corellium account with API access
- A valid Corellium API key

---

## Installation

```bash
git clone https://github.com/corellium/corellium-mcp.git
cd corellium-mcp
npm install
npm run build
```

### The @corellium/sdk dependency

Tools call the Corellium API through `@corellium/sdk`, the official TypeScript client generated from the Corellium OpenAPI specification.

The dependency is pinned exactly; to pick up API changes:

```bash
npm install --save-exact @corellium/sdk@<new version>
npm run typecheck   # surfaces any breaking type changes — no manual schema edits needed
```

The `@modelcontextprotocol/sdk` dependency determines the MCP protocol revision the server negotiates; bump it with `npm update @modelcontextprotocol/sdk` and re-run the test suite.

---

## Configuration

All configuration is via environment variables.

| Variable | Required | Default | Description |
|---|---|---|---|
| `CORELLIUM_API_KEY` | Yes (stdio) | — | Bearer token for Corellium API authentication |
| `CORELLIUM_API_HOST` | Yes (stdio) | — | Base URL of your Corellium instance (e.g. `https://app.corellium.com`) |
| `MCP_PORT` | No | `3100` | TCP port for HTTP mode |
| `MCP_BIND_HOST` | No | `127.0.0.1` | Interface to bind in HTTP mode. Set `0.0.0.0` only behind a reverse proxy or container ingress |
| `MCP_COORDINATOR_URL` | No | `CORELLIUM_API_HOST`, else `http://localhost:1111` | Corellium coordinator URL in HTTP mode. Used for **both** the per-request token validation and every tool's API calls, so a token can never be validated against one host and then spent against another. The `localhost:1111` fallback applies only to controller-hosted deployments. Redirects from this URL are refused rather than followed |
| `MCP_ALLOWED_ORIGINS` | No | — | Comma-separated list of allowed browser origins for HTTP mode. Requests carrying an `Origin` header not on this list are rejected (DNS-rebinding protection); non-browser clients are unaffected |
| `MCP_TRUSTED_PROXIES` | No | None | Comma-separated reverse-proxy IP addresses/CIDRs trusted for forwarded client addresses. Set only addresses belonging to your proxy, e.g. `127.0.0.1,::1` for the controller-local proxy. Untrusted peers' forwarding headers are ignored |
| `MCP_TLS_REJECT_UNAUTHORIZED` | No | (verification on) | Set to `0` to accept a self-signed coordinator certificate. Scoped to Corellium/coordinator requests only. **Do not set in production** — it disables certificate verification for those calls |

> **Security note:** Never commit API keys. Use a `.env` file (excluded from version control) or a secrets manager.

> **HTTP mode restriction:** Some tools read from or write to the **server's** local filesystem via a caller-supplied path. In HTTP (multi-user) mode this would be a remote filesystem-access primitive, so they are guarded: `download-pcap`, `upload-file`, `create-image`, and `install-profile` are disabled over HTTP and return an `isError` result; `download-matrix-test-results` and `create-screenshot` still return their data inline over HTTP but skip the local-file write. Use stdio mode (local, single-user) for local-file operations.

---

## Running the Server

### stdio Mode (local)

```bash
export CORELLIUM_API_KEY=your_api_key
export CORELLIUM_API_HOST=https://app.corellium.com

# Development (hot-reload)
npm run dev

# Production
npm start
```

### HTTP Mode (hosted)

HTTP mode starts an Express server on `MCP_PORT` (default `3100`). Each authenticated request gets its own MCP session.

```bash
export MCP_PORT=3100
export MCP_COORDINATOR_URL=https://app.corellium.com

# Development
npm run dev:http

# Production
npm run start:http
```

**Endpoints:**

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/health` | Health check — returns `{ status: "ok", sessions: N }` |
| `POST` | `/mcp` | Initialize a new session or send a request to an existing session |
| `GET` | `/mcp` | Open an SSE stream for an existing session |
| `DELETE` | `/mcp` | Terminate a session |

All `/mcp` endpoints require a `Authorization: Bearer <corellium-api-key>` header. The server validates tokens against the Corellium coordinator before accepting any session.

Each session is bound to the credential that created it: a request naming somebody else's `Mcp-Session-Id` is refused with `403`, so one valid user cannot drive, read or terminate another user's session. Cancelling an MCP request (`notifications/cancelled`, or the transport closing) aborts the Corellium request that call had in flight, and coordinator calls never follow redirects — a redirect would re-send the caller's credential to whatever host it names.

In HTTP mode the server never falls back to `CORELLIUM_API_KEY`: a tool call without a per-request credential fails instead of acting as an operator identity.

### Docker

Build and run with the pre-configured Dockerfile (HTTP mode, port 3100):

```bash
docker build -t corellium-mcp .

docker run -p 3100:3100 \
  -e MCP_COORDINATOR_URL=https://app.corellium.com \
  corellium-mcp
```

The build compiles TypeScript to `dist/` inside the image and the container runs
`node dist/index.js --http` by default.

---

## Connecting an AI Client

### Claude Desktop

Add the following to your Claude Desktop MCP configuration (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "corellium": {
      "command": "node",
      "args": ["/path/to/corellium-mcp/dist/index.js"],
      "env": {
        "CORELLIUM_API_KEY": "your_api_key",
        "CORELLIUM_API_HOST": "https://app.corellium.com"
      }
    }
  }
}
```

Or using `npx` (once the package is published to npm):

```json
{
  "mcpServers": {
    "corellium": {
      "command": "npx",
      "args": ["-y", "corellium-mcp"],
      "env": {
        "CORELLIUM_API_KEY": "your_api_key",
        "CORELLIUM_API_HOST": "https://app.corellium.com"
      }
    }
  }
}
```

### HTTP Clients

For HTTP mode, configure your MCP client to connect to:

```
http://<host>:3100/mcp
```

Include your Corellium API key in the `Authorization` header:

```
Authorization: Bearer <your-api-key>
```

---

## Tool Reference

### Workflow Helper

| Tool | Description |
|------|-------------|
| `matrix-assessment-help` | Returns the canonical step-by-step sequence for orchestrating a MATRIX assessment. Call this first to understand tool ordering and dependencies. |

### Projects

| Tool | Description |
|------|-------------|
| `create-project` | Create a new Corellium project |
| `list-projects` | List all projects in the account |
| `delete-project` | Delete a project by ID |
| `update-project` | Update project name or settings |
| `list-project-devices` | List all devices in a specific project |
| `get-vpn-config` | Retrieve VPN configuration for a project |

### Devices

| Tool | Description |
|------|-------------|
| `create-device` | Provision a new virtual device (iOS or Android) |
| `list-devices` | List all virtual devices in the account |
| `get-device` | Get detailed information about a specific device |
| `get-device-status` | Get the current state of a device (on/off/creating/etc.) |
| `delete-device` | Delete a virtual device |
| `update-device` | Update device name or properties |
| `list-supported-devices` | List the device models visible to the caller; optional `type` filters by exact server model type (e.g. `ios`, `android`, `iot`) |
| `list-supported-firmwares` | List available firmware versions for a device model |

### Device Lifecycle

| Tool | Description |
|------|-------------|
| `start-device` | Power on a device |
| `stop-device` | Power off a device |
| `reboot-device` | Reboot a running device |
| `pause-device` | Pause a running device (freeze state) |
| `unpause-device` | Resume a paused device |

### Device Interaction

| Tool | Description |
|------|-------------|
| `unlock-device` | Unlock the device screen |
| `lock-device` | Lock the device screen |
| `send-input` | Send touch, key, or text input to a device |
| `rotate-device` | Rotate the device orientation |
| `send-message` | Send an SMS to the device from a given source phone number |
| `create-screenshot` | Capture a screenshot of the current device screen |

### Apps

| Tool | Description |
|------|-------------|
| `upload-file` | Upload a file (IPA, APK, or other) to a device |
| `install-app` | Install a previously uploaded app |
| `list-apps` | List all installed apps and retrieve bundle IDs |
| `get-app-install-status` | Check whether the app subsystem is ready |
| `run-app` | Launch an installed app |
| `kill-app` | Force-stop a running app |
| `uninstall-app` | Uninstall an app from the device |

### Snapshots

| Tool | Description |
|------|-------------|
| `list-snapshots` | List all snapshots for a device |
| `create-snapshot` | Create a snapshot of the current device state |
| `restore-snapshot` | Restore a device to a previous snapshot |
| `delete-snapshot` | Delete a snapshot |
| `rename-snapshot` | Rename an existing snapshot |

### Network Monitoring

| Tool | Description |
|------|-------------|
| `enable-network-monitor` | Enable network traffic capture on a device |
| `disable-network-monitor` | Stop network traffic capture |
| `download-pcap` | Download the captured PCAP file |
| `enable-exposed-port` | Expose a device port to the host network |
| `disable-exposed-port` | Remove an exposed port |

### Console & Debugging

| Tool | Description |
|------|-------------|
| `get-console-log` | Retrieve the device console/serial log |
| `enable-coretrace` | Enable CoreTrace kernel instrumentation (iOS) |
| `disable-coretrace` | Disable CoreTrace |
| `enable-hypertrace` | Enable HyperTrace low-level tracing (iOS) |
| `disable-hypertrace` | Disable HyperTrace |
| `get-kernel-panics` | Retrieve kernel panic logs from the device |

### System & Configuration

| Tool | Description |
|------|-------------|
| `get-system-property` | Read an Android system property |
| `set-gpio` | Set a GPIO pin value on supported hardware models |
| `get-peripherals` | Get current peripheral state (battery, sensor values, etc.) |
| `set-peripherals` | Set peripheral values (e.g. simulate battery level, GPS) |

### Device Files

| Tool | Description |
|------|-------------|
| `get-file` | Read a file from the device filesystem |
| `write-file` | Write a file to the device filesystem |
| `delete-file` | Delete a file from the device filesystem |

### iOS Profiles

| Tool | Description |
|------|-------------|
| `list-profiles` | List installed configuration profiles on an iOS device |
| `install-profile` | Install a `.mobileconfig` profile onto a device |

### Images

| Tool | Description |
|------|-------------|
| `create-image` | Upload an image/file to Corellium (e.g. MAST wordlists) |
| `get-image-metadata` | Retrieve metadata for a previously uploaded image |

### MATRIX Assessments

| Tool | Description |
|------|-------------|
| `create-assessment` | Create a new MATRIX (MAST) security assessment for an app |
| `list-assessments` | List all MATRIX assessments for a device |
| `start-assessment-monitoring` | Start monitoring an assessment (begin data collection) |
| `stop-assessment-monitoring` | Stop monitoring (end data collection before running tests) |
| `run-matrix-test` | Execute the MATRIX security test suite on the assessment |
| `download-matrix-test-results` | Download the test results report |

### Admin

| Tool | Description |
|------|-------------|
| `list-users` | List all users in the Corellium instance |
| `create-user` | Create a new user account |
| `delete-user` | Delete a user account |
| `list-teams` | List all teams |
| `list-roles` | List all available roles |
| `assign-role` | Assign a role to a user or team |

---

## MATRIX Assessment Workflow

MATRIX tools must be called in a specific order. Call `matrix-assessment-help` first — it returns the full canonical sequence with required parameters and dependency notes for each step.

```
list-devices
  → get-device-status          # ensure device is running
    → unlock-device
      → get-app-install-status # wait for app subsystem
        → upload-file          # upload IPA or APK
          → install-app
            → list-apps        # get bundle ID
              → create-image   # (optional) upload wordlist
                → create-assessment
                  → list-assessments    # get assessment ID
                    → start-assessment-monitoring
                      → stop-assessment-monitoring
                        → run-matrix-test
                          → download-matrix-test-results
```

---

## Architecture

```
src/
├── index.ts              # Entry point: creates McpServer, registers all tools, selects transport
├── config.ts             # Environment variable config
├── client.ts             # Corellium SDK client factory (cached per token+host)
├── auth/
│   └── tokenVerifier.ts  # Validates Bearer tokens via Corellium coordinator
├── transports/
│   └── http.ts           # Express + StreamableHTTP transport (HTTP mode)
└── tools/
    ├── index.ts          # Re-exports all register*Tool functions
    ├── helper.ts         # matrix-assessment-help tool + canonical workflow sequence
    └── *.ts              # One file per tool
```

### API Integration

Every tool calls the Corellium API through a single client: `@corellium/sdk`, the official TypeScript client generated from the Corellium OpenAPI specification. There are no raw HTTP calls.

- `getClientFromExtra(extra)` (`src/utils/getClientFromExtra.ts`) resolves the auth context — the per-request Bearer token in HTTP mode, or `CORELLIUM_API_KEY` in stdio mode — and returns a `CorelliumClient` cached per token+host hash with a 5-minute TTL (`src/client.ts`).
- Tools call the top-level SDK facade with a single request object, e.g. `client.instances.get({ instanceId })`, `client.projects.list({ limit, offset })`, `client.matrix.assessments.list({ ... })`.
- Responses and errors are shaped by `src/utils/toolResult.ts`: `toolSuccess` returns JSON text content (capped in size); `toolError` returns MCP content with `isError: true`, and for HTTP failures includes the `status` and response `details`.
- Coordinator/API requests go through a single `fetch` wrapper (`src/utils/tls.ts`) that applies a default request timeout, aborts an in-flight call when the MCP request that started it is cancelled (`extra.signal`), refuses redirects so a user's Bearer token can never be re-sent to a host the coordinator points at, and, when `MCP_TLS_REJECT_UNAUTHORIZED=0`, scopes self-signed-certificate acceptance to Corellium calls only (never the whole process).
- In HTTP mode both the token check and every tool call resolve their host through `coordinatorUrl()` (`src/config.ts`), so validation and usage can never target different deployments.

### Transport Modes

**stdio** — Default. Reads/writes JSON-RPC over stdin/stdout. Requires `CORELLIUM_API_KEY` and `CORELLIUM_API_HOST` at startup. Suitable for local use with Claude Desktop or similar clients.

**HTTP** — Started with `--http` flag. Runs an Express server with StreamableHTTP + SSE. Each session is isolated (`McpServer` instance per session). Tokens are validated per-request via the Corellium coordinator. Suitable for hosted/multi-user deployment.

---

## Development

```bash
npm run dev          # Run with tsx hot-reload (stdio mode)
npm run dev:http     # Run with tsx hot-reload (HTTP mode)
npm run build        # Compile TypeScript → dist/
npm run typecheck    # Type-check without emitting
npm run test         # Run unit tests (vitest)
npm run lint         # Lint src/ with Biome
npm run lint:fix     # Auto-fix lint issues in src/
npm run format       # Format src/ with Biome
npm run format:check # Check src/ formatting without writing
```

Biome is configured in `biome.json` and scoped to `src/`; it never touches build output in `dist/`.

**Adding a new tool:**

1. Create `src/tools/myTool.ts` and export `registerMyTool(server: McpServer)`
2. Use `server.registerTool(toolName, { title, description, inputSchema }, handler)` with a Zod schema for `inputSchema`
3. Call the API through the SDK: `const client = getClientFromExtra(extra)` then `await client.<namespace>.<method>({ ... })`
4. Return `toolSuccess(result)` from the handler; on error, return `toolError(error)` (from `src/utils/toolResult.ts`) — do not throw
5. Add `export { registerMyTool }` to `src/tools/index.ts`
6. Call `tools.registerMyTool(server)` in `src/index.ts`

**Conventions:**
- Tool names: kebab-case (e.g. `create-device`)
- Tool descriptions: plain prose; cross-reference related tools by name where it helps an agent sequence calls
- Annotations: set `readOnlyHint: true` on list/get tools; `destructiveHint`/`idempotentHint` on mutating tools; `openWorldHint: false` throughout
- Logging: use `console.error` only — stdout is reserved for MCP protocol messages
- Linting/formatting: Biome (not ESLint/Prettier), scoped to `src/`

---

## Deployment

### systemd (controller-hosted)

A systemd unit (`deploy/corellium-mcp.service`) and an idempotent installer (`deploy/install.sh`) are provided for hosting the server on a Corellium controller. The service runs in HTTP mode as a dedicated, unprivileged `corellium-mcp` user, binds loopback only, and is expected to sit behind the controller's reverse proxy.

```bash
# After deploying the tree to /usr/share/corellium/corellium-mcp (with dist/ built):
sudo /usr/share/corellium/corellium-mcp/deploy/install.sh
```

The installer:

- creates the `corellium-mcp` user/group and `/var/lib/corellium-mcp` (mode `0700`),
- installs production dependencies with the controller's Node toolchain (`/usr/share/corellium/nvm/versions/node/v22.23.3/bin/npm ci --omit=dev`) into a staging directory and swaps it into place, so a registry/auth failure aborts the install **without** touching the running service or the deployed `node_modules`,
- seeds `/etc/corellium/corellium-mcp.env` (mode `0600`, credential-free) only if it does not already exist,
- installs the unit, reloads systemd, restarts the service and waits for `/health`.

It never copies or writes an `.npmrc`: registry credentials stay out of the deployed tree. On a host without registry access, pre-populate the npm cache and run it as `sudo NPM_CI_ARGS=--offline deploy/install.sh`.

### Reverse proxy

The service binds `127.0.0.1:3100`. Route `/mcp` (and `/health`) to it from the controller's front proxy — nginx or HAProxy. A HAProxy snippet is provided in `deploy/haproxy-snippet.cfg`; it sets a 300-second server timeout to support SSE streaming connections.

Set `MCP_TRUSTED_PROXIES=127.0.0.1,::1` for this local proxy. The installer seeds this setting only for new environment files; add it explicitly to existing deployments. Without a trusted proxy list, forwarded headers are ignored and requests through a proxy share its 300-request/minute bucket. With the list, Express walks the socket address and `X-Forwarded-For` chain from right to left, stopping at the nearest untrusted address. Trust only actual proxy addresses, not client networks or a blanket hop count. At the public edge, overwrite client-supplied `X-Forwarded-For` as shown below; for nginx, use `proxy_set_header X-Forwarded-For $remote_addr`. Do not expose the backend listener to untrusted peers that can connect from an address on the trusted list.

```haproxy
acl is_mcp path_beg /mcp
use_backend corellium_mcp if is_mcp

backend corellium_mcp
    option http-server-close
    http-request set-header X-Forwarded-For %[src]
    timeout connect 5s
    timeout server 300s
    server mcp_local 127.0.0.1:3100 check
```

### Environment (HTTP mode)

The unit fixes `NODE_ENV`; every other setting comes from `/etc/corellium/corellium-mcp.env` (values there override the unit's `Environment=`).

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` (unit) |
| `MCP_PORT` | `3100` (server default) |
| `MCP_BIND_HOST` | `127.0.0.1` (server default; the listener is loopback-only unless deliberately widened) |
| `MCP_COORDINATOR_URL` | Coordinator URL, e.g. `http://127.0.0.1:1111` on a controller, or `https://<host>` with `NODE_EXTRA_CA_CERTS` for a private CA |
| `MCP_ALLOWED_ORIGINS` | Comma-separated browser origins allowed to call `/mcp` directly (optional; non-browser clients send no `Origin`) |
| `MCP_TRUSTED_PROXIES` | `127.0.0.1,::1` for the bundled controller-local reverse proxy; otherwise list only the actual proxy IPs/CIDRs. No proxy is trusted by default |
| `CORELLIUM_API_KEY` / `CORELLIUM_API_HOST` | **Not used and not wanted in HTTP mode.** Each request's Bearer token is validated against the coordinator and used for that request's API calls; there is no process-wide credential to fall back to |

---

## Compatibility

- **MCP protocol revision:** negotiated by the bundled `@modelcontextprotocol/sdk` (currently supports up to `2025-11-25`, negotiating the highest revision the client offers). The server implements the `tools` capability with `listChanged`; it does not implement `resources`, `prompts`, `logging`, `sampling`, or progress. An incoming `notifications/cancelled` is honored: it aborts the Corellium request the cancelled tool call had in flight.
- **Transports:** stdio and StreamableHTTP (with SSE). Verified against the MCP Inspector and stdio MCP clients such as Claude Desktop.
- **Runtime:** Node.js >= 22.

---

## Known Limitations

- **stdio-only filesystem tools.** `download-pcap`, `upload-file`, `create-image`, and `install-profile` operate on the server's local filesystem and are disabled over HTTP; `download-matrix-test-results` and `create-screenshot` skip their local-file write over HTTP but still return their data inline (see the Configuration note). Use stdio mode for local-file operations.
- **iOS-only tools on Android devices.** `install-profile`, `list-profiles`, `enable-hypertrace`/`disable-hypertrace`, and `lock-device`/`unlock-device` may return an error such as `Unimplemented type/operation` on Android instances — the underlying operation is not supported by that platform.
- **No structured output schemas.** Tools return JSON-encoded text content; `outputSchema`/`structuredContent` are not yet declared. Large text responses (e.g. `get-console-log`, `get-file`) are truncated at ~1 MB with a marker.
- **Pagination.** List tools return the API's paginated envelope (`{ results, count, total, limit, offset, hasMore }`). Pass `limit`/`offset` to page through large result sets.

---

## Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| HTTP request returns `401` with `WWW-Authenticate` | Missing or invalid Bearer token — supply a valid Corellium API key in the `Authorization` header. |
| HTTP request returns `403 Origin not allowed` | A browser `Origin` header is not in `MCP_ALLOWED_ORIGINS`. Add the origin, or call from a non-browser client (which sends no `Origin`). |
| HTTP request returns `404 Session not found` | The `Mcp-Session-Id` is unknown or expired (sessions are in-memory and reset on restart) — re-initialize the session. |
| `download-pcap`/`upload-file`/`create-image`/`install-profile` return an `isError` about stdio mode | These tools are disabled over HTTP by design — run the server in stdio mode. |
| TLS/certificate errors against a self-signed coordinator | Set `MCP_TLS_REJECT_UNAUTHORIZED=0` (development only; scoped to Corellium calls). |
| A tool returns `Unimplemented type/operation` | The operation is not supported on that device platform (e.g. an iOS-only tool called on Android). |

---

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for development setup, conventions, and the tool-authoring guide, and [SECURITY.md](SECURITY.md) to report a vulnerability. Changes of note are recorded in [CHANGELOG.md](CHANGELOG.md).

---

## License

MIT — see [LICENSE](LICENSE).

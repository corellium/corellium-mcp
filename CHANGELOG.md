# Changelog

All notable changes to this project are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres
to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.0.0] - unreleased

### Changed (breaking)

- **List tools now return the v3 paginated envelope** (`{ results, count, total, limit, offset, hasMore }`) instead of a bare array. Consumers that indexed the array directly must read `.results`. `list-devices`, `list-projects`, `list-teams`, and `list-roles` now accept optional `limit`/`offset` arguments for paging.
- All tools call the Corellium API through the generated `@corellium/sdk` top-level facade (`client.<namespace>.*`); the previous `corellium-typescript` and raw-axios paths are gone.

### Fixed

- HTTP-mode token validation now probes `GET /api/v3/projects?limit=1`. It used the v1 project alias, which the coordinator has retired: that path answers `404` for every caller, so verification no longer depended on the credential at all. The probe now also uses the same API version the tools call.
- `list-supported-firmwares` no longer 404s for devices whose model is shared across flavors (e.g. Android `ranchu`). Device arguments now resolve by flavor first, then model.
- `set-gpio` input schema now matches the API's structured GPIO shape (`{ <name>: { bitCount, banks } }`) instead of a flat `{ pin: value }` map that the API rejected.
- Invalid or expired Bearer tokens now return HTTP `401` (with a `WWW-Authenticate` challenge) in HTTP mode instead of `500`.
- The `list-supported-firmwares` results are no longer silently filtered to a hardcoded set of iOS build IDs.

### Security

- An MCP session is now bound to the credential that initialized it: a request naming another user's `Mcp-Session-Id` is refused with `403` instead of driving, reading or terminating that session. Previously any valid token could operate any known session id.
- HTTP mode never falls back to `CORELLIUM_API_KEY`: a tool call without a per-request credential fails rather than acting with a process-wide operator identity.
- Coordinator requests no longer follow redirects: the caller's Bearer token would have been re-sent to whatever host a redirect named.
- In HTTP mode the token check and every tool call now resolve their host through the same `coordinatorUrl()`. Previously validation could target `MCP_COORDINATOR_URL` while tool calls went to `CORELLIUM_API_HOST` (or `localhost:1111`), so a deployment could validate against one coordinator and then spend the token against another.
- Token identity (`clientId`) is derived from the token's digest rather than the `x-user-id` response header, which the coordinator never sets.
- Server-local filesystem tools are guarded over the HTTP transport, where a caller-supplied path would be a remote filesystem primitive: `download-pcap`, `upload-file`, `create-image`, and `install-profile` are disabled over HTTP; `download-matrix-test-results` and `create-screenshot` return their data inline but skip the local-file write. All remain fully available in stdio/local mode.
- `MCP_TLS_REJECT_UNAUTHORIZED=0` now scopes relaxed TLS verification to Corellium/coordinator requests via a dedicated dispatcher, instead of disabling verification process-wide.
- Per-tenant response caches: `list-supported-*` cache entries are keyed by token+host so one user's cached data is never served to another in HTTP multi-user mode.
- Bumped `@modelcontextprotocol/sdk` to resolve a ReDoS advisory (GHSA-8r9q-7v3j-jr4g) and related dependency vulnerabilities.

### Added

- First CI workflow (type-check, lint, test, build, audit).
- Community-health files: `CONTRIBUTING.md`, `SECURITY.md`, this changelog.
- Response size cap (~1 MB) on tool output to protect the client/model context.
- Idle HTTP session eviction and a default request timeout on API calls.
- Cancellation propagation: a cancelled MCP request (`notifications/cancelled`, or the transport closing) aborts the Corellium call that tool had in flight, instead of leaving it running to the request timeout.
- `deploy/install.sh`: idempotent installer for the controller-hosted systemd service — dedicated `corellium-mcp` user/group and state directory, staged `npm ci --omit=dev` that leaves a running deployment untouched on failure, credential-free `/etc/corellium/corellium-mcp.env` seeded only when absent, unit install and `/health` wait.
- `#!/usr/bin/env node` shebang so the `corellium-mcp` bin runs via `npx`.

## [1.0.0]

- Initial release: 72 MCP tools over stdio and StreamableHTTP transports.

# Changelog

All notable changes to this project are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres
to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.0.0] - unreleased

### Changed (breaking)

- **List tools now return the v3 paginated envelope** (`{ results, count, total, limit, offset, hasMore }`) instead of a bare array. Consumers that indexed the array directly must read `.results`. `list-devices`, `list-projects`, `list-teams`, and `list-roles` now accept optional `limit`/`offset` arguments for paging.
- All tools call the Corellium API through the generated `@corellium/sdk` top-level facade (`client.<namespace>.*`); the previous `corellium-typescript` and raw-axios paths are gone.
- **Upgraded `@corellium/sdk` to `1.0.0-dev.366`** (pinned exactly; `package.json` and the lockfile now agree). Input changes that follow the SDK:
  - `install-firmware` no longer accepts `filename`, and `upgrade-device` no longer accepts `imageId`; the SDK dropped both.
  - `update-interconnect` no longer accepts the body `id` or `status`.
  - `create-interconnect` and `update-interconnect` accept only the SDK protocols `can`, `uart`, `i2c`, `spi`, `gpio`, `usbh`, `eth` (e.g. `eth`, not `ethernet`). The `list-interconnects` protocol filter stays a comma-separated string.
  - `media-play` rejects a call that gives both or neither of `imageId` and `url`, before contacting the API.
  - `set-peripherals` accepts only the peripheral fields the SDK supports, each checked against its SDK type or allowed values. An unknown key (including a nested `instanceId`) or a wrong value is rejected before contacting the API, instead of being silently dropped; zero values and partial updates are still sent.
  - `create-image` accepts only the SDK image types and encodings for `type` and `encoding`, and rejects anything else before contacting the API.
  - Existing input names (`project`, `os`, `instance`, and `rotate-device`'s 0–3 orientation numbering) are unchanged and mapped onto the SDK's new fields.
- `send-message` now requires `number`, the source phone number the SMS appears to come from. The SDK message body needs both a number and the text; without a number the text was dropped and an empty body was sent.

### Fixed

- HTTP-mode token validation now probes `GET /api/v3/projects?limit=1`. It used the v1 project alias, which the coordinator has retired: that path answers `404` for every caller, so verification no longer depended on the credential at all. The probe now also uses the same API version the tools call.
- `list-supported-firmwares` no longer 404s for devices whose model is shared across flavors (e.g. Android `ranchu`). Device arguments now resolve by flavor first, then model.
- `set-gpio` input schema now matches the API's structured GPIO shape (`{ <name>: { bitCount, banks } }`) instead of a flat `{ pin: value }` map that the API rejected.
- Invalid or expired Bearer tokens now return HTTP `401` (with a `WWW-Authenticate` challenge) in HTTP mode instead of `500`.
- The `list-supported-firmwares` results are no longer silently filtered to a hardcoded set of iOS build IDs.
- `list-supported-devices` no longer requires `type` to be `ios` or `android`. Omit `type` to list every model visible to the caller; pass any string to filter by the exact server-reported model type (e.g. `iot`). Existing `ios`/`android` calls are unchanged.
- `patch-project-settings` accepts `connection: null` to disconnect a VPN; omitting `connection` leaves it unchanged.
- MATRIX guidance now distinguishes Android's rooted-firmware requirement from iOS jailbreak patches, so iOS firmware with `rooted: null` is not excluded. Device creation points to `list-supported-firmwares` for OS versions.
- Tools whose SDK call succeeds with no response body (HTTP 202/204) no longer report a false failure. `start-ram-dump`, `attach-interface`, `detach-interface`, `clear-panics`, `media-play`, `media-stop`, `restore-backup`, `set-device-state`, `start-netdump`, `stop-netdump` and `patch-project-settings` now return `{"success":true}`, meaning the request was accepted. The `start-ram-dump` description now says that success does not mean the dump is finished or ready to download.
- `list-supported-firmwares` reports only the API's own `rooted` value, and `null` when the API gives none. It no longer guesses rooting from the build name or filename, which could mark a build rooted or unrooted wrongly. For Android assessment targets, the firmware, `create-device` and MATRIX descriptions now tell agents to pick a build by that `rooted` value, not by its name.
- `create-device` sends `patches` as the list the API declares (e.g. `["jailbroken"]`) instead of joining it into one string; the Coordinator combines the list itself.
- `set-gpio` now sends the `switch` group. It was silently dropped because the SDK names that field `_switch`; `led`, `button` and `switch` are now mapped explicitly, other group names are not sent, and a nested `instanceId` cannot change the target device.
- The `send-input` description now matches the API: `normalized: true` uses 0–10000 coordinates (not 0–1), `wait` is milliseconds before an event, and `duration` applies only to a complete curve event, so a tap is a press followed by a release.
- `install-opengapps` is annotated `openWorldHint: false`, like every other Corellium tool.

### Security

- HTTP rate limits resolve client addresses only through explicitly configured `MCP_TRUSTED_PROXIES` IPs/CIDRs. The bundled local-proxy setup seeds `127.0.0.1,::1` for new deployments and overwrites incoming forwarding addresses; existing deployments must opt in explicitly. Direct untrusted peers cannot rotate forwarding headers to evade the limit.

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

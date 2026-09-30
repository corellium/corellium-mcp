# Contributing

Thanks for your interest in improving Corellium MCP. This guide covers local setup,
the tool-authoring pattern, and the checks your change must pass.

## Prerequisites

- Node.js >= 22

## Setup

```bash
git clone https://github.com/corellium/corellium-mcp.git
cd corellium-mcp
npm ci
npm run build
```

## Checks (run before opening a PR)

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # Biome, scoped to src/
npm test            # vitest
npm run build       # tsc → dist/
```

CI runs the same steps on every pull request. Please keep the suite green and add tests
for new behavior.

## Adding a tool

Each tool lives in its own file under `src/tools/` and is wired in three places:

1. Create `src/tools/myTool.ts` exporting `registerMyTool(server: McpServer)`.
2. Call `server.registerTool(name, { title, description, inputSchema, annotations }, handler)`
   with a Zod `inputSchema`. Set annotations: `readOnlyHint: true` for read tools;
   `destructiveHint`/`idempotentHint` for mutating tools; `openWorldHint: false` throughout.
3. In the handler, get the client with `getClientFromExtra(extra)` and call the SDK facade
   (`client.<namespace>.<method>({ ... })`). Return `toolSuccess(result)`; on error return
   `toolError(error)` — never throw. Do not use raw HTTP. A void SDK method resolves
   `undefined`, which `toolSuccess` reports as `{"success":true}`: the API accepted the
   request, not that any background work finished. Where that difference matters (e.g.
   `start-ram-dump`), say so in the tool description.
4. Re-export from `src/tools/index.ts` and register in `src/index.ts`.
5. Add a table-driven case to `src/tools/tools.test.ts`. Type its fixtures against the SDK
   method (`satisfies SdkRequest<Sdk['ramDump']['start']>` for the request,
   `undefined satisfies SdkResult<Sdk['ramDump']['start']>` for a void result) instead of
   inventing a response body the SDK never returns. When a field could be lost in the
   generated serializer, replay the captured request with `sendThroughSdk`. When the tool's
   decoded response or input schema matters, add a case to `src/tools/wireContracts.test.ts`,
   which runs a real MCP client, the real SDK client and a loopback fixture Coordinator.

If a tool reads or writes the server's local filesystem, gate it with
`isHttpRequest(extra)` and return `httpFilesystemDisabledError(name)` in HTTP mode
(see `download-pcap` / `upload-file` for the pattern).

## Conventions

- Tool names are kebab-case (e.g. `create-device`).
- Log with `console.error` only — stdout carries the MCP protocol.
- Biome handles lint/format (scoped to `src/`); there is no ESLint/Prettier.
- Commits should be signed. Keep changes surgical and note user-facing changes in
  `CHANGELOG.md`.

## Reporting bugs / requesting features

Open a GitHub issue with clear reproduction steps. For security issues, follow
[SECURITY.md](SECURITY.md) instead of filing a public issue.

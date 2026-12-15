# Corellium MCP server

A [Model Context Protocol](https://modelcontextprotocol.io) server for the
[Corellium](https://www.corellium.com) API. It exposes **310 tools**, one per API
call, so an MCP client (Claude Code, Claude Desktop, Cursor, …) can drive your Corellium
host with your own API token.

Version 2.0.0. It calls the API through
[`@corellium/api-client`](https://www.npmjs.com/package/@corellium/api-client) 2.0.0.

## This repository is generated

Everything here is generated from the Corellium OpenAPI specification and replaced
wholesale on each release (one commit per version). Pull requests can't be merged
upstream. Fork it and change whatever you like, then merge new `Version X.Y.Z`
commits into your fork as they come out.

## Install

Requires Node.js 22 or newer.

```bash
git clone https://github.com/corellium/corellium-mcp
cd corellium-mcp
npm install
npm run build
```

## Get an API token

In Corellium, open **Profile → API** and press **Generate**. The token is shown only
once, so copy it somewhere safe. See
[User API Tokens](https://support.corellium.com/administration/api-token) for details.

## Configure

The server talks to MCP clients over stdio and needs two environment variables:

| Variable | Value |
|---|---|
| `CORELLIUM_API_HOST` | Your Corellium host, e.g. `https://app.corellium.com` |
| `CORELLIUM_API_KEY` | Your [API token](https://support.corellium.com/administration/api-token) for that host |

Every request uses that token, and the API decides what it may do: a tool you aren't
entitled to returns the API's `401`/`403` as a tool error.

### Claude Code

```bash
claude mcp add corellium \
  -e CORELLIUM_API_HOST=https://app.corellium.com \
  -e CORELLIUM_API_KEY=your-api-token \
  -- node /path/to/corellium-mcp/dist/index.js
```

### Claude Desktop and Cursor

Add this to `claude_desktop_config.json` (Claude Desktop) or `.cursor/mcp.json` (Cursor):

```json
{
  "mcpServers": {
    "corellium": {
      "command": "node",
      "args": ["/path/to/corellium-mcp/dist/index.js"],
      "env": {
        "CORELLIUM_API_HOST": "https://app.corellium.com",
        "CORELLIUM_API_KEY": "your-api-token"
      }
    }
  }
}
```

## Tools

Tool names come from the SDK method names: `instances.list` becomes `instances-list`,
`activity.createExport` becomes `activity-create-export`. Each tool calls the latest
API version of its operation. Inputs use the API's own field names, as in the API
reference.

- **Uploads** take `bodyFilePath`, a local file to send.
- **Downloads** return images inline. Other files are saved to `outputPath` when you
  pass one.

## License

Apache-2.0. See [LICENSE](LICENSE).

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import "./config";
import "./corellium";
import { registerCreateDeviceTool } from "./tools/createDevice";
import { registerListProjectsTool } from "./tools/listProjects";

// Create an MCP server
const server = new McpServer({
  name: "corellium-mcp",
  version: "1.0.0"
});

// Register tools
registerCreateDeviceTool(server);
registerListProjectsTool(server);

// Start receiving messages on stdin and sending messages on stdout
const transport = new StdioServerTransport();
(async () => {
  await server.connect(transport);
})();

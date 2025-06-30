import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import "./config";
import "./corellium";
import { registerGetProjectsTool } from "./tools/getProjects";
import { registerAddTool } from "./tools/add";
import { registerGreetingResource } from "./resources/greeting";

// Create an MCP server
const server = new McpServer({
  name: "corellium-mcp",
  version: "1.0.0"
});

// Register tools
registerGetProjectsTool(server);
registerAddTool(server);

// Register resources
registerGreetingResource(server);

// Start receiving messages on stdin and sending messages on stdout
const transport = new StdioServerTransport();
(async () => {
  await server.connect(transport);
})();

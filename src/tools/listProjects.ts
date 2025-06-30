import { corellium } from '../corellium';
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export function registerListProjectsTool(server: McpServer) {
  server.registerTool(
    "list-projects",
    {
      title: "List Projects",
      description: "List all projects",
    },
    async () => {
      const projects = await corellium.projects.list();
      return {
        content: [{ type: "text", text: JSON.stringify(projects) }]
      };
    }
  );
} 
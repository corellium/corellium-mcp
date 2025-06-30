import { corellium } from '../corellium';
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export function registerGetProjectsTool(server: McpServer) {
  server.registerTool(
    "get-projects",
    {
      title: "Get Projects",
      description: "Get all projects",
    },
    async () => {
      const projects = await corellium.projects.list();
      return {
        content: [{ type: "text", text: JSON.stringify(projects) }]
      };
    }
  );
} 
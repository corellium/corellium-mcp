import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { Corellium } from 'corellium-typescript';

// Create an MCP server
const server = new McpServer({
  name: "corellium-mcp",
  version: "1.0.0"
});

const corellium = new Corellium('777d0558169f925ab2c8.dfbd90922bfba53dc15e233fa65be9423c45172a31e8e89b538cdba2053a11e9d3bbd61aaa07860b69d9549383d97743d4930e06b4e0c43429d326e604261a5a', {
  // Optional: Set the API URL to use a different Corellium instance
  endpoint: 'https://dthagardent6.corellium.dev',
});

server.registerTool("get-projects",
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

// Add an addition tool
server.registerTool("add",
  {
    title: "Addition Tool",
    description: "Add two numbers",
    inputSchema: { a: z.number(), b: z.number() },
  },
  async ({ a, b }: { a: number; b: number }) => ({
    content: [{ type: "text", text: (a + b).toString() }]
  })
);

// Add a dynamic greeting resource
server.registerResource(
  "greeting",
  new ResourceTemplate("greeting://{name}", { list: undefined }),
  { 
    title: "Greeting Resource",      // Display name for UI
    description: "Dynamic greeting generator"
  },
  async (uri: { href: any; }, { name }: any) => ({
    contents: [{
      uri: uri.href,
      text: `Hello, ${name}!`
    }]
  })
);

// Start receiving messages on stdin and sending messages on stdout
const transport = new StdioServerTransport();
(async () => {
  await server.connect(transport);
})();

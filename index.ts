import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { Corellium } from 'corellium-typescript';

// Create an MCP server
const server = new McpServer({
  name: "corellium-mcp",
  version: "1.0.0"
});

const CORELLIUM_API_KEY = process.env.CORELLIUM_API_KEY || '';
const CORELLIUM_API_HOST = process.env.CORELLIUM_API_HOST || '';

const maskKey = (key: string) => key ? key.slice(0, 4) + '...' + key.slice(-4) : '';
console.error(`Starting server with API key ${maskKey(CORELLIUM_API_KEY)} on host ${CORELLIUM_API_HOST}`);

const corellium = new Corellium(CORELLIUM_API_KEY, {
  endpoint: CORELLIUM_API_HOST,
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

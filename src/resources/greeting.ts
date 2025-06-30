import { ResourceTemplate, McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export function registerGreetingResource(server: McpServer) {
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
} 
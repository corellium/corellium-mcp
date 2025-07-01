import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { corellium } from '../corellium';
import { z } from 'zod';

export function registerCreateProjectTool(server: McpServer) {
  server.registerTool(
    'create-project',
    {
      title: 'Create Project',
      description: 'Create a new project',
      inputSchema: {
        name: z.string(),
      },
    },
    async ({ name }: { name: string }) => {
      const project = await corellium.projects.create({
        name: name,
      });
      return {
        content: [{ type: 'text', text: JSON.stringify(project) }],
      };
    }
  );
}

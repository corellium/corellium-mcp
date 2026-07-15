import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

export function registerCreateProjectTool(server: McpServer) {
  server.registerTool(
    'create-project',
    {
      title: 'Create Project',
      description: 'Create a new project',
      inputSchema: {
        name: z.string(),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ name }: { name: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const project = await client.projects.create({
          createProjectBody: { name },
        });
        return toolSuccess(project);
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

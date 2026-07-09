import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';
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
        const project = await client.v3.projects.create({
          createProjectInput: { name },
        });
        return toolSuccess(project);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}

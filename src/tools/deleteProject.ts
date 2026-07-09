import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';
import { z } from 'zod';

export function registerDeleteProjectTool(server: McpServer) {
  server.registerTool(
    'delete-project',
    {
      title: 'Delete Project',
      description: 'Delete a project',
      inputSchema: {
        project: z.string(),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ project }: { project: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        await client.v3.projects.delete({ projectId: project });
        return toolSuccess({ success: true, projectId: project });
      } catch (error) {
        return toolError(error);
      }
    }
  );
}

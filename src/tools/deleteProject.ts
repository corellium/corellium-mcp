import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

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
        await client.projects.delete({ projectId: project });
        return toolSuccess({ success: true, projectId: project });
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

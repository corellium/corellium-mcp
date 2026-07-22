import type { PatchProjectBody } from '@corellium/sdk';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

export function registerUpdateProjectTool(server: McpServer) {
  server.registerTool(
    'update-project',
    {
      title: 'Update Project',
      description: 'Update a project name or resource quotas.',
      inputSchema: {
        projectId: z.string().describe('The project ID to update.'),
        name: z.string().optional().describe('New name for the project.'),
        quotas: z
          .object({ cores: z.number().int().optional() })
          .optional()
          .describe('Resource quotas (e.g. { cores: 8 }).'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ projectId, name, quotas }: { projectId: string; name?: string; quotas?: { cores?: number } }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const patchProjectBody: PatchProjectBody = {};
        if (name !== undefined) patchProjectBody.name = name;
        if (quotas?.cores !== undefined) patchProjectBody.quotas = { cores: quotas.cores };
        const project = await client.projects.patch({ projectId, ...patchProjectBody });
        return toolSuccess(project);
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

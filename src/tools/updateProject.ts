import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';
import type { ProjectPatchInput } from '@corellium/sdk';

export function registerUpdateProjectTool(server: McpServer) {
  server.registerTool(
    'update-project',
    {
      title: 'Update Project',
      description: 'Update a project name or resource quotas.',
      inputSchema: {
        projectId: z.string().describe('The project ID to update.'),
        name: z.string().optional().describe('New name for the project.'),
        quotas: z.object({ cores: z.number().int().optional() }).optional().describe('Resource quotas (e.g. { cores: 8 }).'),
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
        const projectPatchInput: ProjectPatchInput = {};
        if (name !== undefined) projectPatchInput.name = name;
        if (quotas?.cores !== undefined) projectPatchInput.quotas = { cores: quotas.cores };
        const project = await client.v3.projects.patch({ projectId, projectPatchInput });
        return toolSuccess(project);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}

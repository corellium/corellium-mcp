import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';
import { type PaginationArgs, paginationSchema } from './pagination';

export function registerListProjectDevicesTool(server: McpServer) {
  server.registerTool(
    'list-project-devices',
    {
      title: 'List Project Devices',
      description:
        'Lists devices belonging to a specific project. Returns a paginated envelope ({ results, count, total, limit, offset, hasMore }); pass limit/offset to page.',
      inputSchema: {
        projectId: z.string().describe('The project ID to list devices for.'),
        ...paginationSchema,
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ projectId, limit, offset }: { projectId: string } & PaginationArgs, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const devices = await client.projects.listInstances({ projectId, limit, offset });
        return toolSuccess(devices);
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

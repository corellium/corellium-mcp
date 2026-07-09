import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';
import { paginationSchema, PaginationArgs } from './pagination';

export function registerListSnapshotsTool(server: McpServer) {
  server.registerTool(
    'list-snapshots',
    {
      title: 'List Snapshots',
      description:
        'List snapshots for a device instance. Returns a paginated envelope ({ results, count, total, limit, offset, hasMore }); pass limit/offset to page.',
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device.'),
        ...paginationSchema,
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ instanceId, limit, offset }: { instanceId: string } & PaginationArgs, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const snapshots = await client.snapshots.list({ instanceId, limit, offset });
        return toolSuccess(snapshots);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}

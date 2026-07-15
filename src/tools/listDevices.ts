import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';
import { type PaginationArgs, paginationSchema } from './pagination';

export function registerListDevicesTool(server: McpServer) {
  server.registerTool(
    'list-devices',
    {
      title: 'List Devices',
      description:
        'List devices. Returns a paginated envelope ({ results, count, total, limit, offset, hasMore }); pass limit/offset to page.',
      inputSchema: paginationSchema,
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ limit, offset }: PaginationArgs, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const devices = await client.instances.list({ limit, offset });
        return toolSuccess(devices);
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

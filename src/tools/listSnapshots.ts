import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

export function registerListSnapshotsTool(server: McpServer) {
  server.registerTool(
    'list-snapshots',
    {
      title: 'List Snapshots',
      description: 'List all snapshots for a device instance.',
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device.'),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ instanceId }: { instanceId: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const snapshots = await client.v3.snapshots.list({ instanceId });
        return toolSuccess(snapshots);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}

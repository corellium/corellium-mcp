import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

export function registerRestoreSnapshotTool(server: McpServer) {
  server.registerTool(
    'restore-snapshot',
    {
      title: 'Restore Snapshot',
      description: 'Restore a device instance to a previously saved snapshot.',
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device.'),
        snapshotId: z.string().describe('The ID of the snapshot to restore.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ instanceId, snapshotId }: { instanceId: string; snapshotId: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        await client.v3.snapshots.restore({ instanceId, snapshotId });
        return toolSuccess({ success: true, snapshotId });
      } catch (error) {
        return toolError(error);
      }
    }
  );
}

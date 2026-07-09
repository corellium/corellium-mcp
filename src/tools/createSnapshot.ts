import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

export function registerCreateSnapshotTool(server: McpServer) {
  server.registerTool(
    'create-snapshot',
    {
      title: 'Create Snapshot',
      description: 'Create a new snapshot of a device instance.',
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device.'),
        name: z.string().describe('Name for the snapshot.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ instanceId, name }: { instanceId: string; name: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const snapshot = await client.v3.snapshots.create({
          instanceId,
          createSnapshotRequest: { name },
        });
        return toolSuccess(snapshot);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}

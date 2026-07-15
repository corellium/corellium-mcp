import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

export function registerRenameSnapshotTool(server: McpServer) {
  server.registerTool(
    'rename-snapshot',
    {
      title: 'Rename Snapshot',
      description: 'Rename an existing snapshot.',
      inputSchema: {
        snapshotId: z.string().describe('The ID of the snapshot to rename.'),
        name: z.string().describe('New name for the snapshot.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ snapshotId, name }: { snapshotId: string; name: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const snapshot = await client.snapshots.updateById({
          snapshotId,
          v3UpdateSnapshotRequest: { name },
        });
        return toolSuccess(snapshot);
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

export function registerDeleteUserTool(server: McpServer) {
  server.registerTool(
    'delete-user',
    {
      title: 'Delete User',
      description: 'Deletes a user account. Requires administrator privileges.',
      inputSchema: {
        userId: z.string().describe('The ID of the user to delete.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ userId }: { userId: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        await client.users.delete({ userId });
        return toolSuccess({ success: true });
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

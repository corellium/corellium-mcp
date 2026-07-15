import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

export function registerAssignRoleTool(server: McpServer) {
  server.registerTool(
    'assign-role',
    {
      title: 'Assign Role',
      description: 'Assigns a role to a user within a project. Use list-roles to see available role IDs.',
      inputSchema: {
        projectId: z.string().describe('The project ID to assign the role in.'),
        userId: z.string().describe('The user ID to assign the role to.'),
        roleId: z.enum(['admin', '_member_']).describe('Role to assign: admin or _member_.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ projectId, userId, roleId }: { projectId: string; userId: string; roleId: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        await client.roles.projects.addUser({ projectId, userId, roleId });
        return toolSuccess({ success: true });
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

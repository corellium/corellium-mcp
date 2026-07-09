import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

export function registerGetSystemPropertyTool(server: McpServer) {
  server.registerTool(
    'get-system-property',
    {
      title: 'Get System Property',
      description: 'Gets an Android system property value from the device.',
      inputSchema: {
        instanceId: z.string(),
        property: z.string().describe('Android system property name (e.g. ro.build.version.release)'),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ instanceId, property }: { instanceId: string; property: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const result = await client.v3.agent.system.getProp({
          instanceId,
          agentSystemGetPropBody: { property },
        });
        return toolSuccess(result);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}

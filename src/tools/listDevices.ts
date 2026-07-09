import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

export function registerListDevicesTool(server: McpServer) {
  server.registerTool(
    'list-devices',
    {
      title: 'List Devices',
      description: 'List all devices',
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async (_args, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const devices = await client.v3.instances.list({});
        return toolSuccess(devices);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';

export function registerListDevicesTool(server: McpServer) {
  server.registerTool(
    'list-devices',
    {
      title: 'List Devices',
      description: 'List all devices',
    },
    async (_args, extra) => {
      const corellium = getClientFromExtra(extra);
      const devices = await corellium.devices.list();
      return {
        content: [{ type: 'text', text: JSON.stringify(devices) }],
      };
    }
  );
}

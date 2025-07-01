import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { corellium } from '../corellium';

export function registerListDevicesTool(server: McpServer) {
  server.registerTool(
    'list-devices',
    {
      title: 'List Devices',
      description: 'List all devices',
    },
    async () => {
      const devices = await corellium.devices.list();
      return {
        content: [{ type: 'text', text: JSON.stringify(devices) }],
      };
    }
  );
}

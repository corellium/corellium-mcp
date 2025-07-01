import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { corellium } from '../corellium';
import { z } from 'zod';

export function registerInstallAppTool(server: McpServer) {
  server.registerTool(
    'install-app',
    {
      title: 'Install App',
      description:
        'Install an app on the device. The app must already be uploaded to the device. E.g. using the upload-file tool.',
      inputSchema: {
        instanceId: z
          .string()
          .describe('The instance ID of the device to install the app on. Must be a valid instance ID.'),
        path: z
          .string()
          .describe('The path to the app to install. Must be a valid path on the device. E.g. /tmp/app.ipa'),
      },
    },
    async ({ instanceId, path }: { instanceId: string; path: string }) => {
      const device = await corellium.device(instanceId);
      try {
        await device.app.install({ path: path });
        return {
          content: [{ type: 'text', text: JSON.stringify('App uploaded successfully') }],
        };
      } catch (error: any) {
        return {
          content: [{ type: 'text', text: JSON.stringify(error.message) }],
        };
      }
    }
  );
}

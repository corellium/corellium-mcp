import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { CORELLIUM_API_HOST, CORELLIUM_API_KEY } from '../config';
import axios from 'axios';

export function registerGetAppInstallStatusTool(server: McpServer) {
  server.registerTool(
    'get-app-install-status',
    {
      title: 'Get App Install Status',
      description: `
      Check if App subsystem is ready

      Checks to see if the app subsystem is ready to upload and install apps.
      `,
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device to assess. Must be a valid instance ID.'),
      },
    },
    async ({ instanceId }: { instanceId: string }) => {
      try {
        const url = `${CORELLIUM_API_HOST}/api//v1/instances/${instanceId}/agent/v1/app/ready`;
        const response = await axios.get(url, {
          headers: {
            Authorization: `Bearer ${CORELLIUM_API_KEY}`,
            'Content-Type': 'application/json',
          },
        });
        return {
          content: [{ type: 'text', text: JSON.stringify(response.data) }],
        };
      } catch (error: any) {
        console.error(error);
        return {
          content: [{ success: false, type: 'text', text: JSON.stringify({ error: error.message }) }],
        };
      }
    }
  );
}

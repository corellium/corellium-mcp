import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { CORELLIUM_API_HOST, CORELLIUM_API_KEY } from '../config';
import axios from 'axios';

export function registerListAssessmentsTool(server: McpServer) {
  server.registerTool(
    'list-assessments',
    {
      title: 'List Assessments',
      description: `
      List all assessments for a device.
      The device ID is the ID of the device to list assessments for. You can find the device ID by calling the 'list-devices' tool.
      `,
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device to list assessments for. Must be a valid instance ID.'),
      },
    },
    async ({ instanceId }: { instanceId: string }) => {
      try {
        const url = `${CORELLIUM_API_HOST}/api/v1/services/matrix/${instanceId}/instances/${instanceId}/assessments`;
        const response = await axios.post(url, {
          headers: {
            Authorization: `Bearer ${CORELLIUM_API_KEY}`,
            'Content-Type': 'application/x-www-form-urlencoded',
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

import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { CORELLIUM_API_HOST, CORELLIUM_API_KEY } from '../config';
import axios from 'axios';

export function registerCreateAssessmentTool(server: McpServer) {
  server.registerTool(
    'create-assessment',
    {
      title: 'Create Assessment',
      description: `
      Create a new assessment (a MATRIX report). A device must be created before an assessment can be created.
      The bundle ID is the bundle ID of the app to assess. You can fine the bundle ID by calling the 'list-apps' tool.
      `,
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device to assess. Must be a valid instance ID.'),
        bundleId: z.string().describe('The bundle to use for the assessment. Must be a valid bundle ID. E.g. `com.android.egg`.'),
        wordlistId: z
          .string()
          .optional()
          .describe('The wordlist to use for the assessment. If not provided, no wordlist will be used.'),
      },
    },
    async ({ instanceId, bundleId, wordlistId }: { instanceId: string, bundleId: string, wordlistId?: string }) => {
      try {
        const url = `${CORELLIUM_API_HOST}/api/v1/services/matrix/${instanceId}/assessments`;
        const form = new FormData();
        form.append("instanceId", instanceId);
        form.append("bundleId", bundleId);
        if (wordlistId) { form.append("wordlistId", wordlistId); }
        const response = await axios.post(url, form, {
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

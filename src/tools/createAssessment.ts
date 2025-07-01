import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { CORELLIUM_API_HOST, CORELLIUM_API_KEY } from '../config';
import axios from 'axios';

export function registerCreateAssessmentTool(server: McpServer) {
  server.registerTool(
    'create-assessment',
    {
      title: 'Create Assessment',
      description:
        'Create a new assessment (a MATRIX report). A device must be created before an assessment can be created.',
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device to assess. Must be a valid instance ID.'),
        bundleId: z.string().describe('The bundle to use for the assessment. Must be a valid bundle ID.'),
        wordlistId: z
          .string()
          .describe('The wordlist to use for the assessment. If not provided, no wordlist will be used.'),
      },
    },
    async ({ instanceId }: { instanceId: string }) => {
      const url = `${CORELLIUM_API_HOST}/api/v1/services/matrix/${instanceId}/assessments`;
      const response = await axios.post(url, {
        headers: {
          Authorization: `Bearer ${CORELLIUM_API_KEY}`,
        },
      });
      return {
        content: [{ type: 'text', text: JSON.stringify(response.data) }],
      };
    }
  );
}

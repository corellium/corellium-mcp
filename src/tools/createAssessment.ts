import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { corellium } from '../corellium';

export function registerCreateAssessmentTool(server: McpServer) {
  server.registerTool(
    'create-assessment',
    {
      title: 'Create Assessment',
      description:
        'Create a new assessment (a MATRIX report). A device must be created before an assessment can be created.',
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
        const device = await corellium.device(instanceId);
        const matrix = await device.matrix.run({
          bundleId: bundleId,
          keywords: wordlistId ? [wordlistId] : undefined,
        });
        return {
          content: [{ type: 'text', text: JSON.stringify(matrix) }],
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

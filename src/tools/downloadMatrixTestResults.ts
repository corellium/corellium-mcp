import fs from 'node:fs';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { DownloadReportFormatEnum } from '@corellium/sdk';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

export function registerDownloadMatrixTestResultsTool(server: McpServer) {
  server.registerTool(
    'download-matrix-test-results',
    {
      title: 'Download Matrix Test Results',
      description: `
      Download the results of a matrix test.
      The assessment tests must be completed before results can be downloaded.
      You must call the 'run-matrix-test' tool before calling this tool.
      The assessment ID is the ID of the assessment to retrieve results from. You can find the assessment ID by calling the 'list-assessments' tool.
      `,
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device to assess. Must be a valid instance ID.'),
        assessmentId: z.string().describe('The ID of the assessment to retrieve results from. Must be a valid assessment ID.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ instanceId, assessmentId }: { instanceId: string, assessmentId: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const report = await client.v1.matrix.assessments.downloadReport({
          instanceId,
          assessmentId,
          format: DownloadReportFormatEnum.Json,
        });
        const resultsDir = `${global.__basedir}/../matrix_results`;
        if (!fs.existsSync(resultsDir)) {
          fs.mkdirSync(resultsDir, { recursive: true });
        }
        fs.writeFileSync(`${resultsDir}/${assessmentId}.json`, report);
        return toolSuccess(report);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}

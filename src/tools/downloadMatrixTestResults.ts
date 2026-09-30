import fs from 'node:fs';
import { AssessmentFormat } from '@corellium/sdk';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra, isHttpRequest } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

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
        assessmentId: z
          .string()
          .describe('The ID of the assessment to retrieve results from. Must be a valid assessment ID.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ instanceId, assessmentId }: { instanceId: string; assessmentId: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const report = await client.matrix.assessments.downloadReport({
          instanceId,
          assessmentId,
          format: AssessmentFormat.Json,
        });
        // JSON reports decode to objects despite the SDK's string return type.
        // Serialize them before writing to disk; preserve already-serialized strings.
        const reportText = typeof report === 'string' ? report : JSON.stringify(report);
        // The report is always returned in the tool result. Also cache it to the
        // server's local results dir in stdio (local) mode; skip the disk write
        // over HTTP, where the server filesystem is not the caller's machine.
        if (!isHttpRequest(extra)) {
          const resultsDir = `${global.__basedir}/../matrix_results`;
          fs.mkdirSync(resultsDir, { recursive: true });
          fs.writeFileSync(`${resultsDir}/${assessmentId}.json`, reportText);
        }
        return toolSuccess(report);
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

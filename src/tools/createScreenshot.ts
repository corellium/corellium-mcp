import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { V3GetInstanceScreenshotFormatEnum } from '@corellium/sdk';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra, isHttpRequest } from '../utils/getClientFromExtra';
import { toolError } from '../utils/toolResult';

export function registerCreateScreenshotTool(server: McpServer) {
  server.registerTool(
    'create-screenshot',
    {
      title: 'Retrieve a screenshot from a Corellium instance',
      description:
        'Capture a device screenshot and return it as an inline image. In stdio mode, also save a temporary file and return its path; HTTP mode does not write a local file. The image can be used for OCR or locating screen elements.',
      inputSchema: {
        instanceId: z.string().describe("The UUID of the device instance. Use the 'list-devices' tool to find it."),
        format: z
          .enum(['png', 'jpg'])
          .default('png')
          .describe("The desired image format for the screenshot. Allowed values: 'png', 'jpg'. Default is 'png'."),
        scale: z
          .number()
          .int()
          .optional()
          .default(1)
          .describe('The scale of the screenshot (e.g., a value of 2 means half size). Defaults to 1 (full size).'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (
      {
        instanceId,
        format,
        scale,
      }: {
        instanceId: string;
        format: 'png' | 'jpg';
        scale?: number;
      },
      extra,
    ) => {
      try {
        const client = getClientFromExtra(extra);
        const blob = await client.instances.getScreenshot({
          instanceId,
          format: format === 'jpg' ? V3GetInstanceScreenshotFormatEnum.Jpeg : V3GetInstanceScreenshotFormatEnum.Png,
          scale,
        });
        const buffer = Buffer.from(await blob.arrayBuffer());
        const base64Image = buffer.toString('base64');
        const mimeType = format === 'jpg' ? 'image/jpeg' : 'image/png';

        // The image is always returned inline as base64. In stdio (local) mode
        // also write it to a temp file and report the path; skip the write over
        // HTTP, where a server-side path is meaningless to a remote caller.
        const content: Array<{ type: 'image'; data: string; mimeType: string } | { type: 'text'; text: string }> = [
          { type: 'image', data: base64Image, mimeType },
        ];
        if (!isHttpRequest(extra)) {
          const tempFileName = `screenshot_${instanceId}_${randomUUID()}.${format}`;
          const tempFilePath = join(tmpdir(), tempFileName);
          await fs.writeFile(tempFilePath, buffer);
          content.push({ type: 'text', text: `Screenshot saved to temporary file: ${tempFilePath}` });
        }
        return { content };
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

export function registerGetImageMetadataTool(server: McpServer) {
  server.registerTool(
    'get-image-metadata',
    {
      title: 'Get Image Metadata',
      description:
        'Get the metadata of the image.',
      inputSchema: {
        imageId: z
          .string()
          .describe('The ID of the image to get the metadata of. Must be a valid image ID.'),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ imageId }: { imageId: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const image = await client.v3.images.get({ imageId });
        return toolSuccess(image);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}

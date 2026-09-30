import { openAsBlob } from 'node:fs';
import { type CreateImageBody, ImageEncoding, ImageType } from '@corellium/sdk';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra, isHttpRequest } from '../utils/getClientFromExtra';
import { httpFilesystemDisabledError, toolError, toolSuccess } from '../utils/toolResult';

export function registerCreateImageTool(server: McpServer) {
  server.registerTool(
    'create-image',
    {
      title: 'Create Image',
      description: `Create an image and upload its data from a local file. This tool is available only in stdio mode.
      Use upload-file for IPA or APK applications instead. Choose an image type from the input schema,
      such as kernel, ramdisk, devicetree or mast-wordlist, and provide the full local file path and instance ID.
      MATRIX wordlists must be plain text, use the mast-wordlist type and have names without spaces or special characters.`,
      inputSchema: {
        type: z
          .nativeEnum(ImageType)
          .describe('Image type (required), e.g. `mast-wordlist` for a MATRIX wordlist, `kernel` or `ramdisk`.'),
        encoding: z.nativeEnum(ImageEncoding).describe('How the file is stored: `plain` for an unencrypted file.'),
        name: z.string().describe('Image name'),
        file: z
          .string()
          .describe('Local path to the file to upload. Must be the full path to the file on the local machine.'),
        encapsulated: z
          .boolean()
          .optional()
          .default(false)
          .describe('Set to false if the uploaded file is not encapsulated inside an outer zipfile'),
        project: z.string().optional().describe('Project ID'),
        instance: z.string().describe('Instance ID'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (
      {
        type,
        encoding,
        name,
        file,
        encapsulated,
        project,
        instance,
      }: {
        type: ImageType;
        encoding: ImageEncoding;
        name: string;
        file: string;
        encapsulated?: boolean;
        project?: string;
        instance?: string;
      },
      extra,
    ) => {
      // `file` is read from the server filesystem; over HTTP that is a remote
      // read primitive. Only expose it to the single local user in stdio mode.
      if (isHttpRequest(extra)) {
        return httpFilesystemDisabledError('create-image');
      }
      try {
        const client = getClientFromExtra(extra);
        const createImageBody: CreateImageBody = {
          type,
          encoding,
          name,
          encapsulated,
          projectId: project,
          instanceId: instance,
        };
        const created = await client.images.create(createImageBody);
        const image = await client.images.uploadData({
          imageId: created.id,
          file: await openAsBlob(file),
        });
        return toolSuccess(image);
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

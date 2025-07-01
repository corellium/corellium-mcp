import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import fs from 'fs';
import axios from 'axios';
import { CORELLIUM_API_HOST, CORELLIUM_API_KEY } from '../config';

export function registerUploadFileTool(server: McpServer) {
  server.registerTool(
    'upload-file',
    {
      title: 'Upload File',
      description: 'Upload a file to the device. The localPath must be the full path to the file on the local machine.',
      inputSchema: {
        instanceId: z
          .string()
          .describe('The instance ID of the device to upload the file to. Must be a valid instance ID.'),
        devicePath: z
          .string()
          .describe('The file path on the device to upload the file to. Must be a valid path. E.g. /tmp/app.ipa'),
        localPath: z
          .string()
          .describe(
            'The local path of the file to upload. Must be a valid full path to the file on the local machine. E.g. /Users/user/Downloads/app.ipa'
          ),
      },
    },
    async ({ instanceId, devicePath, localPath }: { instanceId: string; devicePath: string; localPath: string }) => {
      try {
        // Construct the API endpoint
        const url = `${CORELLIUM_API_HOST}/api/v1/instances/${instanceId}/agent/v1/file/device/${encodeURIComponent(devicePath)}`;

        // Upload the file using axios and fs.createReadStream
        await axios.put(url, fs.createReadStream(localPath), {
          headers: {
            'Content-Type': 'application/octet-stream',
            Authorization: `Bearer ${CORELLIUM_API_KEY}`,
          },
        });
        return {
          content: [{ type: 'text', text: JSON.stringify('App uploaded successfully') }],
        };
      } catch (error: any) {
        return {
          content: [{ type: 'text', text: JSON.stringify(error.message) }],
        };
      }
    }
  );
}

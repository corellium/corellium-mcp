import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import fs from 'node:fs';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

export function registerDownloadPcapTool(server: McpServer) {
  server.registerTool(
    'download-pcap',
    {
      title: 'Download PCAP',
      description: 'Download a PCAP network capture file from the device network monitor.',
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device.'),
        outputPath: z.string().describe('Local file path to save the PCAP file (e.g. /tmp/capture.pcap).'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ instanceId, outputPath }: { instanceId: string; outputPath: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const blob = await client.v3.instances.downloadNetworkMonitorPcap({ instanceId });
        const buffer = Buffer.from(await blob.arrayBuffer());
        fs.writeFileSync(outputPath, buffer);
        return toolSuccess({ success: true, outputPath, size: buffer.byteLength });
      } catch (error) {
        return toolError(error);
      }
    }
  );
}

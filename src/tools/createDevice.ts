import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { corellium } from '../corellium';

export function registerCreateDeviceTool(server: McpServer) {
  server.registerTool(
    'create-device',
    {
      title: 'Create Device',
      description: 'Create a new device',
      inputSchema: {
        project: z.string(),
        name: z.string(),
        flavor: z.string(),
        os: z.string(),
        osbuild: z.string(),
        origFwPackageUrl: z.string(),
      },
    },
    async ({
      project,
      name,
      flavor,
      os,
      osbuild,
      origFwPackageUrl,
    }: {
      project: string;
      name: string;
      flavor: string;
      os: string;
      osbuild: string;
      origFwPackageUrl: string;
    }) => {
      const device = await corellium.devices.create({
        project: project,
        name: name,
        flavor: flavor,
        os: os,
        osbuild: osbuild,
        fwpackage: origFwPackageUrl,
      });
      return {
        content: [{ type: 'text', text: JSON.stringify(device) }],
      };
    }
  );
}

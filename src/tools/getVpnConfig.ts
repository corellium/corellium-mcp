import { ProjectsApi, V3GetProjectVpnConfigFormatEnum } from '@corellium/sdk';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getConfigFromExtra } from '../utils/getClientFromExtra';
import { toolError } from '../utils/toolResult';

export function registerGetVpnConfigTool(server: McpServer) {
  server.registerTool(
    'get-vpn-config',
    {
      title: 'Get VPN Config',
      description: 'Downloads the OpenVPN (.ovpn) configuration file for a project.',
      inputSchema: {
        projectId: z.string().describe('The project ID to get the VPN configuration for.'),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ projectId }: { projectId: string }, extra) => {
      try {
        const projectsApi = new ProjectsApi(getConfigFromExtra(extra));
        const res = await projectsApi.v3GetProjectVpnConfigRaw({
          projectId,
          format: V3GetProjectVpnConfigFormatEnum.Ovpn,
        });
        const config = await res.raw.text();
        return { content: [{ type: 'text' as const, text: config }] };
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

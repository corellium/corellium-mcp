import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

const instanceId = z.string().describe('The instance ID of the device. Must be a valid instance ID.');

export function registerShutdownDeviceTool(server: McpServer) {
  server.registerTool(
    'shutdown-device',
    {
      title: 'Shutdown Device',
      description: 'Gracefully shut down the guest operating system on the VM via the agent.',
      inputSchema: { instanceId },
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ instanceId }: { instanceId: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        await client.agent.system.shutdown({ instanceId });
        return toolSuccess({ success: true, message: 'Device shutdown initiated' });
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

export function registerSetDevicePropertiesTool(server: McpServer) {
  server.registerTool(
    'set-device-properties',
    {
      title: 'Set Device Properties',
      description:
        'Set the model and/or manufacturer identifiers reported by the instance. Pass null for a field to reset it to the device default.',
      inputSchema: {
        instanceId,
        modelId: z
          .string()
          .nullable()
          .optional()
          .describe('New model ID for the instance. Use null to reset to the default model ID.'),
        manufacturerId: z
          .string()
          .nullable()
          .optional()
          .describe('New manufacturer ID for the instance. Use null to reset to the default manufacturer ID.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (
      {
        instanceId,
        modelId,
        manufacturerId,
      }: { instanceId: string; modelId?: string | null; manufacturerId?: string | null },
      extra,
    ) => {
      try {
        const client = getClientFromExtra(extra);
        return toolSuccess(await client.agent.system.setDeviceProperties({ instanceId, modelId, manufacturerId }));
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

export function registerGetNetworkTool(server: McpServer) {
  server.registerTool(
    'get-network',
    {
      title: 'Get Network',
      description: 'Get the current network configuration reported by the agent on the VM.',
      inputSchema: { instanceId },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ instanceId }: { instanceId: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        return toolSuccess(await client.agent.system.getNetwork({ instanceId }));
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

export function registerInstallOpenGappsTool(server: McpServer) {
  server.registerTool(
    'install-opengapps',
    {
      title: 'Install OpenGApps',
      description:
        'Install an OpenGApps package on the VM from a URL, verified against an expected SHA-256 hash and build fingerprint (Android only).',
      inputSchema: {
        instanceId,
        url: z.string().describe('URL to download the OpenGApps package from.'),
        hash: z.string().describe('Expected SHA-256 hash of the downloaded package.'),
        fingerprint: z.string().describe('Build fingerprint to install the package against.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async (
      { instanceId, url, hash, fingerprint }: { instanceId: string; url: string; hash: string; fingerprint: string },
      extra,
    ) => {
      try {
        const client = getClientFromExtra(extra);
        await client.agent.system.installOpenGapps({ instanceId, url, hash, fingerprint });
        return toolSuccess({ success: true, message: 'OpenGApps installation initiated' });
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

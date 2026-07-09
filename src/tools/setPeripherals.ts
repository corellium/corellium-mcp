import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { PeripheralsData } from '@corellium/sdk';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

export function registerSetPeripheralsTool(server: McpServer) {
  server.registerTool(
    'set-peripherals',
    {
      title: 'Set Peripherals',
      description: 'Sets the peripheral configuration for a device.',
      inputSchema: {
        instanceId: z.string(),
        peripherals: z.record(z.unknown()).describe('Peripheral configuration object'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ instanceId, peripherals }: { instanceId: string; peripherals: Record<string, unknown> }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const result = await client.v3.instances.setPeripherals({
          instanceId,
          peripheralsData: peripherals as PeripheralsData,
        });
        return toolSuccess(result);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}

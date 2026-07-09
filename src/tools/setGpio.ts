import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { GpiosState } from '@corellium/sdk';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

export function registerSetGpioTool(server: McpServer) {
  server.registerTool(
    'set-gpio',
    {
      title: 'Set GPIO',
      description: 'Sets GPIO pin values on a device.',
      inputSchema: {
        instanceId: z.string(),
        gpios: z.record(z.number()).describe('Object mapping GPIO pin names to values (e.g. { "1": 1, "2": 0 })'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ instanceId, gpios }: { instanceId: string; gpios: Record<string, number> }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const result = await client.v3.instances.setGpios({
          instanceId,
          gpiosState: gpios as unknown as GpiosState,
        });
        return toolSuccess(result);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}

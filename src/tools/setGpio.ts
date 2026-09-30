import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

// A single named GPIO bank definition, matching the SDK GpioStateDefinition:
// `bitCount` is the number of bits per member, `banks` is an array of banks,
// each an array of bit values.
const gpioStateDefinition = z
  .object({
    bitCount: z.number().describe('Count of bits in members of this bank.'),
    banks: z.array(z.array(z.number())).describe('Bits for each bank of this name, as an array of arrays.'),
  })
  .describe('State of one named GPIO group.');

export function registerSetGpioTool(server: McpServer) {
  server.registerTool(
    'set-gpio',
    {
      title: 'Set GPIO',
      description:
        'Sets GPIO pin values on a device. `gpios` maps a GPIO group name ("led", "button" or "switch") to its state ({ bitCount, banks }). Other group names are not sent. Call get-peripherals first to discover the groups a device exposes.',
      inputSchema: {
        instanceId: z.string(),
        gpios: z
          .record(gpioStateDefinition)
          .describe(
            'Map of GPIO group name ("led", "button" or "switch") → { bitCount, banks }, e.g. { "led": { "bitCount": 1, "banks": [[1]] } }. Other keys are not sent.',
          ),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (
      { instanceId, gpios }: { instanceId: string; gpios: Record<string, { bitCount: number; banks: number[][] }> },
      extra,
    ) => {
      try {
        const client = getClientFromExtra(extra);
        // The SDK names the switch group `_switch` (it serializes it as `switch`), so each
        // supported group is mapped by name. Only these keys are read, so a nested
        // `instanceId` in the GPIO data cannot redirect the request.
        const result = await client.instances.setGpios({
          instanceId,
          led: gpios.led,
          button: gpios.button,
          _switch: gpios.switch,
        });
        return toolSuccess(result);
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

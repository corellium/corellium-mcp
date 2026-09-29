import type { PeripheralsData } from '@corellium/sdk';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

export function registerSetPeripheralsTool(server: McpServer) {
  server.registerTool(
    'set-peripherals',
    {
      title: 'Set Peripherals',
      description: 'Sets the peripheral configuration for a device.',
      inputSchema: {
        instanceId: z.string(),
        peripherals: z
          .record(z.unknown())
          .describe(
            'Peripheral values to set. Supported keys: acceleration, gyroscope, magnetic, orientation (number arrays); temperature, proximity, light, pressure, humidity, gpsLat, gpsLon, gpsAlt, gpsToffs, batteryCapacity (numbers); acOnline, batteryPresent, biometricPass (0 or 1); batteryStatus (charging, discharging, not-charging); batteryHealth (good, overheat, dead, overvolt, failure). Other keys are not sent.',
          ),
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
        // The SDK body sits beside instanceId; the trusted target is spread last so a
        // nested `instanceId` key in the peripheral data cannot redirect the request.
        const result = await client.instances.setPeripherals({ ...(peripherals as PeripheralsData), instanceId });
        return toolSuccess(result);
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

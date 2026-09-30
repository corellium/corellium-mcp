import {
  type PeripheralsData,
  PeripheralsDataAcOnlineEnum,
  PeripheralsDataBatteryHealthEnum,
  PeripheralsDataBatteryPresentEnum,
  PeripheralsDataBatteryStatusEnum,
  PeripheralsDataBiometricPassEnum,
} from '@corellium/sdk';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

// Every field the SDK body supports, each optional so an update can be sparse. Strict,
// so an unknown key is rejected up front instead of being dropped by the serializer.
const peripheralsSchema = z
  .object({
    acceleration: z.array(z.number()).optional(),
    gyroscope: z.array(z.number()).optional(),
    magnetic: z.array(z.number()).optional(),
    orientation: z.array(z.number()).optional(),
    temperature: z.number().optional(),
    proximity: z.number().optional(),
    light: z.number().optional(),
    pressure: z.number().optional(),
    humidity: z.number().optional(),
    gpsLat: z.number().optional(),
    gpsLon: z.number().optional(),
    gpsAlt: z.number().optional(),
    gpsToffs: z.number().optional(),
    acOnline: z.nativeEnum(PeripheralsDataAcOnlineEnum).optional(),
    batteryPresent: z.nativeEnum(PeripheralsDataBatteryPresentEnum).optional(),
    batteryStatus: z.nativeEnum(PeripheralsDataBatteryStatusEnum).optional(),
    batteryHealth: z.nativeEnum(PeripheralsDataBatteryHealthEnum).optional(),
    batteryCapacity: z.number().optional(),
    biometricPass: z.nativeEnum(PeripheralsDataBiometricPassEnum).optional(),
  })
  .strict() satisfies z.ZodType<PeripheralsData>;

export function registerSetPeripheralsTool(server: McpServer) {
  server.registerTool(
    'set-peripherals',
    {
      title: 'Set Peripherals',
      description: 'Sets the peripheral configuration for a device.',
      inputSchema: {
        instanceId: z.string(),
        peripherals: peripheralsSchema.describe(
          'Peripheral values to set; only the keys given are changed. Supported keys: acceleration, gyroscope, magnetic, orientation (number arrays); temperature, proximity, light, pressure, humidity, gpsLat, gpsLon, gpsAlt, gpsToffs, batteryCapacity (numbers); acOnline, batteryPresent, biometricPass (0 or 1); batteryStatus (charging, discharging, not-charging); batteryHealth (good, overheat, dead, overvolt, failure). Any other key is rejected.',
        ),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ instanceId, peripherals }: { instanceId: string; peripherals: PeripheralsData }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        // The SDK body sits beside instanceId; the trusted target is spread last.
        const result = await client.instances.setPeripherals({ ...peripherals, instanceId });
        return toolSuccess(result);
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

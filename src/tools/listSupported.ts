import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

import type { Model, ModelFirmware } from '@corellium/sdk';

// Response caches, keyed by the request argument (device type / device name)
// so different arguments never serve each other's entries.
const CACHE_DURATION_MS = 5 * 60 * 1000; // 5 minutes
const deviceCache = new Map<string, { data: ReturnType<typeof filterSupportedDevices>; at: number }>();
const firmwareCache = new Map<string, { data: ReturnType<typeof mapFirmwaresForDevice>; at: number }>();

type supportedDevicesSchema = z.infer<typeof supportedDevicesSchema>;

const supportedDevicesSchema = z.array(
  z.object({
    name: z.string(),
    description: z.string(),
    flavor: z.string(),
    type: z.string(),
    model: z.string(),
    boardConfig: z.string().optional(),
    platform: z.string().optional(),
    cpid: z.number().optional(),
    bdid: z.number().optional(),
    ipsw: z.string().optional(),
  })
);

export function registerListSupportedDevicesTool(server: McpServer) {
  server.registerTool(
    'list-supported-devices',
    {
      title: 'List Supported Devices',
      description: `
        List all supported devices (without firmware details). Supported categories are: ios, android, or all.
        If no type is provided, all supported devices will be returned.
        If the type is provided, only devices of that type will be returned.
        The output will be a list of devices with the following properties:
        - name: The name of the device
        - description: The description of the device
        - flavor: The flavor of the device
        - type: The type of the device
        - model: The model of the device
        - boardConfig: The board configuration of the device
        - platform: The platform of the device
        - cpid: The cpid of the device
        - bdid: The bdid of the device
        - ipsw: The ipsw of the device
      `,
      inputSchema: {
        type: z.enum(['ios', 'android']).describe('Device category to list: "ios" or "android".'),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ type }: { type: string }, extra) => {
      try {
        const now = Date.now();
        const cached = deviceCache.get(type);
        if (cached && now - cached.at < CACHE_DURATION_MS) {
          return toolSuccess(cached.data);
        }
        const client = getClientFromExtra(extra);
        const models = await client.v3.models.list();
        const devices = filterSupportedDevices(type, models);
        deviceCache.set(type, { data: devices, at: now });
        return toolSuccess(devices);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}

type supportedFirmwaresSchema = z.infer<typeof supportedFirmwaresSchema>;

const supportedFirmwaresSchema = z.array(
  z.object({
    type: z.string(),
    os: z.string(),
    osbuild: z.string(),
    origFwPackageUrl: z.string(),
    filename: z.string(),
    url: z.string(),
    releasedate: z.string(),
    rooted: z.boolean().nullable(),
  })
);

export function registerListSupportedFirmwaresTool(server: McpServer) {
  server.registerTool(
    'list-supported-firmwares',
    {
      title: 'List Supported Firmwares',
      description: `
        List all supported firmwares for a given device (by flavor or model).
        The output will be a list of firmwares with the following properties:
        - type: The type of the device
        - os: The os of the firmware
        - osbuild: The osbuild of the firmware
        - origFwPackageUrl: The origFwPackageUrl of the firmware
        - filename: The filename of the firmware
        - url: The url of the firmware
        - releasedate: The releasedate of the firmware
        - rooted: The rooted of the firmware
      `,
      inputSchema: {
        device: z.string().describe('Device flavor (e.g. "ranchu", "iphone17a") or model (e.g. "iPhone18,4").'),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ device }: { device: string }, extra) => {
      try {
        const now = Date.now();
        const cached = firmwareCache.get(device);
        if (cached && now - cached.at < CACHE_DURATION_MS) {
          return toolSuccess(cached.data);
        }
        const client = getClientFromExtra(extra);
        const models = await client.v3.models.list();
        const matched = models.find((m) => m.flavor === device || m.model === device);
        let firmwaresForDevice: ReturnType<typeof mapFirmwaresForDevice> = [];
        if (matched) {
          const firmwares = await client.v3.models.getSoftware({ model: matched.flavor });
          firmwaresForDevice = mapFirmwaresForDevice(matched, firmwares);
        }
        firmwareCache.set(device, { data: firmwaresForDevice, at: now });
        return toolSuccess(firmwaresForDevice);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}

// Returns device info without firmware details
function filterSupportedDevices(type = 'ios', models: Model[]) {
  return models
    .filter((model) => model.type === type)
    .map((model) => {
      return {
        name: model.description ?? model.flavor,
        description: model.description ?? '',
        flavor: model.flavor,
        type: model.type,
        model: model.model,
        boardConfig: model.boardConfig ?? undefined,
        platform: model.platform ?? undefined,
        cpid: model.cpid ?? undefined,
        bdid: model.bdid ?? undefined,
        ipsw: undefined,
      };
    });
}

// Returns firmware info for a given device
function mapFirmwaresForDevice(device: Model, firmwares: ModelFirmware[]) {
  return firmwares
    .filter((fw) => {
      // Temporary so we don't have to worry about downloading extra firmwares on this domain
      if (device.type === 'ios') {
        return ['22F76', '22F75', '22E252', '22E240', '22E239'].includes(fw.buildId ?? '');
      } else {
        return true;
      }
    })
    .map((firmware) => ({
      type: device.type,
      os: firmware.version,
      osbuild: firmware.buildId,
      origFwPackageUrl: firmware.origUrl,
      filename: firmware.filename,
      url: firmware.url,
      releasedate: firmware.releaseDate,
      rooted: null,
    }));
}

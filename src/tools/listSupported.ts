import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getClientFromExtra, getTenantKey } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

import type { Model, ModelFirmware } from '@corellium/sdk';

// Response caches. Entries are keyed by tenant (token+host hash) AND the request
// argument, so different arguments never serve each other's data and one user's
// cache is never served to another in HTTP multi-user mode.
const CACHE_DURATION_MS = 5 * 60 * 1000; // 5 minutes
const deviceCache = new Map<string, { data: ReturnType<typeof filterSupportedDevices>; at: number }>();
const firmwareCache = new Map<string, { data: ReturnType<typeof mapFirmwaresForDevice>; at: number }>();

// Drop entries older than the TTL so the maps don't grow without bound.
function pruneExpired(cache: Map<string, { at: number }>, now: number): void {
  if (cache.size <= 100) return;
  for (const [key, entry] of cache) {
    if (now - entry.at >= CACHE_DURATION_MS) cache.delete(key);
  }
}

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
        List the supported devices for a category (without firmware details).
        The type argument is required and must be "ios" or "android"; only devices of that type are returned.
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
        const cacheKey = `${getTenantKey(extra)}:${type}`;
        const cached = deviceCache.get(cacheKey);
        if (cached && now - cached.at < CACHE_DURATION_MS) {
          return toolSuccess(cached.data);
        }
        const client = getClientFromExtra(extra);
        const models = await client.models.list();
        const devices = filterSupportedDevices(type, models);
        deviceCache.set(cacheKey, { data: devices, at: now });
        pruneExpired(deviceCache, now);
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
        const cacheKey = `${getTenantKey(extra)}:${device}`;
        const cached = firmwareCache.get(cacheKey);
        if (cached && now - cached.at < CACHE_DURATION_MS) {
          return toolSuccess(cached.data);
        }
        const client = getClientFromExtra(extra);
        const models = await client.models.list();
        const matched = findModel(models, device);
        let firmwaresForDevice: ReturnType<typeof mapFirmwaresForDevice> = [];
        if (matched) {
          // The software endpoint is keyed by the model's `model` field (e.g.
          // "iPhone18,3", or "ranchu" for Android), never the caller's raw
          // argument or the flavor — an iOS flavor like "iphone17" 404s here.
          const firmwares = await client.models.getSoftware({ model: matched.model });
          firmwaresForDevice = mapFirmwaresForDevice(matched, firmwares);
        }
        firmwareCache.set(cacheKey, { data: firmwaresForDevice, at: now });
        pruneExpired(firmwareCache, now);
        return toolSuccess(firmwaresForDevice);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}

// Resolve a device argument (flavor or model) to a single model. A flavor is
// unique, so an exact flavor match is preferred; a model may be shared across
// flavors (e.g. every Android flavor reports model "ranchu"), so it is only a
// fallback when no flavor matches. The caller then queries the software
// endpoint by the matched model's `model` field.
function findModel(models: Model[], device: string): Model | undefined {
  return models.find((m) => m.flavor === device) ?? models.find((m) => m.model === device);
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
  return firmwares.map((firmware) => ({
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

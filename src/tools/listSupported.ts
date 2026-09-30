import type { Model, ModelFirmware } from '@corellium/sdk';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra, getTenantKey } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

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

export function registerListSupportedDevicesTool(server: McpServer) {
  server.registerTool(
    'list-supported-devices',
    {
      title: 'List Supported Devices',
      description: `
        List the device models visible to the caller (without firmware details).
        Omit type to return every model the caller is authorized to see. Pass type to return
        only models whose server-reported type equals it exactly (case-sensitive). Common
        values are "ios" and "android"; the server may report others (e.g. IoT boards), so
        call once without type to discover which values exist.
        An empty list only means no visible model matched; it does not indicate licensing
        or global availability.
        Each device has a name, description, flavor, type and model. Board configuration
        (boardConfig), platform, chip ID (cpid) and board ID (bdid) are included when available.
      `,
      inputSchema: {
        type: z
          .string()
          .optional()
          .describe('Exact server model type to filter by (e.g. "ios", "android"). Omit to list every visible model.'),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ type }: { type?: string }, extra) => {
      try {
        const now = Date.now();
        // Absent type is encoded as null so it never collides with any literal string type.
        const cacheKey = JSON.stringify([getTenantKey(extra), type ?? null]);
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
    },
  );
}

export function registerListSupportedFirmwaresTool(server: McpServer) {
  server.registerTool(
    'list-supported-firmwares',
    {
      title: 'List Supported Firmwares',
      description: `
        List all supported firmwares for a given device (by flavor or model).
        Each firmware in the output has the device type, the firmware's os, osbuild,
        origFwPackageUrl, filename, url and releasedate, and a rooted value.

        rooted is the API's own statement of whether a device created from this firmware
        is rooted. Use it as reported; do not infer rooting from the build name or
        filename, which the API does not guarantee. It is null when the API gives no
        value (for example on iOS, where rooting is not a property of the firmware choice).

        Pass the 'os' and 'osbuild' of your chosen entry to 'create-device'. If you skip
        osbuild, the server picks a default build for the OS.

        A MATRIX assessment requires a rooted or jailbroken device. On Android, filter
        for rooted: true and pass the selected osbuild with 'patches: ["jailbroken"]'
        to 'create-device'; the default build is not guaranteed to be rooted.
        On iOS, use 'patches: ["jailbroken"]' at creation and do not filter out firmware with rooted: null;
        iOS firmware rooting is not a firmware-choice property. A device created without
        the required rooting must be recreated before assessment.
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
    },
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

// Returns device info without firmware details. An undefined type selects every model.
function filterSupportedDevices(type: string | undefined, models: Model[]) {
  return models
    .filter((model) => type === undefined || model.type === type)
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
      };
    });
}

// Returns firmware info for a given device
function mapFirmwaresForDevice(device: Model, firmwares: ModelFirmware[]) {
  return firmwares.map((firmware) => ({
    type: device.type,
    os: firmware.osVersion,
    osbuild: firmware.osBuild,
    origFwPackageUrl: firmware.origUrl,
    filename: firmware.filename,
    url: firmware.url,
    releasedate: firmware.releaseDate,
    // Authoritative only: the decoder maps a wire null or missing value to undefined,
    // which is reported as null ("no value"), never guessed from the build name.
    rooted: firmware.rooted ?? null,
  }));
}

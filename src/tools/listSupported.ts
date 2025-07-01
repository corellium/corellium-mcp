import { z } from "zod";
import axios from 'axios';
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CORELLIUM_API_KEY, CORELLIUM_API_HOST } from '../config';

import type { SupportedDevice, Firmware } from '../models/SupportedDevice';

// Add cache variables
let cachedSupportedDevices: any = null;
let cacheTimestamp: number = 0;
const CACHE_DURATION_MS = 5 * 60 * 1000; // 5 minutes

export function registerListSupportedDevicesTool(server: McpServer) {
  server.registerTool(
    "list-supported-devices",
    {
      title: "List Supported Devices",
      description: "List all supported devices (without firmware details). Supported categories are: apple, android, or all",
      inputSchema: {
        category: z.string(),
      },
    },
    async ({ category }: { category: string }) => {
      const now = Date.now();
      if (cachedSupportedDevices && (now - cacheTimestamp < CACHE_DURATION_MS)) {
        return {
          content: [{ type: "text", text: JSON.stringify(cachedSupportedDevices) }]
        };
      }
      const url = `${CORELLIUM_API_HOST}/api/v1/supported`;
      const response = await axios.get(url, {
        headers: {
          Authorization: `Bearer ${CORELLIUM_API_KEY}`,
        },
      });
      cachedSupportedDevices = await filterSupportedDevices(category, response.data);
      cacheTimestamp = now;
      return {
        content: [{ type: "text", text: JSON.stringify(cachedSupportedDevices) }]
      };
    }
  );
}

export function registerListSupportedFirmwaresTool(server: McpServer) {
  server.registerTool(
    "list-supported-firmwares",
    {
      title: "List Supported Firmwares",
      description: "List all supported firmwares for a given device (by flavor or model)",
      inputSchema: {
        device: z.string(), // flavor or model
      },
    },
    async ({ device }: { device: string }) => {
      const now = Date.now();
      if (!cachedSupportedDevices || (now - cacheTimestamp >= CACHE_DURATION_MS)) {
        const url = `${CORELLIUM_API_HOST}/api/v1/supported`;
        const response = await axios.get(url, {
          headers: {
            Authorization: `Bearer ${CORELLIUM_API_KEY}`,
          },
        });
        cachedSupportedDevices = response.data;
        cacheTimestamp = now;
      }
      const firmwares = await getFirmwaresForDevice(device, cachedSupportedDevices);
      return {
        content: [{ type: "text", text: JSON.stringify(firmwares) }]
      };
    }
  );
}

type SoftwareVersion = {
  os: string;
  osbuild: string;
  origFwPackageUrl: string;
}

// Returns device info without firmware details
async function filterSupportedDevices(category = 'apple', devices: SupportedDevice[]) {
  if (category === 'apple') {
    devices = devices.filter((device: SupportedDevice) => device.type === 'ios');
  } else if (category === 'android') {
    devices = devices.filter((device: SupportedDevice) => device.type === 'android');
  }
  const filteredDevices = devices.map((device: SupportedDevice) => {
    return {
      name: device.name,
      description: device.description,
      flavor: device.flavor,
      type: device.type,
      model: device.model,
      boardConfig: device.boardConfig,
      platform: device.platform,
      cpid: device.cpid,
      bdid: device.bdid,
      ipsw: device.ipsw,
    };
  });
  return filteredDevices;
}

// Returns firmware info for a given device (by flavor or model)
async function getFirmwaresForDevice(deviceIdentifier: string, devices: SupportedDevice[]) {
  const device = devices.find((d: SupportedDevice) => d.flavor === deviceIdentifier || d.model === deviceIdentifier);
  if (!device) return [];
  return (device.firmwares || []).map((firmware: Firmware) => ({
    os: firmware.version,
    osbuild: firmware.buildid,
    origFwPackageUrl: firmware.orig_url,
    filename: firmware.filename,
    url: firmware.url,
    releasedate: firmware.releasedate,
    rooted: firmware.rooted,
  }));
}

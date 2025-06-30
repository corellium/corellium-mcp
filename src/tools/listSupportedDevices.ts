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
      description: "List all supported devices",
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

type SoftwareVersion = {
  os: string;
  osbuild: string;
  origFwPackageUrl: string;
}

// TODO: Need a way to get the firmwares in a seperate step, since there is so much
// data to process with the retruned reesults.
// Prompt:
// 
// list me corellium devices in the apple category.
// Create me an iphone 15 pro.
async function filterSupportedDevices(category = 'apple', devices: SupportedDevice[]) {
  if (category === 'apple') {
    devices = devices.filter((device: SupportedDevice) => device.type === 'ios');
  } else if (category === 'android') {
    devices = devices.filter((device: SupportedDevice) => device.type === 'android');
  }
  const filteredDevices = devices.map((device: SupportedDevice) => {
    let softwareversions: SoftwareVersion[] = [];
    if (device.firmwares.length > 0) {
      device.firmwares.forEach((firmware: Firmware) => {
        if (firmware.version >= '16.0') {
          return;
        }
        softwareversions.push({
          os: firmware.version,
          osbuild: firmware.buildid,
          origFwPackageUrl: firmware.orig_url,
        });
      });
    }
    return {
      name: device.name,
      description: device.description,
      flavor: device.flavor,
      type: device.type,
      versions: softwareversions,
      ipsw: device.ipsw,
    };
  });
  return filteredDevices;
}

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import axios from 'axios';
import { CORELLIUM_API_KEY, CORELLIUM_API_HOST } from '../config';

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
    },
    async () => {
      const now = Date.now();
      if (cachedSupportedDevices && (now - cacheTimestamp < CACHE_DURATION_MS)) {
        return {
          content: [{ type: "text", text: JSON.stringify(filterSupportedDevices(cachedSupportedDevices)) }]
        };
      }
      const url = `${CORELLIUM_API_HOST}/api/v1/supported`;
      const response = await axios.get(url, {
        headers: {
          Authorization: `Bearer ${CORELLIUM_API_KEY}`,
        },
      });
      cachedSupportedDevices = response.data;
      cacheTimestamp = now;
      return {
        content: [{ type: "text", text: JSON.stringify(await filterSupportedDevices(cachedSupportedDevices)) }]
      };
    }
  );
}

async function filterSupportedDevices(devices: any) {
  const filteredDevices = devices.map((device: any) => {
    return {
      name: device.name,
      description: device.description,
      flavor: device.flavor,
      type: device.type,
    };
  });
  return filteredDevices;
}
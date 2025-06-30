import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { corellium } from '../corellium';

export function registerCreateDeviceTool(server: McpServer) {
  server.registerTool(
    "create-device",
    {
      title: "Create Device",
      description: "Create a new device",
      inputSchema: {
        project: z.string(),
        name: z.string(),
        flavor: z.string(),
        os: z.string(),
      },
    },
    async ({ project, name, flavor, os, ipsw_md5 }: { project: string, name: string, flavor: string, os: string }) => {
      const device = await corellium.devices.create({
        project: project,
        name: name,
        flavor: flavor,
        os: os,
        ipsw_md5: ipsw_md5,
      });
      return {
        content: [{ type: "text", text: JSON.stringify(device) }]
      };
    }
  );
} 
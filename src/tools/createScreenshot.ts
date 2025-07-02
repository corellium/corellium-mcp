import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import axios from "axios";
import { CORELLIUM_API_HOST, CORELLIUM_API_KEY } from "../config";

export function registerCreateScreenshotTool(server: McpServer) {
  server.registerTool(
    "create-screenshot",
    {
      title: "Get Instance Screenshot",
      description: `
      Retrieve a screenshot from a Corellium instance.
      
      Detailed prompts for the agent:
      - The instanceId is required and can be found by calling the 'list-instances' tool.
      - The format parameter is required and specifies the image format (e.g., 'png', 'jpg').
      - The scale parameter is optional and allows you to specify the screenshot scale (1:N).
      - Use this tool to programmatically capture the current screen of a device instance.
      - Should take a screenshot of the entire screen in the current state of the device.
      - Example usage: To get a PNG screenshot of instance 'abc-123' at scale 2, set instanceId='abc-123', format='png', scale=2.
      - The response will be the screenshot image as a base64-encoded string.
      - If you need the list of valid formats, refer to the API documentation or use common image formats like 'png' or 'jpg'.`,
      inputSchema: {
        instanceId: z.string().describe("Instance ID (uuid) of the device. Find it using the 'list-instances' tool."),
        format: z.enum(["png", "jpg"]).default("png").describe("Image format for the screenshot. Allowed values: 'png', 'jpg'. Default is 'png'."),
        scale: z.number().int().optional().default(1).describe("Optional screenshot scale (1:N). Default is 1."),
      },
    },
    async ({ instanceId, format, scale }: { instanceId: string, format: "png" | "jpg", scale?: number }) => {
      try {
        const params: Record<string, any> = {};
        if (scale) params.scale = scale;
        const url = `${CORELLIUM_API_HOST}/api/v1/instances/${instanceId}/screenshot.${format}`;
        const response = await axios.get(url, {
          params,
          responseType: "arraybuffer",
          headers: {
            Authorization: `Bearer ${CORELLIUM_API_KEY}`,
          },
        });
        const base64Image = Buffer.from(response.data, "binary").toString("base64");
        const mimeType = format === "jpg" ? "image/jpeg" : "image/png";
        return {
          content: [{ type: "image", data: base64Image, mimeType }],
        };
      } catch (error: any) {
        console.error(error);
        return {
          content: [{ success: false, type: "text", text: JSON.stringify(error.message) }],
        };
      }
    }
  );
}

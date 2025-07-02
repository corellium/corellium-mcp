import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import axios from "axios";
import { CORELLIUM_API_HOST, CORELLIUM_API_KEY } from "../config";

export function registerCreateScreenshotTool(server: McpServer) {
  server.registerTool(
    "create-screenshot",
    {
      title: "Retrieve a screenshot from a Corellium instance",
      description:
        "Captures a screenshot from a Corellium device instance and returns it as a base64-encoded image.",
      inputSchema: {
        instanceId: z
          .string()
          .describe(
            "The UUID of the device instance. Use the 'list-instances' tool to find it."
          ),
        format: z
          .enum(["png", "jpg"])
          .default("png")
          .describe("The desired image format for the screenshot."),
        scale: z
          .number()
          .int()
          .optional()
          .default(1)
          .describe(
            "The scale of the screenshot (e.g., a value of 2 means half size). Defaults to 1 (full size)."
          ),
      },
    },
    async ({
      instanceId,
      format,
      scale,
    }: {
      instanceId: string;
      format: "png" | "jpg";
      scale?: number;
    }) => {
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
          content: [
            { type: "image", data: base64Image, mimeType },
            { type: "text", text: "Screenshot of the device screen." },
          ],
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

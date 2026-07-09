import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { promises as fs } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { randomUUID } from "crypto";
import { V3GetInstanceScreenshotFormatEnum } from "@corellium/sdk";
import { getClientFromExtra } from "../utils/getClientFromExtra";
import { toolError } from "../utils/toolResult";

export function registerCreateScreenshotTool(server: McpServer) {
  server.registerTool(
    "create-screenshot",
    {
      title: "Retrieve a screenshot from a Corellium instance",
      description: `
        Captures a screenshot from a Corellium device instance and saves it to a temporary file, returning the file path.

        - This tool is used to capture a screenshot of the device screen.
        - This tool can be used in coordination with the AI agents OCR capabilities to extract text or bounding boxes from the screenshot.
        `,
      inputSchema: {
        instanceId: z
          .string()
          .describe(
            "The UUID of the device instance. Use the 'list-instances' tool to find it."
          ),
        format: z
          .enum(["png", "jpg"])
          .default("png")
          .describe("The desired image format for the screenshot. Allowed values: 'png', 'jpg'. Default is 'png'."),
        scale: z
          .number()
          .int()
          .optional()
          .default(1)
          .describe(
            "The scale of the screenshot (e.g., a value of 2 means half size). Defaults to 1 (full size)."
          ),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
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
    }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const blob = await client.v3.instances.getScreenshot({
          instanceId,
          format:
            format === "jpg"
              ? V3GetInstanceScreenshotFormatEnum.Jpeg
              : V3GetInstanceScreenshotFormatEnum.Png,
          scale,
        });
        const buffer = Buffer.from(await blob.arrayBuffer());

        // Generate a unique temporary file path
        const tempFileName = `screenshot_${instanceId}_${randomUUID()}.${format}`;
        const tempFilePath = join(tmpdir(), tempFileName);

        // Write the image data to the temporary file
        await fs.writeFile(tempFilePath, buffer);

        const base64Image = buffer.toString("base64");
        const mimeType = format === "jpg" ? "image/jpeg" : "image/png";
        return {
          content: [
            { type: "image" as const, data: base64Image, mimeType },
            { type: "text" as const, text: `Screenshot saved to temporary file: ${tempFilePath}` }
          ],
        };
      } catch (error) {
        return toolError(error);
      }
    }
  );
}

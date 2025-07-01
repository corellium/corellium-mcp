import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import fs from "fs";
import axios from "axios";
import FormData from "form-data";
import { CORELLIUM_API_HOST, CORELLIUM_API_KEY } from "../config";
import { corellium } from "src/corellium";

export function registerCreateImageTool(server: McpServer) {
  server.registerTool(
    "create-image",
    {
      title: "Create Image",
      description: `Create a new image (kernel, ramdisk, etc.) in Corellium.
      Optionally upload a file (e.g. a wordlist for a MATRIX assessment).
      Wordlists must be associated with a device.
      Wordlists are plain text files of type "mast-wordlist".
      Wordlists must be given a name with the name parameter, e.g. "wordlist.txt".
      Wordlists must be given a name without spaces and special characters.
      Must use the full path to the file on the local machine.
      If the instance is required and not specified, then prompt the user for the instance ID.
      Allowed image types are mast-wordlist|fwbinary┃kernel┃devicetree┃ramdisk┃loaderfile┃sepfw┃seprom┃bootrom┃llb┃iboot┃ibootdata┃fwpackage┃partition┃backup.`,
      inputSchema: {
        type: z.string().describe("Image type (required). Allowed image types are `fwbinary`, `kernel`, `devicetree`, `ramdisk`, `loaderfile`, `sepfw`, `seprom`, `bootrom`, `llb`, `iboot`, `ibootdata`, `fwpackage`, `partition`, and `backup`."),
        encoding: z.string().describe("How the file is stored (allowed: plain)"),
        name: z.string().describe("Image name"),
        file: z.string().describe("Local path to the file to upload (optional). Must use the full path to the file on the local machine."),
        encapsulated: z.boolean().optional().default(false).describe("Set to false if the uploaded file is not encapsulated inside an outer zipfile"),
        project: z.string().optional().describe("Project ID"),
        instance: z.string().describe("Instance ID"),
      },
    },
    async ({ type, encoding, name, file, encapsulated, project, instance }: { type: string, encoding: string, name: string, file: string, encapsulated?: boolean, project?: string, instance?: string }) => {
      try {
        const form = new FormData();
        form.append("type", type);
        form.append("encoding", encoding);
        form.append("name", name);
        form.append("encapsulated", String(encapsulated));
        if (project) form.append("project", project);
        if (instance) form.append("instance", instance);
        form.append("file", fs.createReadStream(file));
        const url = `${CORELLIUM_API_HOST}/api/v1/images`;
        const response = await axios.post(url, form, {
          headers: {
            ...form.getHeaders(),
            Authorization: `Bearer ${CORELLIUM_API_KEY}`,
          },
        });
        return {
          content: [{ type: "text", text: JSON.stringify(response.data) }]
        };
      } catch (error: any) {
        console.error(error);
        return {
          content: [{ type: "text", text: JSON.stringify(error.message) }]
        };
      }
    }
  );
}

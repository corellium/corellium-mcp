import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

export function registerCreateDeviceTool(server: McpServer) {
  server.registerTool(
    'create-device',
    {
      title: 'Create Device',
      description: `
      Create a new device.

      # Agent Notes
      - Creating a device is asynchronous. This tool returns as soon as the instance
        record exists; the device is not usable yet. Poll 'get-device-status' until it
        reports "on", and then poll 'get-app-install-status' until it succeeds — a device
        reports "on" well before its in-guest agent accepts traffic, and agent calls made
        in that window fail with 500/502/503/504. Treat those statuses as "not ready yet"
        and retry; do not treat them as the operation failing.
      - Choosing 'osbuild' is a real decision on Android, not a formality. Each Android
        version publishes two builds: "<rev> user" (not rooted) and "<rev> userdebug"
        (rooted). 'list-supported-firmwares' reports this as a "rooted" boolean per entry.
        A MATRIX assessment needs a ROOTED device, so pick a "userdebug" build for any
        device you intend to assess. An unrooted device provisions, boots, and installs
        apps normally, then the assessment fails shortly after monitoring starts with no
        error text pointing at the firmware — so this cannot be diagnosed after the fact.
      - 'patches' is iOS-only terminology (e.g. "jailbroken"). Sending it on an Android
        create is accepted and silently ignored: the device still comes up on whatever
        'osbuild' selected. Do not use it to try to root an Android device.
      - 'cores' and 'ram' are only honored on flavors with dynamic hardware, and only
        within the flavor's own min/max; otherwise the flavor default applies. MATRIX
        needs at least 4 cores, which is above the default for common Android flavors, so
        request cores explicitly for an assessment target.
      `,
      inputSchema: {
        project: z
          .string()
          .describe("The project to create the device in. Get project IDs from 'list-projects'."),
        name: z.string().describe('A name for the device. Use something you can find again.'),
        flavor: z.string().describe("The device flavor, from 'list-supported-devices' (e.g. ranchu, iphone12)."),
        os: z.string().describe("The OS version, from 'list-supported-devices' (e.g. 9.0.0)."),
        osbuild: z
          .string()
          .optional()
          .describe(
            'The OS build, from \'list-supported-firmwares\'. Optional; the default build for the OS is used when omitted. On Android this selects rooting: a "userdebug" build is rooted, a "user" build is not. MATRIX requires a rooted build.',
          ),
        origFwPackageUrl: z
          .string()
          .optional()
          .describe(
            "The firmware package URL, from 'list-supported-firmwares'. Optional; omit to let the server resolve it from flavor/os/osbuild.",
          ),
        cores: z
          .number()
          .int()
          .positive()
          .optional()
          .describe(
            "Virtual CPU cores. Only honored on flavors with dynamic hardware, and clamped to that flavor's min/max; otherwise the flavor default is used. MATRIX assessments require at least 4.",
          ),
        ram: z
          .number()
          .int()
          .positive()
          .optional()
          .describe('Memory in MB. Same dynamic-hardware constraint as cores. Pair 4096 with 4 cores for MATRIX.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (
      {
        project,
        name,
        flavor,
        os,
        osbuild,
        origFwPackageUrl,
        cores,
        ram,
      }: {
        project: string;
        name: string;
        flavor: string;
        os: string;
        osbuild?: string;
        origFwPackageUrl?: string;
        cores?: number;
        ram?: number;
      },
      extra,
    ) => {
      try {
        const client = getClientFromExtra(extra);
        /*
         * cores/ram ride in bootOptions, not as top-level fields: the coordinator reads
         * them from bootOptions and clamps to the flavor's coresMin/coresMax. They are
         * absent from the v3 schema, so the generated SDK type does not admit them and
         * they are attached here rather than being dropped at the type boundary.
         */
        const bootOptions =
          cores === undefined && ram === undefined
            ? undefined
            : { ...(cores === undefined ? {} : { cores }), ...(ram === undefined ? {} : { ram }) };
        const instance = await client.instances.create({
          project,
          name,
          flavor,
          os,
          ...(osbuild === undefined ? {} : { osBuild: osbuild }),
          ...(origFwPackageUrl === undefined ? {} : { fwPackage: origFwPackageUrl }),
          ...(bootOptions === undefined ? {} : { bootOptions }),
        } as Parameters<typeof client.instances.create>[0]);
        return toolSuccess(instance);
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

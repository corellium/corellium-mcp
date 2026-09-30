import type { CreateInstanceBody, InstanceBootOptions } from '@corellium/sdk';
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

      Creating a device is asynchronous. This tool returns as soon as the instance
      record exists; the device is not usable yet. Poll 'get-device-status' until it
      reports "on", and then poll 'get-app-install-status' until it succeeds — a device
      reports "on" well before its in-guest agent accepts traffic, and agent calls made
      in that window fail with 500/502/503/504. Treat those statuses as "not ready yet"
      and retry; do not treat them as the operation failing.

      On Android, select an 'osbuild' that 'list-supported-firmwares' reports as
      rooted: true for an assessment target; do not infer rooting from the build name.
      Pass BOTH that osbuild AND 'patches: ["jailbroken"]'. Despite the iOS-sounding
      name, 'jailbroken' is also what MATRIX's root check reads on Android. Either
      argument alone leaves the Android device unsuitable for assessment.
      On iOS, use 'patches: ["jailbroken"]' at creation and do not filter out firmware with rooted: null;
      iOS firmware rooting is not a firmware-choice property. A top-level 'rooted'
      flag is not a substitute for the jailbreak patch.

      'cores' and 'ram' are only honored on flavors with dynamic hardware, and only
      within the flavor's own min/max; otherwise the flavor default applies. MATRIX
      needs at least 4 cores, which is above the default for common Android flavors, so
      request cores explicitly for an assessment target.
      `,
      inputSchema: {
        project: z.string().describe("The project to create the device in. Get project IDs from 'list-projects'."),
        name: z.string().describe('A name for the device. Use something you can find again.'),
        flavor: z.string().describe("The device flavor, from 'list-supported-devices' (e.g. ranchu, iphone12)."),
        os: z.string().describe("The OS version from the 'os' field of 'list-supported-firmwares' (e.g. 9.0.0)."),
        osbuild: z
          .string()
          .optional()
          .describe(
            'The OS build from list-supported-firmwares. Optional; the default build for the OS is used when omitted. For an Android MATRIX target, select an entry reported as rooted: true and also pass patches: ["jailbroken"]. On iOS, a null firmware rooted value does not disqualify the build; use the jailbreak patch at creation.',
          ),
        origFwPackageUrl: z
          .string()
          .optional()
          .describe(
            "The firmware package URL, from 'list-supported-firmwares'. Optional; omit to let the server resolve it from flavor/os/osbuild.",
          ),
        patches: z
          .array(z.string())
          .optional()
          .describe(
            'Patches to apply, e.g. ["jailbroken"]. The jailbreak patch is required for a MATRIX target on both Android and iOS. Android additionally requires a firmware reported as rooted: true; iOS firmware may report rooted: null.',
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
        patches,
        cores,
        ram,
      }: {
        project: string;
        name: string;
        flavor: string;
        os: string;
        osbuild?: string;
        origFwPackageUrl?: string;
        patches?: string[];
        cores?: number;
        ram?: number;
      },
      extra,
    ) => {
      try {
        const client = getClientFromExtra(extra);
        // cores/ram ride in bootOptions, not as top-level fields: the coordinator reads
        // them from bootOptions and clamps to the flavor's coresMin/coresMax.
        const bootOptions: InstanceBootOptions | undefined =
          cores === undefined && ram === undefined
            ? undefined
            : { ...(cores === undefined ? {} : { cores }), ...(ram === undefined ? {} : { ram }) };
        const body: CreateInstanceBody = {
          projectId: project,
          name,
          flavor,
          osVersion: os,
          ...(osbuild === undefined ? {} : { osBuild: osbuild }),
          ...(origFwPackageUrl === undefined ? {} : { fwPackage: origFwPackageUrl }),
          ...(patches === undefined || patches.length === 0 ? {} : { patches }),
          ...(bootOptions === undefined ? {} : { bootOptions }),
        };
        const instance = await client.instances.create(body);
        return toolSuccess(instance);
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

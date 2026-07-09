import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { InstanceInputRequest } from '@corellium/sdk';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolSuccess, toolError } from '../utils/toolResult';

export function registerSendInputTool(server: McpServer) {
  server.registerTool(
    'send-input',
    {
      title: 'Send Input',
      description: 'Send input events to a device (touch, keyboard, or button events).',
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device to send input to.'),
        events: z.array(z.record(z.unknown())).describe('Array of input events. Each event can be a touch event ({buttons:["finger"], position:[[x,y]], wait:0}), keyboard event ({text:"hello"}), or button event ({buttons:["homeButton"]}).'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ instanceId, events }: { instanceId: string; events: Record<string, unknown>[] }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        const result = await client.v3.instances.sendInput({
          instanceId,
          instanceInputRequest: events as unknown as InstanceInputRequest[],
        });
        return toolSuccess(result);
      } catch (error) {
        return toolError(error);
      }
    }
  );
}

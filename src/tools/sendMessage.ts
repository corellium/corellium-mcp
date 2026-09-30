import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

export function registerSendMessageTool(server: McpServer) {
  server.registerTool(
    'send-message',
    {
      title: 'Send Message',
      description:
        'Send an SMS text message to a device. The message appears to come from the given source phone number.',
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device to send a message to.'),
        number: z.string().describe('Source phone number the message appears to come from.'),
        text: z.string().describe('The message text to send to the device.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ instanceId, number, text }: { instanceId: string; number: string; text: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        await client.instances.injectMessage({ instanceId, messageBody: { number, message: text } });
        return toolSuccess({ success: true });
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

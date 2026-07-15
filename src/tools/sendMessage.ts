import type { MessageBody } from '@corellium/sdk';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

export function registerSendMessageTool(server: McpServer) {
  server.registerTool(
    'send-message',
    {
      title: 'Send Message',
      description: 'Send a text message to a device.',
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device to send a message to.'),
        text: z.string().describe('The message text to send to the device.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ instanceId, text }: { instanceId: string; text: string }, extra) => {
      try {
        const client = getClientFromExtra(extra);
        await client.instances.injectMessage({
          instanceId,
          messageBody: { message: text } as MessageBody,
        });
        return toolSuccess({ success: true });
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

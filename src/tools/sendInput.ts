import type { InstanceInputBody } from '@corellium/sdk';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getClientFromExtra } from '../utils/getClientFromExtra';
import { toolError, toolSuccess } from '../utils/toolResult';

export function registerSendInputTool(server: McpServer) {
  server.registerTool(
    'send-input',
    {
      title: 'Send Input',
      description: `Send input events to a device: touches, hardware buttons, or typed text. Events are applied in order, and each one is one of three kinds.

      A position/button event has an optional 'position' (an array of per-finger [x, y] points), 'buttons', 'normalized' and 'wait'. Set 'buttons' to ["finger"] to press, to [] to release everything, or omit it to leave the press state unchanged. A curve event drags or swipes from 'start' to 'end'; it needs all of 'start', 'end', 'startButtons' and 'duration', and may add 'bezierPoints', 'endButtons', 'normalized' and 'wait'. A text event has 'text' and an optional 'keyDuration' in milliseconds per key.

      With 'normalized' set to true, coordinates use a 0 to 10000 scale on each axis (not 0 to 1), which survives a resolution change but not a layout change. Coordinates are sent exactly as given.

      Events consume real time. 'wait' is the number of milliseconds to pause before that event runs. 'duration' is how many milliseconds a curve event takes, and it applies only to a complete curve event. A position/button event has no duration, so it cannot hold a press by itself: a tap is a press event followed by a release event, and a 'wait' on the release sets how long the finger stays down. A press with no release leaves the finger down. Budget at least the sum of all waits and curve durations before expecting the sequence to finish; the response 'eta' is the expected time to complete in milliseconds.

      This tool requires the in-guest agent; see 'get-app-install-status' for readiness. It is also how a MATRIX assessment gets findings: between 'start-assessment-monitoring' and 'stop-assessment-monitoring', drive the flows you want assessed (log in, navigate, submit). Monitoring an idle app yields an empty report.
      `,
      inputSchema: {
        instanceId: z.string().describe('The instance ID of the device to send input to.'),
        events: z
          .array(z.record(z.unknown()))
          .describe(
            'Array of input events, applied in order. A tap is a press then a release: [{"buttons":["finger"],"position":[[5000,5000]],"normalized":true},{"buttons":[],"position":[[5000,5000]],"normalized":true,"wait":100}]. A swipe is one complete curve event: {"start":[[5000,8000]],"end":[[5000,2000]],"startButtons":["finger"],"endButtons":[],"duration":300,"normalized":true}. A hardware button is pressed with {"buttons":["homeButton"]} and released with {"buttons":[],"wait":100}. Text is typed with {"text":"hello"}. "wait" is milliseconds before the event; "duration" belongs only to a curve event.',
          ),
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
        const result = await client.instances.sendInput({
          instanceId,
          instanceInputBody: events as unknown as InstanceInputBody[],
        });
        return toolSuccess(result);
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

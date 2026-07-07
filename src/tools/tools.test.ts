import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ResponseError } from '@corellium/sdk';

// Capture registered tool handlers by name instead of standing up a real MCP server.
type ToolHandler = (args: Record<string, unknown>, extra: unknown) => Promise<{
  content: Array<{ type: string; text?: string }>;
  isError?: boolean;
}>;

const registered = new Map<string, ToolHandler>();
const fakeServer = {
  registerTool: (name: string, _meta: unknown, handler: ToolHandler) => {
    registered.set(name, handler);
  },
} as never;

// Mock the client factory: every tool receives this deep mock instead of a real SDK client.
const sdkCall = vi.fn();
function leafProxy(path: string[]): unknown {
  return new Proxy(() => {}, {
    get: (_t, prop: string) => leafProxy([...path, prop]),
    apply: (_t, _this, args) => sdkCall(path.join('.'), ...args),
  });
}
vi.mock('../utils/getClientFromExtra', () => ({
  getClientFromExtra: () => leafProxy(['client']),
  getConfigFromExtra: () => ({}),
}));

import { registerGetDeviceTool } from './getDevice';
import { registerStartDeviceTool } from './startDevice';
import { registerListProjectsTool } from './listProjects';
import { registerListSnapshotsTool } from './listSnapshots';
import { registerDeleteSnapshotTool } from './deleteSnapshot';
import { registerCreateAssessmentTool } from './createAssessment';
import { registerListAssessmentsTool } from './listAssessments';

beforeEach(() => {
  registered.clear();
  sdkCall.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

interface Case {
  register: (server: never) => void;
  tool: string;
  args: Record<string, unknown>;
  expectedMethod: string;
  expectedParams?: Record<string, unknown>;
  resolves: unknown;
}

// Representative sample across domains: instances, projects, snapshots.
const cases: Case[] = [
  {
    register: registerGetDeviceTool,
    tool: 'get-device',
    args: { instanceId: 'i-1' },
    expectedMethod: 'client.v3.instances.get',
    expectedParams: { instanceId: 'i-1' },
    resolves: { id: 'i-1', state: 'on' },
  },
  {
    register: registerStartDeviceTool,
    tool: 'start-device',
    args: { instanceId: 'i-2' },
    expectedMethod: 'client.v3.instances.start',
    expectedParams: { instanceId: 'i-2' },
    resolves: undefined,
  },
  {
    register: registerListProjectsTool,
    tool: 'list-projects',
    args: {},
    expectedMethod: 'client.v3.projects.list',
    resolves: [{ id: 'p-1' }],
  },
  {
    register: registerListSnapshotsTool,
    tool: 'list-snapshots',
    args: { instanceId: 'i-3' },
    expectedMethod: 'client.v3.snapshots.list',
    expectedParams: { instanceId: 'i-3' },
    resolves: [{ id: 's-1', name: 'clean' }],
  },
  {
    register: registerDeleteSnapshotTool,
    tool: 'delete-snapshot',
    args: { instanceId: 'i-4', snapshotId: 's-2' },
    expectedMethod: 'client.v3.snapshots.delete',
    expectedParams: { instanceId: 'i-4', snapshotId: 's-2' },
    resolves: undefined,
  },
  {
    register: registerCreateAssessmentTool,
    tool: 'create-assessment',
    args: { instanceId: 'i-5', bundleId: 'com.example.app' },
    expectedMethod: 'client.v1.matrix.assessments.create',
    expectedParams: {
      instanceId: 'i-5',
      createAssessmentInput: { instanceId: 'i-5', bundleId: 'com.example.app' },
    },
    resolves: { id: 'a-1', status: 'new' },
  },
  {
    register: registerListAssessmentsTool,
    tool: 'list-assessments',
    args: { instanceId: 'i-6' },
    expectedMethod: 'client.v1.matrix.assessments.list',
    expectedParams: { instanceId: 'i-6', targetInstanceId: 'i-6' },
    resolves: { results: [], total: 0 },
  },
];

describe.each(cases)('$tool', ({ register, tool, args, expectedMethod, expectedParams, resolves }) => {
  it(`calls ${expectedMethod} and returns success content`, async () => {
    sdkCall.mockResolvedValueOnce(resolves);
    register(fakeServer);
    const handler = registered.get(tool);
    expect(handler).toBeDefined();

    const result = await handler!(args, {});

    expect(sdkCall).toHaveBeenCalledTimes(1);
    const [method, params] = sdkCall.mock.calls[0];
    expect(method).toBe(expectedMethod);
    if (expectedParams) {
      expect(params).toMatchObject(expectedParams);
    }
    expect(result.isError).toBeUndefined();
    expect(result.content[0].type).toBe('text');
  });

  it('maps API failures to isError content', async () => {
    sdkCall.mockRejectedValueOnce(
      new ResponseError(new Response('{"error":"denied"}', { status: 403, statusText: 'Forbidden' })),
    );
    register(fakeServer);
    const handler = registered.get(tool);

    const result = await handler!(args, {});

    expect(result.isError).toBe(true);
    const payload = JSON.parse(result.content[0].text!);
    expect(payload.status).toBe(403);
  });
});

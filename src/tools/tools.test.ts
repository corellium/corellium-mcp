import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  AssessmentFormat,
  Configuration,
  CorelliumClient,
  FetchError,
  type ModelFirmware,
  ResponseError,
} from '@corellium/sdk';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

// Capture registered tool handlers by name instead of standing up a real MCP server.
type ToolHandler = (
  args: Record<string, unknown>,
  extra: unknown,
) => Promise<{
  content: Array<{ type: string; text?: string }>;
  isError?: boolean;
}>;

const registered = new Map<string, ToolHandler>();
const registeredMeta = new Map<string, Record<string, unknown>>();
const fakeServer = {
  registerTool: (name: string, meta: Record<string, unknown>, handler: ToolHandler) => {
    registered.set(name, handler);
    registeredMeta.set(name, meta);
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
// HTTP mode is simulated per-test via the mocked isHttpRequest below.
let httpMode = false;
vi.mock('../utils/getClientFromExtra', () => ({
  getClientFromExtra: () => leafProxy(['client']),
  getConfigFromExtra: () => ({}),
  getTenantKey: () => 'test-tenant',
  isHttpRequest: () => httpMode,
}));

// New-tool coverage (one representative per area added in the v3 SDK migration)
import { registerStartContainerAppTool } from './agentContainers';
import { registerRunFridaTool } from './agentFrida';
import { registerInstallOpenGappsTool, registerShutdownDeviceTool } from './agentSystem';
import { registerCreateAssessmentTool } from './createAssessment';
import { registerCreateDeviceTool } from './createDevice';
import { registerCreateImageTool } from './createImage';
import { registerDeleteDeviceTool } from './deleteDevice';
import { registerDeleteSnapshotTool } from './deleteSnapshot';
import { registerDownloadMatrixTestResultsTool } from './downloadMatrixTestResults';
import { registerDownloadPcapTool } from './downloadPcap';
import { registerGetDeviceTool } from './getDevice';
import { registerGetDeviceStatusTool } from './getDeviceStatus';
import { registerCreateHookTool } from './hooks';
import { registerDeleteImageTool, registerInstallFirmwareTool, registerListImagesTool } from './imagesExtra';
import { registerInstallProfileTool } from './installProfile';
import {
  registerAttachInterfaceTool,
  registerClearPanicsTool,
  registerDetachInterfaceTool,
  registerMediaPlayTool,
  registerMediaStopTool,
  registerRestoreBackupTool,
  registerSetDeviceStateTool,
  registerStartNetdumpTool,
  registerStopNetdumpTool,
  registerUpgradeDeviceTool,
} from './instancesExtra';
import {
  registerCreateInterconnectTool,
  registerListInterconnectsTool,
  registerUpdateInterconnectTool,
} from './interconnects';
import { registerListAppsTool } from './listApps';
import { registerListAssessmentsTool } from './listAssessments';
import { registerListDevicesTool } from './listDevices';
import { registerListProjectsTool } from './listProjects';
import { registerListSnapshotsTool } from './listSnapshots';
import { registerListSupportedDevicesTool, registerListSupportedFirmwaresTool } from './listSupported';
import { registerGetAssessmentTool } from './matrixAssessments';
import { registerCreateProjectKeyTool, registerPatchProjectSettingsTool } from './projectsExtra';
import { registerClearRamDumpTool, registerPreauthorizeRamDumpTool, registerStartRamDumpTool } from './ramDump';
import { registerRotateDeviceTool } from './rotateDevice';
import { registerRunAppTool } from './runApp';
import { registerSendInputTool } from './sendInput';
import { registerSendMessageTool } from './sendMessage';
import { registerSetGpioTool } from './setGpio';
import { registerSetPeripheralsTool } from './setPeripherals';
import { registerDeleteSnapshotPermissionsTool, registerShareSnapshotTool } from './snapshotsExtra';
import { registerStartAssessmentMonitoringTool } from './startAssessmentMonitoring';
import { registerStartDeviceTool } from './startDevice';
import { registerUnlockDeviceTool } from './unlockDevice';
import { registerUploadFileTool } from './uploadFile';

beforeEach(() => {
  registered.clear();
  registeredMeta.clear();
  sdkCall.mockReset();
  httpMode = false;
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

// Couple fixtures to the SDK's own method signatures: the client proxy above is untyped,
// so without this an SDK upgrade that renames a request field or turns a result into
// `void` would keep passing against invented shapes.
type SdkMethod = (...args: never[]) => Promise<unknown>;
type SdkRequest<M extends SdkMethod> = Parameters<M>[0];
type SdkResult<M extends SdkMethod> = Awaited<ReturnType<M>>;
type Sdk = CorelliumClient;

async function callTool(register: (server: never) => void, tool: string, args: Record<string, unknown>) {
  register(fakeServer);
  const handler = registered.get(tool);
  if (!handler) throw new Error(`Missing handler for ${tool}`);
  return handler(args, {});
}

// Replays a captured SDK request through the real generated client with a local fake
// fetch (never the network), so assertions see the serialized wire request rather than
// the mock's arguments. A response body makes the fake answer JSON; otherwise 204.
async function sendThroughSdk(send: (client: Sdk) => Promise<unknown>, responseBody?: unknown) {
  const fetchApi = vi.fn<typeof fetch>(async () =>
    responseBody === undefined
      ? new Response(null, { status: 204 })
      : new Response(JSON.stringify(responseBody), { status: 200, headers: { 'Content-Type': 'application/json' } }),
  );
  await send(new CorelliumClient(new Configuration({ basePath: 'http://sdk.invalid/api', fetchApi })));
  expect(fetchApi).toHaveBeenCalledTimes(1);
  const [input, init] = fetchApi.mock.calls[0];
  return {
    url: new URL(String(input)),
    method: init?.method,
    body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
  };
}

const interconnectFixture = {
  id: 'ic-1',
  name: 'ic',
  type: 'hub',
  projectId: 'p-1',
  protocol: 'eth',
  status: 'detached',
  instanceCount: 1,
  interfaces: [{ deviceId: 'd-1', interfaceId: 'if-1' }],
  createdAt: new Date('2026-09-29T00:00:00.000Z'),
  updatedAt: new Date('2026-09-29T00:00:00.000Z'),
} satisfies SdkResult<Sdk['interconnects']['create']>;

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
    expectedMethod: 'client.instances.get',
    expectedParams: { instanceId: 'i-1' },
    resolves: { id: 'i-1', state: 'on' },
  },
  {
    register: registerStartDeviceTool,
    tool: 'start-device',
    args: { instanceId: 'i-2' },
    expectedMethod: 'client.instances.start',
    expectedParams: { instanceId: 'i-2' },
    resolves: undefined,
  },
  {
    register: registerListProjectsTool,
    tool: 'list-projects',
    args: {},
    expectedMethod: 'client.projects.list',
    resolves: [{ id: 'p-1' }],
  },
  {
    register: registerListSnapshotsTool,
    tool: 'list-snapshots',
    args: { instanceId: 'i-3' },
    expectedMethod: 'client.snapshots.list',
    expectedParams: { instanceId: 'i-3' },
    resolves: [{ id: 's-1', name: 'clean' }],
  },
  {
    register: registerDeleteSnapshotTool,
    tool: 'delete-snapshot',
    args: { instanceId: 'i-4', snapshotId: 's-2' },
    expectedMethod: 'client.snapshots.delete',
    expectedParams: { instanceId: 'i-4', snapshotId: 's-2' },
    resolves: undefined,
  },
  {
    register: registerCreateAssessmentTool,
    tool: 'create-assessment',
    args: { instanceId: 'i-5', bundleId: 'com.example.app' },
    expectedMethod: 'client.matrix.assessments.create',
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
    expectedMethod: 'client.matrix.assessments.list',
    expectedParams: { instanceId: 'i-6', targetInstanceId: 'i-6' },
    resolves: { results: [], total: 0 },
  },
  {
    register: registerListDevicesTool,
    tool: 'list-devices',
    args: { limit: 10, offset: 20 },
    expectedMethod: 'client.instances.list',
    expectedParams: { limit: 10, offset: 20 },
    resolves: { results: [], count: 0, total: 0 },
  },
  {
    register: registerSetGpioTool,
    tool: 'set-gpio',
    args: { instanceId: 'i-7', gpios: { led: { bitCount: 1, banks: [[1]] } } },
    expectedMethod: 'client.instances.setGpios',
    expectedParams: { instanceId: 'i-7', led: { bitCount: 1, banks: [[1]] } },
    resolves: { led: { bitCount: 1, banks: [[1]] } },
  },
  {
    register: registerCreateHookTool,
    tool: 'create-hook',
    args: { instanceId: 'i-h', label: 'l', address: '0x1000', patch: 'AAAA', patchType: 'csmfcc' },
    expectedMethod: 'client.hooks.create',
    expectedParams: { instanceId: 'i-h', label: 'l', address: '0x1000', patch: 'AAAA', patchType: 'csmfcc' },
    resolves: { id: 'hook-1' },
  },
  {
    register: registerCreateInterconnectTool,
    tool: 'create-interconnect',
    args: {
      name: 'ic',
      protocol: 'eth',
      project: 'p-1',
      type: 'hub',
      interfaces: [{ deviceId: 'd-1', interfaceId: 'if-1' }],
    },
    expectedMethod: 'client.interconnects.create',
    expectedParams: {
      name: 'ic',
      protocol: 'eth',
      projectId: 'p-1',
      type: 'hub',
      interfaces: [{ deviceId: 'd-1', interfaceId: 'if-1' }],
    } satisfies SdkRequest<Sdk['interconnects']['create']>,
    resolves: interconnectFixture,
  },
  {
    register: registerRunFridaTool,
    tool: 'run-frida',
    args: { instanceId: 'i-f', targetPid: '123', targetName: 'proc' },
    expectedMethod: 'client.agent.frida.run',
    expectedParams: { instanceId: 'i-f', targetPid: '123', targetName: 'proc' },
    resolves: { ok: true },
  },
  {
    register: registerStartContainerAppTool,
    tool: 'start-container-app',
    args: { instanceId: 'i-c', containerId: '1', packageName: 'com.example', activityName: '.Main' },
    expectedMethod: 'client.agent.containers.startApp',
    expectedParams: { instanceId: 'i-c', containerId: '1', packageName: 'com.example', activityName: '.Main' },
    resolves: undefined,
  },
  {
    register: registerShutdownDeviceTool,
    tool: 'shutdown-device',
    args: { instanceId: 'i-s' },
    expectedMethod: 'client.agent.system.shutdown',
    expectedParams: { instanceId: 'i-s' },
    resolves: undefined,
  },
  {
    register: registerGetAssessmentTool,
    tool: 'get-assessment',
    args: { instanceId: 'i-a', assessmentId: 'a-1' },
    expectedMethod: 'client.matrix.assessments.get',
    expectedParams: { instanceId: 'i-a', assessmentId: 'a-1' },
    resolves: { id: 'a-1', status: 'new' },
  },
  {
    register: registerShareSnapshotTool,
    tool: 'share-snapshot',
    args: { snapshotId: 's-1', sharingType: 'publicLink' },
    expectedMethod: 'client.snapshots.share',
    expectedParams: { snapshotId: 's-1', sharingType: 'publicLink' },
    resolves: { sharingType: 'publicLink' },
  },
  {
    register: registerDeleteImageTool,
    tool: 'delete-image',
    args: { imageId: 'img-1' },
    expectedMethod: 'client.images.delete',
    expectedParams: { imageId: 'img-1' },
    resolves: undefined,
  },
  {
    register: registerCreateProjectKeyTool,
    tool: 'create-project-key',
    args: { projectId: 'p-1', kind: 'ssh', key: 'ssh-ed25519 AAAA' },
    expectedMethod: 'client.projects.keys.create',
    expectedParams: { projectId: 'p-1', kind: 'ssh', key: 'ssh-ed25519 AAAA' },
    resolves: { id: 'k-1' },
  },
];

describe.each(cases)('$tool', ({ register, tool, args, expectedMethod, expectedParams, resolves }) => {
  it(`calls ${expectedMethod} and returns success content`, async () => {
    sdkCall.mockResolvedValueOnce(resolves);
    register(fakeServer);
    const handler = registered.get(tool);
    expect(handler).toBeDefined();
    if (!handler) throw new Error(`Missing handler for ${tool}`);

    const result = await handler(args, {});

    expect(sdkCall).toHaveBeenCalledTimes(1);
    const [method, params] = sdkCall.mock.calls[0];
    expect(method).toBe(expectedMethod);
    if (expectedParams) {
      expect(params).toMatchObject(expectedParams);
    }
    expect(result.isError).toBeUndefined();
    expect(result.content).toHaveLength(1);
    expect(result.content[0].type).toBe('text');
    expect(typeof result.content[0].text).toBe('string');
    expect(() => JSON.parse(result.content[0].text ?? '')).not.toThrow();
  });

  it('maps API failures to isError content', async () => {
    sdkCall.mockRejectedValueOnce(
      new ResponseError(new Response('{"error":"denied"}', { status: 403, statusText: 'Forbidden' })),
    );
    register(fakeServer);
    const handler = registered.get(tool);
    expect(handler).toBeDefined();
    if (!handler) throw new Error(`Missing handler for ${tool}`);

    const result = await handler(args, {});

    expect(sdkCall).toHaveBeenCalledTimes(1);
    expect(result.isError).toBe(true);
    const payload = JSON.parse(result.content[0].text ?? '');
    expect(payload.status).toBe(403);
    expect(payload.details).toEqual({ error: 'denied' });
  });
});

// Direct void forwarders: the SDK resolves `undefined` once the API accepts the request
// (HTTP 202/204). Each must answer with the literal acknowledgement — no invented dump ID,
// URL, size or completion, and never isError. `resolves` is typed against the SDK method
// so a fixture cannot invent a response body the SDK never returns.
interface VoidCase {
  register: (server: never) => void;
  tool: string;
  args: Record<string, unknown>;
  expectedMethod: string;
  expectedParams: Record<string, unknown>;
  resolves: undefined;
}

const voidCases: VoidCase[] = [
  {
    register: registerStartRamDumpTool,
    tool: 'start-ram-dump',
    args: { instanceId: 'i-r' },
    expectedMethod: 'client.ramDump.start',
    expectedParams: { instanceId: 'i-r' } satisfies SdkRequest<Sdk['ramDump']['start']>,
    resolves: undefined satisfies SdkResult<Sdk['ramDump']['start']>,
  },
  {
    register: registerAttachInterfaceTool,
    tool: 'attach-interface',
    args: { instanceId: 'i-n', interfaceId: 'if-1', interconnectId: 'ic-1' },
    expectedMethod: 'client.instances.attachInterface',
    expectedParams: { instanceId: 'i-n', interfaceId: 'if-1', interconnectId: 'ic-1' } satisfies SdkRequest<
      Sdk['instances']['attachInterface']
    >,
    resolves: undefined satisfies SdkResult<Sdk['instances']['attachInterface']>,
  },
  {
    register: registerDetachInterfaceTool,
    tool: 'detach-interface',
    args: { instanceId: 'i-n', interfaceId: 'if-1', interconnectId: 'ic-1' },
    expectedMethod: 'client.instances.detachInterface',
    expectedParams: { instanceId: 'i-n', interfaceId: 'if-1', interconnectId: 'ic-1' } satisfies SdkRequest<
      Sdk['instances']['detachInterface']
    >,
    resolves: undefined satisfies SdkResult<Sdk['instances']['detachInterface']>,
  },
  {
    register: registerClearPanicsTool,
    tool: 'clear-panics',
    args: { instanceId: 'i-p' },
    expectedMethod: 'client.instances.clearPanics',
    expectedParams: { instanceId: 'i-p' } satisfies SdkRequest<Sdk['instances']['clearPanics']>,
    resolves: undefined satisfies SdkResult<Sdk['instances']['clearPanics']>,
  },
  {
    register: registerMediaPlayTool,
    tool: 'media-play',
    args: { instanceId: 'i-m', imageId: 'img-1' },
    expectedMethod: 'client.instances.mediaPlay',
    expectedParams: { instanceId: 'i-m', mediaPlayBody: { imageId: 'img-1' } } satisfies SdkRequest<
      Sdk['instances']['mediaPlay']
    >,
    resolves: undefined satisfies SdkResult<Sdk['instances']['mediaPlay']>,
  },
  {
    register: registerMediaStopTool,
    tool: 'media-stop',
    args: { instanceId: 'i-m' },
    expectedMethod: 'client.instances.mediaStop',
    expectedParams: { instanceId: 'i-m' } satisfies SdkRequest<Sdk['instances']['mediaStop']>,
    resolves: undefined satisfies SdkResult<Sdk['instances']['mediaStop']>,
  },
  {
    register: registerRestoreBackupTool,
    tool: 'restore-backup',
    args: { instanceId: 'i-b', password: 'test-only' },
    expectedMethod: 'client.instances.restoreBackup',
    expectedParams: { instanceId: 'i-b', password: 'test-only' } satisfies SdkRequest<
      Sdk['instances']['restoreBackup']
    >,
    resolves: undefined satisfies SdkResult<Sdk['instances']['restoreBackup']>,
  },
  {
    register: registerSetDeviceStateTool,
    tool: 'set-device-state',
    args: { instanceId: 'i-s', state: 'on' },
    expectedMethod: 'client.instances.setState',
    expectedParams: { instanceId: 'i-s', state: 'on' } satisfies SdkRequest<Sdk['instances']['setState']>,
    resolves: undefined satisfies SdkResult<Sdk['instances']['setState']>,
  },
  {
    register: registerStartNetdumpTool,
    tool: 'start-netdump',
    args: { instanceId: 'i-n', protocols: ['tcp'] },
    expectedMethod: 'client.instances.startNetdump',
    expectedParams: { instanceId: 'i-n', protocols: ['tcp'] } satisfies SdkRequest<Sdk['instances']['startNetdump']>,
    resolves: undefined satisfies SdkResult<Sdk['instances']['startNetdump']>,
  },
  {
    register: registerStopNetdumpTool,
    tool: 'stop-netdump',
    args: { instanceId: 'i-n' },
    expectedMethod: 'client.instances.stopNetdump',
    expectedParams: { instanceId: 'i-n' } satisfies SdkRequest<Sdk['instances']['stopNetdump']>,
    resolves: undefined satisfies SdkResult<Sdk['instances']['stopNetdump']>,
  },
  {
    register: registerPatchProjectSettingsTool,
    tool: 'patch-project-settings',
    args: { projectId: 'p-1', internetAccess: false },
    expectedMethod: 'client.projects.patchSettings',
    expectedParams: { projectId: 'p-1', internetAccess: false } satisfies SdkRequest<Sdk['projects']['patchSettings']>,
    resolves: undefined satisfies SdkResult<Sdk['projects']['patchSettings']>,
  },
];

describe.each(voidCases)(
  '$tool (void SDK result)',
  ({ register, tool, args, expectedMethod, expectedParams, resolves }) => {
    it('acknowledges the accepted request once without inventing a result', async () => {
      sdkCall.mockResolvedValueOnce(resolves);

      const result = await callTool(register, tool, args);

      expect(sdkCall).toHaveBeenCalledTimes(1);
      expect(sdkCall).toHaveBeenCalledWith(expectedMethod, expectedParams);
      expect(result.isError).toBeUndefined();
      expect(result.content).toEqual([{ type: 'text', text: '{"success":true}' }]);
    });

    it('reports an HTTP rejection with its status and body, not success', async () => {
      sdkCall.mockRejectedValueOnce(
        new ResponseError(new Response('{"error":"denied"}', { status: 403, statusText: 'Forbidden' })),
      );

      const result = await callTool(register, tool, args);

      expect(sdkCall).toHaveBeenCalledTimes(1);
      expect(result.isError).toBe(true);
      expect(JSON.parse(result.content[0].text ?? '')).toEqual({
        error: 'HTTP 403 Forbidden',
        status: 403,
        details: { error: 'denied' },
      });
    });

    it('reports a network failure once, without retrying', async () => {
      sdkCall.mockRejectedValueOnce(new FetchError(new Error('connect ECONNREFUSED 127.0.0.1:443'), 'fetch failed'));

      const result = await callTool(register, tool, args);

      expect(sdkCall).toHaveBeenCalledTimes(1);
      expect(result.isError).toBe(true);
      expect(JSON.parse(result.content[0].text ?? '').error).toContain('ECONNREFUSED');
    });
  },
);

describe('acknowledgements that were already explicit, and data-bearing results', () => {
  it.each([
    {
      register: registerClearRamDumpTool,
      tool: 'clear-ram-dump',
      args: { instanceId: 'i-r' },
      expectedMethod: 'client.ramDump.clear',
      expectedParams: { instanceId: 'i-r' } satisfies SdkRequest<Sdk['ramDump']['clear']>,
      resolves: undefined satisfies SdkResult<Sdk['ramDump']['clear']>,
      returns: { success: true, message: 'RAM dump cleared successfully' },
    },
    {
      register: registerDeleteSnapshotPermissionsTool,
      tool: 'delete-snapshot-permissions',
      args: { snapshotId: 's-1', members: ['u-1'] },
      expectedMethod: 'client.snapshots.deletePermissions',
      expectedParams: { snapshotId: 's-1', members: ['u-1'] } satisfies SdkRequest<
        Sdk['snapshots']['deletePermissions']
      >,
      resolves: undefined satisfies SdkResult<Sdk['snapshots']['deletePermissions']>,
      returns: { success: true, message: 'Snapshot permissions deleted successfully' },
    },
    {
      register: registerPreauthorizeRamDumpTool,
      tool: 'preauthorize-ram-dump',
      args: { instanceId: 'i-r' },
      expectedMethod: 'client.ramDump.preauthorize',
      expectedParams: { instanceId: 'i-r' } satisfies SdkRequest<Sdk['ramDump']['preauthorize']>,
      resolves: { token: 't-1' } satisfies SdkResult<Sdk['ramDump']['preauthorize']>,
      returns: { token: 't-1' },
    },
  ])('$tool', async ({ register, tool, args, expectedMethod, expectedParams, resolves, returns }) => {
    sdkCall.mockResolvedValueOnce(resolves);

    const result = await callTool(register, tool, args);

    expect(sdkCall).toHaveBeenCalledTimes(1);
    expect(sdkCall).toHaveBeenCalledWith(expectedMethod, expectedParams);
    expect(result.isError).toBeUndefined();
    expect(result.content).toHaveLength(1);
    expect(JSON.parse(result.content[0].text ?? '')).toEqual(returns);
  });

  it('start-ram-dump describes acceptance, not completion or a progress probe', () => {
    registerStartRamDumpTool(fakeServer);
    const description = String(registeredMeta.get('start-ram-dump')?.description);
    expect(description).toContain('the request was accepted');
    expect(description).toContain('does not mean the dump has finished or is ready to download');
    expect(description).toContain('Do not call this again to check progress');
  });
});

describe('tool annotations', () => {
  it('marks list tools read-only', () => {
    registerListDevicesTool(fakeServer);
    const annotations = registeredMeta.get('list-devices')?.annotations as Record<string, unknown>;
    expect(annotations).toMatchObject({ readOnlyHint: true, openWorldHint: false });
  });

  it('marks delete tools destructive', () => {
    registerDeleteDeviceTool(fakeServer);
    const annotations = registeredMeta.get('delete-device')?.annotations as Record<string, unknown>;
    expect(annotations).toMatchObject({ readOnlyHint: false, destructiveHint: true, openWorldHint: false });
  });

  it('marks install-opengapps as not open-world and keeps its verification inputs', () => {
    registerInstallOpenGappsTool(fakeServer);
    const meta = registeredMeta.get('install-opengapps');
    expect(meta?.annotations).toEqual({
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    });
    expect(Object.keys(meta?.inputSchema as Record<string, unknown>)).toEqual([
      'instanceId',
      'url',
      'hash',
      'fingerprint',
    ]);
  });
});

// Regression: list-supported-firmwares must resolve the argument by flavor
// first, then query the software endpoint by the matched model's `model` field.
// (An Android flavor and its model are both "ranchu"; an iOS flavor "iphone17"
// maps to model "iPhone18,3", and the software endpoint 404s on the flavor.)
describe('list-supported-firmwares device resolution', () => {
  it('resolves an iOS flavor and queries software by the model field', async () => {
    sdkCall.mockResolvedValueOnce([
      { flavor: 'iphone17', model: 'iPhone18,3', type: 'ios' },
      { flavor: 'iphone17a', model: 'iPhone18,4', type: 'ios' },
    ]);
    sdkCall.mockResolvedValueOnce([
      { osVersion: '18.0', osBuild: 'b1', origUrl: 'u', filename: 'f', url: 'u', releaseDate: null },
    ] satisfies ModelFirmware[]);

    registerListSupportedFirmwaresTool(fakeServer);
    const handler = registered.get('list-supported-firmwares');
    expect(handler).toBeDefined();
    if (!handler) throw new Error('Missing list-supported-firmwares handler');
    const result = await handler({ device: 'iphone17' }, {});

    expect(result.isError).toBeUndefined();
    const getSoftwareCall = sdkCall.mock.calls.find(([m]) => m === 'client.models.getSoftware');
    expect(getSoftwareCall).toBeDefined();
    // Must query by the matched model ("iPhone18,3"), not the flavor.
    expect(getSoftwareCall?.[1]).toEqual({ model: 'iPhone18,3' });
  });

  it('resolves an Android flavor whose model is shared across flavors', async () => {
    sdkCall.mockResolvedValueOnce([
      { flavor: 'google-nexus-4', model: 'ranchu', type: 'android' },
      { flavor: 'ranchu', model: 'ranchu', type: 'android' },
    ]);
    sdkCall.mockResolvedValueOnce([
      { osVersion: '14.0.0', osBuild: 'r75', origUrl: 'u', filename: 'f', url: 'u', releaseDate: null },
    ] satisfies ModelFirmware[]);

    registerListSupportedFirmwaresTool(fakeServer);
    const handler = registered.get('list-supported-firmwares');
    expect(handler).toBeDefined();
    if (!handler) throw new Error('Missing list-supported-firmwares handler');
    const result = await handler({ device: 'ranchu' }, {});

    expect(result.isError).toBeUndefined();
    const getSoftwareCall = sdkCall.mock.calls.find(([m]) => m === 'client.models.getSoftware');
    expect(getSoftwareCall?.[1]).toEqual({ model: 'ranchu' });
  });

  it('derives rooted per Android build when the SDK omits it', async () => {
    // Without a rooted value the two builds each Android version publishes look alike,
    // and a caller choosing blind gets an unrooted device on which a MATRIX assessment
    // fails after monitoring starts, with nothing naming the cause.
    sdkCall.mockResolvedValueOnce([{ flavor: 'google-pixel-3', model: 'ranchu', type: 'android' }]);
    sdkCall.mockResolvedValueOnce([
      { osVersion: '10.0.0', osBuild: 'r47 user', filename: 'ranchu-10.0.0-r47-user.coreimg' },
      { osVersion: '10.0.0', osBuild: 'r47 userdebug', filename: 'ranchu-10.0.0-r47-userdebug.coreimg' },
    ] satisfies ModelFirmware[]);

    registerListSupportedFirmwaresTool(fakeServer);
    const handler = registered.get('list-supported-firmwares');
    if (!handler) throw new Error('Missing list-supported-firmwares handler');
    // A flavor distinct from the other tests': responses are cached per tenant+device.
    const result = await handler({ device: 'google-pixel-3' }, {});

    const firmwares = JSON.parse(result.content[0].text ?? '');
    expect(firmwares.map((f: { osbuild: string; rooted: boolean | null }) => [f.osbuild, f.rooted])).toEqual([
      ['r47 user', false],
      ['r47 userdebug', true],
    ]);
  });

  it('lets an explicit SDK rooted value win over the userdebug guess', async () => {
    sdkCall.mockResolvedValueOnce([{ flavor: 'google-pixel-4', model: 'ranchu', type: 'android' }]);
    sdkCall.mockResolvedValueOnce([
      {
        osVersion: '10.0.0',
        osBuild: 'r47-userdebug',
        filename: 'ranchu-10.0.0-r47-userdebug.coreimg',
        rooted: false,
      },
      { osVersion: '10.0.0', osBuild: 'r47-user', filename: 'ranchu-10.0.0-r47-user.coreimg', rooted: true },
      { osVersion: '10.0.0', osBuild: 'r48-userdebug', filename: 'ranchu-10.0.0-r48-userdebug.coreimg', rooted: null },
    ] satisfies ModelFirmware[]);

    const result = await callTool(registerListSupportedFirmwaresTool, 'list-supported-firmwares', {
      device: 'google-pixel-4',
    });

    const firmwares = JSON.parse(result.content[0].text ?? '');
    expect(firmwares[0]).toMatchObject({ os: '10.0.0', osbuild: 'r47-userdebug', rooted: false });
    expect(firmwares.map((f: { rooted: boolean | null }) => f.rooted)).toEqual([false, true, null]);
  });

  it('reports rooted as null on iOS rather than asserting false', async () => {
    // Matches what the API returns for iOS. `false` would claim "this build is not
    // rooted", a different and unsupported claim from "rooting does not apply here".
    sdkCall.mockResolvedValueOnce([{ flavor: 'iphone12', model: 'iPhone13,2', type: 'ios' }]);
    sdkCall.mockResolvedValueOnce([
      { osVersion: '18.0', osBuild: '22A3354', filename: 'iPhone13,2_18.0.ipsw' },
    ] satisfies ModelFirmware[]);

    registerListSupportedFirmwaresTool(fakeServer);
    const handler = registered.get('list-supported-firmwares');
    if (!handler) throw new Error('Missing list-supported-firmwares handler');
    const result = await handler({ device: 'iphone12' }, {});

    const firmwares = JSON.parse(result.content[0].text ?? '');
    expect(firmwares[0].rooted).toBeNull();
  });

  it('returns iOS firmwares without a hardcoded build-id allowlist', async () => {
    sdkCall.mockResolvedValueOnce([{ flavor: 'iphone17a', model: 'iPhone18,4', type: 'ios' }]);
    sdkCall.mockResolvedValueOnce([
      { osVersion: '18.0', osBuild: 'ZZZZZ', origUrl: 'u', filename: 'f', url: 'u', releaseDate: null },
    ] satisfies ModelFirmware[]);

    registerListSupportedFirmwaresTool(fakeServer);
    const handler = registered.get('list-supported-firmwares');
    expect(handler).toBeDefined();
    if (!handler) throw new Error('Missing list-supported-firmwares handler');
    const result = await handler({ device: 'iphone17a' }, {});

    const firmwares = JSON.parse(result.content[0].text ?? '');
    expect(firmwares).toHaveLength(1); // not filtered out by an allowlist
    expect(firmwares[0].osbuild).toBe('ZZZZZ');
  });
});

// Local-filesystem tools are a remote read/write primitive over HTTP; they must
// refuse to run when the request arrived over the HTTP transport.
describe('filesystem tools gated in HTTP mode', () => {
  const fsTools: Array<[string, (s: never) => void, Record<string, unknown>]> = [
    ['download-pcap', registerDownloadPcapTool, { instanceId: 'i-1', outputPath: '/tmp/x.pcap' }],
    ['upload-file', registerUploadFileTool, { instanceId: 'i-1', devicePath: '/tmp/a', localPath: '/tmp/b' }],
    ['install-profile', registerInstallProfileTool, { instanceId: 'i-1', profilePath: '/tmp/p.mobileconfig' }],
  ];

  it.each(fsTools)('%s returns isError over HTTP and never calls the SDK', async (tool, register, args) => {
    httpMode = true;
    register(fakeServer);
    const handler = registered.get(tool);
    expect(handler).toBeDefined();
    if (!handler) throw new Error(`Missing handler for ${tool}`);
    const result = await handler(args, { authInfo: { token: 't' } });

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('stdio');
    expect(sdkCall).not.toHaveBeenCalled();
  });
});

describe('create-device rooting and dynamic-hardware fields', () => {
  // `patches` must reach POST /v3/instances as a space-delimited string and cores/ram
  // inside bootOptions. Proven necessary by A/B on a live tenant, read from MAST's own
  // stack trace: a "userdebug" osbuild with NO patches failed the root check at
  // mast.mjs:197 ("Device is non-rooted"); adding "jailbroken" passed it and execution
  // reached mast.mjs:205. These assertions replay the request through the generated
  // serializer so neither a type-driven cleanup nor an SDK upgrade can quietly drop them.
  it('maps project/os to projectId/osVersion and keeps patches and cores/ram on the wire', async () => {
    const created = { id: 'i-new', state: 'creating' } satisfies SdkResult<Sdk['instances']['create']>;
    sdkCall.mockResolvedValueOnce(created);

    const result = await callTool(registerCreateDeviceTool, 'create-device', {
      project: 'p-1',
      name: 'demo',
      flavor: 'ranchu',
      os: '11.0.0',
      osbuild: 'r25 userdebug',
      patches: ['jailbroken'],
      cores: 4,
      ram: 4096,
    });

    expect(result.isError).toBeUndefined();
    expect(JSON.parse(result.content[0].text ?? '')).toEqual(created);
    expect(sdkCall).toHaveBeenCalledTimes(1);
    const [method, request] = sdkCall.mock.calls[0];
    expect(method).toBe('client.instances.create');
    const expectedWire = {
      projectId: 'p-1',
      name: 'demo',
      flavor: 'ranchu',
      osVersion: '11.0.0',
      osBuild: 'r25 userdebug',
      // A string, not the array the v3 schema declares: the coordinator parses it with
      // split(' '), so an array yields a device with no patches.
      patches: 'jailbroken',
      bootOptions: { cores: 4, ram: 4096 },
    };
    expect(request).toEqual(expectedWire);

    const wire = await sendThroughSdk((client) => client.instances.create(request), created);
    expect(wire.method).toBe('POST');
    expect(wire.url.pathname).toBe('/api/v3/instances');
    expect(wire.body).toEqual(expectedWire);
  });

  it('omits patches and bootOptions entirely when not requested', async () => {
    sdkCall.mockResolvedValueOnce({ id: 'i2', state: 'creating' });

    registerCreateDeviceTool(fakeServer);
    const handler = registered.get('create-device');
    if (!handler) throw new Error('Missing create-device handler');
    await handler({ project: 'p1', name: 'plain', flavor: 'ranchu', os: '11.0.0', patches: [] }, {});

    const createCall = sdkCall.mock.calls.find(([m]) => m === 'client.instances.create');
    // Absent, not an empty value: an explicit undefined or "" would serialize and could
    // override a server-side default.
    expect(createCall?.[1]).not.toHaveProperty('patches');
    expect(createCall?.[1]).not.toHaveProperty('bootOptions');
  });
});

// @corellium/sdk 1.0.0-dev.366 renamed and restructured several request bodies. The MCP
// inputs keep their names; these checks pin the mapping onto the SDK's fields and, where
// a field could be lost in serialization, replay the request through the generated client.
describe('latest SDK request mapping', () => {
  it('media-play sends a URL source as mediaPlayBody.url', async () => {
    sdkCall.mockResolvedValueOnce(undefined satisfies SdkResult<Sdk['instances']['mediaPlay']>);

    const result = await callTool(registerMediaPlayTool, 'media-play', {
      instanceId: 'i-m',
      url: 'https://example.invalid/media',
    });

    expect(result.content).toEqual([{ type: 'text', text: '{"success":true}' }]);
    expect(sdkCall).toHaveBeenCalledTimes(1);
    const [method, request] = sdkCall.mock.calls[0];
    expect(method).toBe('client.instances.mediaPlay');
    expect(request).toEqual({ instanceId: 'i-m', mediaPlayBody: { url: 'https://example.invalid/media' } });
    const wire = await sendThroughSdk((client) => client.instances.mediaPlay(request));
    expect(wire.url.pathname).toBe('/api/v3/instances/i-m/media/play');
    expect(wire.body).toEqual({ url: 'https://example.invalid/media' });
  });

  it.each([
    ['both an imageId and a url', { instanceId: 'i-m', imageId: 'img-1', url: 'https://example.invalid/media' }],
    ['neither an imageId nor a url', { instanceId: 'i-m' }],
  ])('media-play rejects %s before calling the SDK', async (_label, args) => {
    const result = await callTool(registerMediaPlayTool, 'media-play', args);

    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0].text ?? '').error).toContain('exactly one media source');
    expect(sdkCall).not.toHaveBeenCalled();
  });

  it.each([
    [0, 1, 'portrait'],
    [1, 3, 'landscape-left'],
    [2, 2, 'portrait upside-down'],
    [3, 4, 'landscape-right'],
  ])('rotate-device maps MCP orientation %i to SDK orientation %i (%s)', async (mcp, sdk) => {
    sdkCall.mockResolvedValueOnce(undefined satisfies SdkResult<Sdk['instances']['rotate']>);

    const result = await callTool(registerRotateDeviceTool, 'rotate-device', { instanceId: 'i-o', orientation: mcp });

    expect(result.isError).toBeUndefined();
    expect(sdkCall).toHaveBeenCalledTimes(1);
    const [method, request] = sdkCall.mock.calls[0];
    expect(method).toBe('client.instances.rotate');
    expect(request).toEqual({ instanceId: 'i-o', orientation: sdk });
    const wire = await sendThroughSdk((client) => client.instances.rotate(request));
    expect(wire.body).toEqual({ orientation: sdk });
  });

  it('set-peripherals flattens the data beside the trusted instanceId', async () => {
    const applied = { temperature: 25 } satisfies SdkResult<Sdk['instances']['setPeripherals']>;
    sdkCall.mockResolvedValueOnce(applied);

    const result = await callTool(registerSetPeripheralsTool, 'set-peripherals', {
      instanceId: 'i-p',
      peripherals: { temperature: 25, instanceId: 'wrong-target' },
    });

    expect(JSON.parse(result.content[0].text ?? '')).toEqual(applied);
    expect(sdkCall).toHaveBeenCalledTimes(1);
    const [method, request] = sdkCall.mock.calls[0];
    expect(method).toBe('client.instances.setPeripherals');
    expect(request).toEqual({ instanceId: 'i-p', temperature: 25 });
    const wire = await sendThroughSdk((client) => client.instances.setPeripherals(request), applied);
    expect(wire.url.pathname).toBe('/api/v3/instances/i-p/peripherals');
    expect(wire.body).toEqual({ temperature: 25 });
  });

  it('create-interconnect sends projectId and the eth protocol and returns the SDK interconnect', async () => {
    sdkCall.mockResolvedValueOnce(interconnectFixture);

    const result = await callTool(registerCreateInterconnectTool, 'create-interconnect', {
      name: 'ic',
      protocol: 'eth',
      project: 'p-1',
      type: 'hub',
      interfaces: [{ deviceId: 'd-1', interfaceId: 'if-1' }],
    });

    expect(JSON.parse(result.content[0].text ?? '')).toEqual(JSON.parse(JSON.stringify(interconnectFixture)));
    const [, request] = sdkCall.mock.calls[0];
    const wire = await sendThroughSdk((client) => client.interconnects.create(request), interconnectFixture);
    expect(wire.body).toEqual({
      name: 'ic',
      type: 'hub',
      interfaces: [{ deviceId: 'd-1', interfaceId: 'if-1' }],
      projectId: 'p-1',
      protocol: 'eth',
    });
  });

  it('list-images filters by projectId', async () => {
    const page = { results: [], count: 0, total: 0, limit: 10, offset: 0, hasMore: false } satisfies SdkResult<
      Sdk['images']['list']
    >;
    sdkCall.mockResolvedValueOnce(page);

    await callTool(registerListImagesTool, 'list-images', { project: 'p-1', limit: 10 });

    const [method, request] = sdkCall.mock.calls[0];
    expect(method).toBe('client.images.list');
    expect(request).toEqual({ projectId: 'p-1', limit: 10 });
    const wire = await sendThroughSdk((client) => client.images.list(request), page);
    expect(Object.fromEntries(wire.url.searchParams)).toEqual({ projectId: 'p-1', limit: '10' });
  });

  it('list-interconnects filters by projectId and keeps the comma-separated protocol filter', async () => {
    const page = { results: [], count: 0, total: 0, limit: 10, offset: 0, hasMore: false } satisfies SdkResult<
      Sdk['interconnects']['list']
    >;
    sdkCall.mockResolvedValueOnce(page);

    await callTool(registerListInterconnectsTool, 'list-interconnects', { project: 'p-1', protocol: 'eth,uart' });

    const [method, request] = sdkCall.mock.calls[0];
    expect(method).toBe('client.interconnects.list');
    expect(request).toEqual({ projectId: 'p-1', protocol: 'eth,uart' });
    const wire = await sendThroughSdk((client) => client.interconnects.list(request), page);
    expect(Object.fromEntries(wire.url.searchParams)).toEqual({ projectId: 'p-1', protocol: 'eth,uart' });
  });

  it('update-interconnect sends projectId and protocol without the removed id/status fields', async () => {
    sdkCall.mockResolvedValueOnce(interconnectFixture);

    await callTool(registerUpdateInterconnectTool, 'update-interconnect', {
      interconnectId: 'ic-1',
      name: 'ic',
      interfaces: [{ deviceId: 'd-1', interfaceId: 'if-1' }],
      project: 'p-1',
      protocol: 'uart',
    });

    const [method, request] = sdkCall.mock.calls[0];
    expect(method).toBe('client.interconnects.update');
    expect(request).toEqual({
      interconnectId: 'ic-1',
      name: 'ic',
      interfaces: [{ deviceId: 'd-1', interfaceId: 'if-1' }],
      projectId: 'p-1',
      protocol: 'uart',
    });
    const wire = await sendThroughSdk((client) => client.interconnects.update(request), interconnectFixture);
    expect(wire.url.pathname).toBe('/api/v3/interconnects/ic-1');
    expect(wire.body).toEqual({
      name: 'ic',
      interfaces: [{ deviceId: 'd-1', interfaceId: 'if-1' }],
      projectId: 'p-1',
      protocol: 'uart',
    });
  });

  it('create-image sends projectId/instanceId and uploads the local file bytes', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'corellium-mcp-test-'));
    const file = path.join(dir, 'words.txt');
    fs.writeFileSync(file, 'alpha\nbeta\n');
    const image = { id: 'img-1', status: 'uploading', name: 'words', type: 'mast-wordlist' } satisfies SdkResult<
      Sdk['images']['create']
    >;
    sdkCall.mockResolvedValueOnce(image);
    sdkCall.mockResolvedValueOnce({ ...image, status: 'ready' } satisfies SdkResult<Sdk['images']['uploadData']>);

    try {
      const result = await callTool(registerCreateImageTool, 'create-image', {
        type: 'mast-wordlist',
        encoding: 'plain',
        name: 'words',
        file,
        encapsulated: false,
        project: 'p-1',
        instance: 'i-1',
      });

      expect(result.isError).toBeUndefined();
      expect(sdkCall).toHaveBeenCalledTimes(2);
      const [[createMethod, createRequest], [uploadMethod, uploadRequest]] = sdkCall.mock.calls;
      expect(createMethod).toBe('client.images.create');
      expect(createRequest).toEqual({
        type: 'mast-wordlist',
        encoding: 'plain',
        name: 'words',
        encapsulated: false,
        projectId: 'p-1',
        instanceId: 'i-1',
      });
      const wire = await sendThroughSdk((client) => client.images.create(createRequest), image);
      expect(wire.body).toEqual(createRequest);
      expect(uploadMethod).toBe('client.images.uploadData');
      expect(uploadRequest.imageId).toBe('img-1');
      expect(await (uploadRequest.file as Blob).text()).toBe('alpha\nbeta\n');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('upgrade-device maps os to osVersion and returns the SDK upgrade response', async () => {
    const upgrading = { id: 'i-u', state: 'updating' } satisfies SdkResult<Sdk['instances']['upgrade']>;
    sdkCall.mockResolvedValueOnce(upgrading);

    const result = await callTool(registerUpgradeDeviceTool, 'upgrade-device', {
      instanceId: 'i-u',
      os: '18.0',
      osBuild: 'build-1',
    });

    expect(JSON.parse(result.content[0].text ?? '')).toEqual(upgrading);
    const [method, request] = sdkCall.mock.calls[0];
    expect(method).toBe('client.instances.upgrade');
    expect(request).toEqual({ instanceId: 'i-u', osVersion: '18.0', osBuild: 'build-1' });
    const wire = await sendThroughSdk((client) => client.instances.upgrade(request), upgrading);
    expect(wire.body).toEqual({ osVersion: '18.0', osBuild: 'build-1' });
  });

  it('no longer advertises inputs the SDK removed', () => {
    registerInstallFirmwareTool(fakeServer);
    registerUpgradeDeviceTool(fakeServer);
    registerUpdateInterconnectTool(fakeServer);
    const inputs = (tool: string) => Object.keys(registeredMeta.get(tool)?.inputSchema as Record<string, unknown>);

    expect(inputs('install-firmware')).toEqual(['imageId']);
    expect(inputs('upgrade-device')).not.toContain('imageId');
    expect(inputs('update-interconnect')).not.toContain('id');
    expect(inputs('update-interconnect')).not.toContain('status');
  });

  it('download-matrix-test-results requests JSON and skips the disk write over HTTP', async () => {
    httpMode = true;
    const writeFile = vi.spyOn(fs, 'writeFileSync');
    // Declared `string`, but the generated client returns parsed JSON for a JSON response.
    const report = { assessment: 'a-1', findings: [{ id: 'f-1' }] };
    sdkCall.mockResolvedValueOnce(report);

    try {
      const result = await callTool(registerDownloadMatrixTestResultsTool, 'download-matrix-test-results', {
        instanceId: 'i-a',
        assessmentId: 'a-1',
      });

      expect(sdkCall).toHaveBeenCalledWith('client.matrix.assessments.downloadReport', {
        instanceId: 'i-a',
        assessmentId: 'a-1',
        format: AssessmentFormat.Json,
      } satisfies SdkRequest<Sdk['matrix']['assessments']['downloadReport']>);
      expect(JSON.parse(result.content[0].text ?? '')).toEqual(report);
      expect(writeFile).not.toHaveBeenCalled();
    } finally {
      writeFile.mockRestore();
    }
  });
});

describe('send-message SMS body', () => {
  const args = { instanceId: 'i-sms', number: '+15551234567', text: 'hello' };

  it('sends the source number and text as the SDK SMS body and acknowledges', async () => {
    sdkCall.mockResolvedValueOnce(undefined satisfies SdkResult<Sdk['instances']['injectMessage']>);

    const result = await callTool(registerSendMessageTool, 'send-message', args);

    expect(result.isError).toBeUndefined();
    expect(result.content).toEqual([{ type: 'text', text: '{"success":true}' }]);
    expect(sdkCall).toHaveBeenCalledTimes(1);
    const [method, request] = sdkCall.mock.calls[0];
    expect(method).toBe('client.instances.injectMessage');
    expect(request).toEqual({
      instanceId: 'i-sms',
      messageBody: { number: '+15551234567', message: 'hello' },
    } satisfies SdkRequest<Sdk['instances']['injectMessage']>);
    const wire = await sendThroughSdk((client) => client.instances.injectMessage(request));
    expect(wire.method).toBe('POST');
    expect(wire.url.pathname).toBe('/api/v3/instances/i-sms/message');
    expect(wire.body).toEqual({ number: '+15551234567', message: 'hello' });
  });

  it('reports an API rejection with its status and body, not success', async () => {
    sdkCall.mockRejectedValueOnce(
      new ResponseError(new Response('{"error":"denied"}', { status: 403, statusText: 'Forbidden' })),
    );

    const result = await callTool(registerSendMessageTool, 'send-message', args);

    expect(sdkCall).toHaveBeenCalledTimes(1);
    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0].text ?? '')).toEqual({
      error: 'HTTP 403 Forbidden',
      status: 403,
      details: { error: 'denied' },
    });
  });

  it('advertises number as a required source phone number beside text', () => {
    registerSendMessageTool(fakeServer);
    const shape = registeredMeta.get('send-message')?.inputSchema as z.ZodRawShape;
    expect(Object.keys(shape)).toEqual(['instanceId', 'number', 'text']);
    expect(shape.number.description).toMatch(/source phone number/i);

    const schema = z.object(shape);
    const missing = schema.safeParse({ instanceId: 'i-sms', text: 'hello' });
    expect(missing.success).toBe(false);
    expect(missing.error?.issues.map((issue) => issue.path)).toEqual([['number']]);
    expect(schema.safeParse(args).success).toBe(true);
  });
});

describe('set-gpio group mapping', () => {
  it('sends the public switch group as the wire switch field', async () => {
    const sw = { bitCount: 1, banks: [[1]] };
    const state = { _switch: sw } satisfies SdkResult<Sdk['instances']['setGpios']>;
    sdkCall.mockResolvedValueOnce(state);

    const result = await callTool(registerSetGpioTool, 'set-gpio', { instanceId: 'i-g', gpios: { switch: sw } });

    expect(result.isError).toBeUndefined();
    expect(JSON.parse(result.content[0].text ?? '')).toEqual(state);
    expect(sdkCall).toHaveBeenCalledTimes(1);
    const [method, request] = sdkCall.mock.calls[0];
    expect(method).toBe('client.instances.setGpios');
    expect(request).toEqual({ instanceId: 'i-g', _switch: sw } satisfies SdkRequest<Sdk['instances']['setGpios']>);
    const wire = await sendThroughSdk((client) => client.instances.setGpios(request), { switch: sw });
    expect(wire.method).toBe('PUT');
    expect(wire.url.pathname).toBe('/api/v3/instances/i-g/gpios');
    expect(wire.body).toEqual({ switch: sw });
  });

  it('maps led, button and switch together and ignores a nested instanceId', async () => {
    const led = { bitCount: 1, banks: [[1]] };
    const button = { bitCount: 2, banks: [[0, 1]] };
    const sw = { bitCount: 1, banks: [[0], [1]] };
    const state = { led, button, _switch: sw } satisfies SdkResult<Sdk['instances']['setGpios']>;
    sdkCall.mockResolvedValueOnce(state);

    const result = await callTool(registerSetGpioTool, 'set-gpio', {
      instanceId: 'i-g',
      gpios: { led, button, switch: sw, instanceId: 'wrong-target' },
    });

    expect(JSON.parse(result.content[0].text ?? '')).toEqual(state);
    const [, request] = sdkCall.mock.calls[0];
    expect(request).toEqual({ instanceId: 'i-g', led, button, _switch: sw } satisfies SdkRequest<
      Sdk['instances']['setGpios']
    >);
    const wire = await sendThroughSdk((client) => client.instances.setGpios(request), { led, button, switch: sw });
    expect(wire.url.pathname).toBe('/api/v3/instances/i-g/gpios');
    expect(wire.body).toEqual({ led, button, switch: sw });
  });
});

describe('send-input events', () => {
  type InputEvents = SdkRequest<Sdk['instances']['sendInput']>['instanceInputBody'];

  async function sendEvents(events: InputEvents, eta: SdkResult<Sdk['instances']['sendInput']>) {
    sdkCall.mockResolvedValueOnce(eta);

    const result = await callTool(registerSendInputTool, 'send-input', { instanceId: 'i-in', events });

    expect(result.isError).toBeUndefined();
    expect(JSON.parse(result.content[0].text ?? '')).toEqual(eta);
    expect(sdkCall).toHaveBeenCalledTimes(1);
    const [method, request] = sdkCall.mock.calls[0];
    expect(method).toBe('client.instances.sendInput');
    expect(request).toEqual({ instanceId: 'i-in', instanceInputBody: events });
    const wire = await sendThroughSdk((client) => client.instances.sendInput(request), eta);
    expect(wire.method).toBe('POST');
    expect(wire.url.pathname).toBe('/api/v3/instances/i-in/input');
    return wire.body;
  }

  it('sends a normalized press and a delayed release with positions and waits unchanged', async () => {
    const events: InputEvents = [
      { position: [[5000, 5000]], buttons: ['finger'], normalized: true, wait: 0 },
      { buttons: [], wait: 250 },
    ];

    const body = await sendEvents(events, { eta: 250 });
    expect(body).toStrictEqual(events);
    expect(body.some((event: Record<string, unknown>) => 'duration' in event)).toBe(false);
  });

  it('sends a complete curve event with its wait and duration', async () => {
    const events: InputEvents = [
      {
        start: [[1000, 1000]],
        end: [[9000, 9000]],
        startButtons: ['finger'],
        endButtons: [],
        normalized: true,
        wait: 10,
        duration: 200,
      },
    ];

    expect(await sendEvents(events, { eta: 210 })).toStrictEqual(events);
  });
});

describe('tool descriptions are plain prose', () => {
  const described: Array<[string, (server: never) => void]> = [
    ['create-device', registerCreateDeviceTool],
    ['get-device-status', registerGetDeviceStatusTool],
    ['list-apps', registerListAppsTool],
    ['list-supported-devices', registerListSupportedDevicesTool],
    ['list-supported-firmwares', registerListSupportedFirmwaresTool],
    ['run-app', registerRunAppTool],
    ['send-input', registerSendInputTool],
    ['start-assessment-monitoring', registerStartAssessmentMonitoringTool],
    ['unlock-device', registerUnlockDeviceTool],
    ['upload-file', registerUploadFileTool],
    ['create-assessment', registerCreateAssessmentTool],
  ];
  const descriptionOf = (tool: string, register: (server: never) => void) => {
    register(fakeServer);
    return String(registeredMeta.get(tool)?.description);
  };

  it.each(described)('%s has no headings or bullet lists', (tool, register) => {
    const description = descriptionOf(tool, register);
    expect(description).not.toMatch(/^\s*#/m);
    expect(description).not.toMatch(/^\s*[-*•] /m);
  });

  it('keeps the readiness, rooting and MATRIX cross-references', () => {
    expect(descriptionOf('create-device', registerCreateDeviceTool)).toContain('patches: ["jailbroken"]');
    expect(descriptionOf('create-device', registerCreateDeviceTool)).toContain("'get-app-install-status'");
    expect(descriptionOf('list-supported-firmwares', registerListSupportedFirmwaresTool)).toContain(
      'Filter for rooted: true',
    );
    expect(descriptionOf('create-assessment', registerCreateAssessmentTool)).toContain("'run-matrix-test'");
    expect(descriptionOf('start-assessment-monitoring', registerStartAssessmentMonitoringTool)).toContain(
      "'send-input'",
    );
  });

  it('send-input states the SDK coordinate scale and timing rules', () => {
    const description = descriptionOf('send-input', registerSendInputTool);
    expect(description).toContain('0 to 10000');
    expect(description).not.toContain('0..1');
    expect(description).toContain("'wait' is the number of milliseconds to pause before that event runs");
    expect(description).toContain('it applies only to a complete curve event');
    expect(description).toContain('cannot hold a press');
    for (const tool of ['get-app-install-status', 'start-assessment-monitoring', 'stop-assessment-monitoring']) {
      expect(description).toContain(`'${tool}'`);
    }
    const events = (registeredMeta.get('send-input')?.inputSchema as z.ZodRawShape).events;
    expect(events.description).toContain('A tap is a press then a release');
    expect(events.description).toContain('"duration" belongs only to a curve event');
  });
});

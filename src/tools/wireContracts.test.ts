import fs from 'node:fs';
import http from 'node:http';
import { syncBuiltinESMExports } from 'node:module';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { ImageEncoding, ImageType, InterconnectProtocol } from '@corellium/sdk';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { AuthInfo } from '@modelcontextprotocol/sdk/server/auth/types.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Connected wire contracts: a real MCP client calls tools/call on a real McpServer, whose
 * handlers use the real CorelliumClient (generated serializer and decoder) through the
 * production client factory and coordinatorFetch. Only the network is replaced: requests go
 * to a loopback fixture Coordinator that answers matched routes with real HTTP responses
 * and fails closed on anything else. No request leaves 127.0.0.1.
 */

interface Recorded {
  method: string;
  url: string;
  authorization: string | undefined;
  contentType: string | undefined;
  body: Buffer;
}

interface Reply {
  status: number;
  json?: unknown;
  text?: string;
}

interface Route {
  method: string;
  url: string;
  token: string;
  reply: Reply;
}

class FixtureCoordinator {
  readonly requests: Recorded[] = [];
  readonly unmatched: Recorded[] = [];
  private readonly routes: Route[] = [];
  private readonly server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const recorded: Recorded = {
        method: req.method ?? '',
        url: req.url ?? '',
        authorization: req.headers.authorization,
        contentType: req.headers['content-type'],
        body: Buffer.concat(chunks),
      };
      // The newest matching route wins, so a test can change what the API returns later.
      const route = [...this.routes]
        .reverse()
        .find(
          (r) =>
            r.method === recorded.method && r.url === recorded.url && recorded.authorization === `Bearer ${r.token}`,
        );
      if (!route) {
        this.unmatched.push(recorded);
        res.writeHead(500, { 'Content-Type': 'text/plain' }).end('no fixture route');
        return;
      }
      this.requests.push(recorded);
      const { status, json, text } = route.reply;
      if (json !== undefined) {
        res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(json));
      } else if (text !== undefined) {
        res.writeHead(status, { 'Content-Type': 'text/plain' }).end(text);
      } else {
        res.writeHead(status).end();
      }
    });
  });
  url = '';

  async start(): Promise<this> {
    this.server.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => this.server.once('listening', () => resolve()));
    this.url = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
    return this;
  }

  async stop(): Promise<void> {
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
  }

  route(method: string, url: string, token: string, reply: Reply): void {
    this.routes.push({ method, url, token, reply });
  }
}

// A realistic /v3/models entry. The generated Model decoder maps `partitions` without a
// null guard, so a fixture without it would crash the decoder rather than test the tool.
function wireModel(flavor: string, model: string, type: 'ios' | 'android') {
  return {
    type,
    flavor,
    description: `${flavor} description`,
    model,
    hardwareModel: model,
    boardConfig: null,
    platform: null,
    cpid: null,
    bdid: null,
    vendor: type === 'ios' ? 'Apple' : 'Google',
    hidden: false,
    isBeta: false,
    peripherals: true,
    hasSoftware: true,
    supportsRapidStart: false,
    defaultFirmware: null,
    cores: 2,
    coresMin: 1,
    coresMax: 8,
    ram: 2048,
    ramMin: 1024,
    ramMax: 8192,
    dynamicHardwareChanges: true,
    partitions: [],
    frame: null,
    productImage: null,
    hasFrameVariant: false,
    showOptions: [],
    stringUdid: false,
    requiresPresetBootOptions: false,
  };
}

const STDIO_TOKEN = 'stdio-fixture-token';
const fixtures: FixtureCoordinator[] = [];
let client: Client;
let auth: AuthInfo | undefined;
let tmpDir: string;

async function fixture(): Promise<FixtureCoordinator> {
  const f = await new FixtureCoordinator().start();
  fixtures.push(f);
  return f;
}

// Stdio credentials are read when config.ts loads, so the server is built from freshly
// loaded modules after the environment is set. That also isolates module-level caches.
async function connect(stdioHost: string): Promise<void> {
  vi.stubEnv('CORELLIUM_API_KEY', STDIO_TOKEN);
  vi.stubEnv('CORELLIUM_API_HOST', stdioHost);
  vi.resetModules();
  const { registerToolsWithRequestContext } = await import('../utils/requestContext.js');
  const tools = await import('./index.js');
  const server = new McpServer({ name: 'corellium-mcp-test', version: '0.0.0' });
  registerToolsWithRequestContext(server);
  for (const register of [
    tools.registerListSupportedFirmwaresTool,
    tools.registerCreateDeviceTool,
    tools.registerCreateImageTool,
    tools.registerSetPeripheralsTool,
    tools.registerMediaPlayTool,
    tools.registerRotateDeviceTool,
    tools.registerDownloadMatrixTestResultsTool,
    tools.registerInstallFirmwareTool,
    tools.registerCreateInterconnectTool,
    tools.registerUpgradeDeviceTool,
    tools.registerPatchProjectSettingsTool,
    tools.registerCreateAssessmentTool,
    tools.registerHelperTool,
  ]) {
    register(server);
  }
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  // HTTP mode is a request that carries a Bearer credential. The HTTP transport sets
  // authInfo per request; this does the same for the in-memory pair.
  const send = clientTransport.send.bind(clientTransport);
  clientTransport.send = (message, options) => send(message, { ...options, authInfo: auth });
  await server.connect(serverTransport);
  client = new Client({ name: 'contract-test', version: '0.0.0' });
  await client.connect(clientTransport);
}

function asTenant(token: string, coordinatorUrl: string): void {
  auth = { token, clientId: `client-${token}`, scopes: [] };
  vi.stubEnv('MCP_COORDINATOR_URL', coordinatorUrl);
}

async function call(name: string, args: Record<string, unknown>) {
  const result = CallToolResultSchema.parse(await client.callTool({ name, arguments: args }));
  const [first] = result.content;
  if (first?.type !== 'text') throw new Error(`expected text content from ${name}`);
  return { isError: result.isError === true, text: first.text };
}

async function callJson(name: string, args: Record<string, unknown>) {
  const { isError, text } = await call(name, args);
  return { isError, body: JSON.parse(text) };
}

// Tools import openAsBlob by name, which reads the builtin's ESM export rather than the fs
// object. Re-sync after spying so the tool sees the spy; afterEach re-syncs after restore.
function spyOnOpenAsBlob() {
  const spy = vi.spyOn(fs, 'openAsBlob');
  syncBuiltinESMExports();
  return spy;
}

beforeEach(() => {
  auth = undefined;
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'corellium-mcp-contract-'));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(async () => {
  await client?.close();
  const stopped = fixtures.splice(0);
  await Promise.all(stopped.map((f) => f.stop()));
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  syncBuiltinESMExports();
  fs.rmSync(tmpDir, { recursive: true, force: true });
  // Fail closed: every request the tools made must have matched a declared route.
  expect(stopped.flatMap((f) => f.unmatched)).toEqual([]);
});

describe('list-supported-firmwares decodes the real firmware response', () => {
  it('reports the API rooted value as given, never inferred from build or filename', async () => {
    const api = await fixture();
    api.route('GET', '/api/v3/models', STDIO_TOKEN, {
      status: 200,
      json: [wireModel('ranchu', 'ranchu', 'android')],
    });
    api.route('GET', '/api/v3/models/ranchu/software', STDIO_TOKEN, {
      status: 200,
      json: [
        {
          osVersion: '16.0.0',
          osBuild: 'r2',
          rooted: true,
          filename: 'opaque.coreimg',
          url: 'https://fw.example/opaque.coreimg',
          origUrl: 'https://vendor.example/opaque.zip',
          releaseDate: '2025-06-01T00:00:00Z',
        },
        { osVersion: '15.0.0', osBuild: 'r1 userdebug', rooted: false, filename: 'misleading-userdebug.coreimg' },
        { osVersion: '14.0.0', osBuild: 'r9 userdebug', rooted: null, filename: 'ranchu-14-userdebug.coreimg' },
        { osVersion: '13.0.0', osBuild: 'r3 userdebug', filename: 'ranchu-13-userdebug.coreimg' },
      ],
    });
    await connect(api.url);

    const result = await callJson('list-supported-firmwares', { device: 'ranchu' });

    expect(result.isError).toBe(false);
    expect(result.body).toEqual([
      {
        type: 'android',
        os: '16.0.0',
        osbuild: 'r2',
        origFwPackageUrl: 'https://vendor.example/opaque.zip',
        filename: 'opaque.coreimg',
        url: 'https://fw.example/opaque.coreimg',
        // Decoded to a Date, then serialized as ISO-8601.
        releasedate: '2025-06-01T00:00:00.000Z',
        rooted: true,
      },
      {
        type: 'android',
        os: '15.0.0',
        osbuild: 'r1 userdebug',
        filename: 'misleading-userdebug.coreimg',
        rooted: false,
      },
      // Wire null and a missing value both decode to undefined: "no value", reported as null.
      { type: 'android', os: '14.0.0', osbuild: 'r9 userdebug', filename: 'ranchu-14-userdebug.coreimg', rooted: null },
      { type: 'android', os: '13.0.0', osbuild: 'r3 userdebug', filename: 'ranchu-13-userdebug.coreimg', rooted: null },
    ]);
  });

  it('resolves an iOS flavor before a model of the same name and keeps a null build', async () => {
    const api = await fixture();
    api.route('GET', '/api/v3/models', STDIO_TOKEN, {
      status: 200,
      // "iphone17" is the first model's flavor and the second model's model name.
      json: [wireModel('iphone17a', 'iphone17', 'ios'), wireModel('iphone17', 'iPhone18,3', 'ios')],
    });
    api.route('GET', '/api/v3/models/iPhone18%2C3/software', STDIO_TOKEN, {
      status: 200,
      json: [{ osVersion: '26.0', osBuild: null, rooted: null, releaseDate: '2025-09-15T17:00:00.000Z' }],
    });
    api.route('GET', '/api/v3/models/iphone17/software', STDIO_TOKEN, {
      status: 200,
      json: [{ osVersion: '18.0', osBuild: '22A3354' }],
    });
    await connect(api.url);

    const byFlavor = await callJson('list-supported-firmwares', { device: 'iphone17' });
    // No flavor is "iPhone18,3", so this falls back to the model name.
    const byModel = await callJson('list-supported-firmwares', { device: 'iPhone18,3' });

    const iosFirmware = {
      type: 'ios',
      os: '26.0',
      osbuild: null,
      releasedate: '2025-09-15T17:00:00.000Z',
      rooted: null,
    };
    expect(byFlavor.body).toEqual([iosFirmware]);
    expect(byModel.body).toEqual([iosFirmware]);
    expect(api.requests.map((r) => r.url)).toEqual([
      '/api/v3/models',
      '/api/v3/models/iPhone18%2C3/software',
      '/api/v3/models',
      '/api/v3/models/iPhone18%2C3/software',
    ]);
  });

  it('keeps cached firmware per token, API host and device, and refetches after five minutes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const start = new Date('2026-09-30T12:00:00.000Z').getTime();
    vi.setSystemTime(start);
    const hostA = await fixture();
    const hostB = await fixture();
    const firmware = (osVersion: string, osBuild: string, rooted: boolean) => ({
      status: 200,
      json: [{ osVersion, osBuild, rooted }],
    });
    for (const [host, token] of [
      [hostA, 'token-a'],
      [hostA, 'token-b'],
      [hostB, 'token-a'],
    ] as const) {
      host.route('GET', '/api/v3/models', token, {
        status: 200,
        json: [wireModel('ranchu', 'ranchu', 'android'), wireModel('iphone17', 'iPhone18,3', 'ios')],
      });
    }
    hostA.route('GET', '/api/v3/models/ranchu/software', 'token-a', firmware('16.0.0', 'a-r1', true));
    hostA.route('GET', '/api/v3/models/ranchu/software', 'token-b', firmware('15.0.0', 'b-r7', false));
    hostB.route('GET', '/api/v3/models/ranchu/software', 'token-a', firmware('14.0.0', 'host-b-r4', true));
    hostA.route('GET', '/api/v3/models/iPhone18%2C3/software', 'token-a', firmware('26.0', '23A341', false));
    await connect(hostA.url);
    const tuples = async () => {
      const { body } = await callJson('list-supported-firmwares', { device: 'ranchu' });
      return body.map((f: { os: string; osbuild: string; rooted: boolean }) => [f.os, f.osbuild, f.rooted]);
    };

    asTenant('token-a', hostA.url);
    expect(await tuples()).toEqual([['16.0.0', 'a-r1', true]]);
    asTenant('token-b', hostA.url);
    expect(await tuples()).toEqual([['15.0.0', 'b-r7', false]]);
    asTenant('token-a', hostB.url);
    expect(await tuples()).toEqual([['14.0.0', 'host-b-r4', true]]);
    asTenant('token-a', hostA.url);
    const ios = await callJson('list-supported-firmwares', { device: 'iphone17' });
    expect(ios.body).toEqual([{ type: 'ios', os: '26.0', osbuild: '23A341', rooted: false }]);
    expect(hostA.requests.map((r) => [r.authorization, r.url])).toEqual([
      ['Bearer token-a', '/api/v3/models'],
      ['Bearer token-a', '/api/v3/models/ranchu/software'],
      ['Bearer token-b', '/api/v3/models'],
      ['Bearer token-b', '/api/v3/models/ranchu/software'],
      ['Bearer token-a', '/api/v3/models'],
      ['Bearer token-a', '/api/v3/models/iPhone18%2C3/software'],
    ]);
    expect(hostB.requests.map((r) => r.authorization)).toEqual(['Bearer token-a', 'Bearer token-a']);

    // Within the TTL the cached entry answers without a request, even though the API changed.
    hostA.route('GET', '/api/v3/models/ranchu/software', 'token-a', firmware('17.0.0', 'a-r2', false));
    vi.setSystemTime(start + 5 * 60 * 1000 - 1);
    expect(await tuples()).toEqual([['16.0.0', 'a-r1', true]]);
    expect(hostA.requests).toHaveLength(6);

    vi.setSystemTime(start + 5 * 60 * 1000);
    expect(await tuples()).toEqual([['17.0.0', 'a-r2', false]]);
    expect(hostA.requests).toHaveLength(8);
  });

  it('returns the real HTTP status and error body', async () => {
    const api = await fixture();
    api.route('GET', '/api/v3/models', STDIO_TOKEN, {
      status: 200,
      json: [wireModel('ranchu', 'ranchu', 'android')],
    });
    api.route('GET', '/api/v3/models/ranchu/software', STDIO_TOKEN, {
      status: 503,
      json: { error: 'firmware service unavailable', code: 'E_FWSVC' },
    });
    await connect(api.url);

    const result = await callJson('list-supported-firmwares', { device: 'ranchu' });

    expect(result).toEqual({
      isError: true,
      body: {
        error: 'HTTP 503 Service Unavailable',
        status: 503,
        details: { error: 'firmware service unavailable', code: 'E_FWSVC' },
      },
    });
  });
});

describe('create-device sends the typed creation body', () => {
  it('maps the public inputs and sends patches as an array with cores/ram in bootOptions', async () => {
    const api = await fixture();
    api.route('POST', '/api/v3/instances', STDIO_TOKEN, { status: 201, json: { id: 'i-new', state: 'creating' } });
    await connect(api.url);

    const result = await callJson('create-device', {
      project: 'p-1',
      name: 'assess-me',
      flavor: 'ranchu',
      os: '16.0.0',
      osbuild: 'r2',
      origFwPackageUrl: 'https://fw.example/ranchu.zip',
      patches: ['jailbroken', 'nosnapshot'],
      cores: 4,
      ram: 4096,
    });

    const [request] = api.requests;
    expect(request.contentType).toBe('application/json');
    expect(JSON.parse(request.body.toString())).toEqual({
      projectId: 'p-1',
      name: 'assess-me',
      flavor: 'ranchu',
      osVersion: '16.0.0',
      osBuild: 'r2',
      fwPackage: 'https://fw.example/ranchu.zip',
      patches: ['jailbroken', 'nosnapshot'],
      bootOptions: { cores: 4, ram: 4096 },
    });
    // Accepted, not ready: the tool reports the creating instance the API returned.
    expect(result).toEqual({ isError: false, body: { id: 'i-new', state: 'creating' } });
  });

  it('omits optional build, firmware, empty patches and hardware', async () => {
    const api = await fixture();
    api.route('POST', '/api/v3/instances', STDIO_TOKEN, { status: 201, json: { id: 'i-2', state: 'creating' } });
    await connect(api.url);

    await call('create-device', { project: 'p-1', name: 'plain', flavor: 'ranchu', os: '16.0.0', patches: [] });

    expect(JSON.parse(api.requests[0].body.toString())).toEqual({
      projectId: 'p-1',
      name: 'plain',
      flavor: 'ranchu',
      osVersion: '16.0.0',
    });
  });

  it('rejects invalid hardware and patches before any request', async () => {
    const api = await fixture();
    await connect(api.url);
    const base = { project: 'p-1', name: 'n', flavor: 'ranchu', os: '16.0.0' };

    for (const bad of [{ cores: 0 }, { ram: 1.5 }, { patches: 'jailbroken' }]) {
      const result = await call('create-device', { ...base, ...bad });
      expect(result.isError).toBe(true);
      expect(result.text).toContain('Input validation error');
    }
    expect(api.requests).toEqual([]);
  });
});

describe('create-image creates metadata, then uploads the local file', () => {
  it('sends JSON metadata and the exact file bytes as multipart form data', async () => {
    // Positive control: the spy sees the tool's local read, so "never called" below means something.
    const openAsBlob = spyOnOpenAsBlob();
    const api = await fixture();
    const image = { id: 'img-1', name: 'words', type: 'mast-wordlist', status: 'uploading' };
    api.route('POST', '/api/v3/images', STDIO_TOKEN, { status: 200, json: image });
    api.route('POST', '/api/v3/images/img-1', STDIO_TOKEN, {
      status: 200,
      json: { ...image, status: 'active', size: 9, createdAt: '2026-09-30T08:00:00Z' },
    });
    await connect(api.url);
    const file = path.join(tmpDir, 'words.txt');
    const bytes = Buffer.from([0x61, 0x6c, 0x70, 0x68, 0x61, 0x0a, 0x00, 0xff, 0x0a]);
    fs.writeFileSync(file, bytes);

    const result = await callJson('create-image', {
      type: 'mast-wordlist',
      encoding: 'plain',
      name: 'words',
      file,
      project: 'p-1',
      instance: 'i-1',
    });

    expect(openAsBlob).toHaveBeenCalledExactlyOnceWith(file);
    const [metadata, upload] = api.requests;
    expect(metadata.contentType).toBe('application/json');
    // The caller's local path is never sent as the server-side fullPath.
    expect(JSON.parse(metadata.body.toString())).toEqual({
      type: 'mast-wordlist',
      encoding: 'plain',
      encapsulated: false,
      name: 'words',
      projectId: 'p-1',
      instanceId: 'i-1',
    });
    const form = await new Request('http://form.invalid', {
      method: 'POST',
      headers: { 'Content-Type': upload.contentType ?? '' },
      body: upload.body,
    }).formData();
    const uploaded = form.get('file');
    if (!(uploaded instanceof Blob)) throw new Error('upload has no file part');
    expect(Buffer.from(await uploaded.arrayBuffer())).toEqual(bytes);
    expect(result).toEqual({
      isError: false,
      body: {
        id: 'img-1',
        name: 'words',
        type: 'mast-wordlist',
        status: 'active',
        size: 9,
        createdAt: '2026-09-30T08:00:00.000Z',
      },
    });
  });

  it('rejects an unknown type or encoding before any request or file read', async () => {
    const api = await fixture();
    await connect(api.url);
    const openAsBlob = spyOnOpenAsBlob();
    const file = path.join(tmpDir, 'words.txt');
    fs.writeFileSync(file, 'alpha\n');
    const base = { type: 'mast-wordlist', encoding: 'plain', name: 'w', file, instance: 'i-1' };

    for (const bad of [{ type: 'wordlist' }, { encoding: 'zip' }]) {
      const result = await call('create-image', { ...base, ...bad });
      expect(result.isError).toBe(true);
      expect(result.text).toContain('Input validation error');
    }
    expect(api.requests).toEqual([]);
    expect(openAsBlob).not.toHaveBeenCalled();
  });

  it('is disabled over HTTP without reading the file or contacting the API', async () => {
    const api = await fixture();
    await connect(api.url);
    asTenant('http-token', api.url);
    const openAsBlob = spyOnOpenAsBlob();
    const file = path.join(tmpDir, 'words.txt');
    fs.writeFileSync(file, 'alpha\n');

    const result = await callJson('create-image', {
      type: 'mast-wordlist',
      encoding: 'plain',
      name: 'words',
      file,
      instance: 'i-1',
    });

    expect(result.isError).toBe(true);
    expect(result.body.error).toContain('create-image accesses the server');
    expect(result.body.error).toContain('Use stdio mode');
    expect(api.requests).toEqual([]);
    expect(openAsBlob).not.toHaveBeenCalled();
  });
});

describe('set-peripherals validates and flattens the peripheral fields', () => {
  it('sends only the given fields, including zero values, beside the trusted instance', async () => {
    const api = await fixture();
    const peripherals = {
      temperature: 0,
      orientation: [0, 0, 1],
      acOnline: 0,
      batteryStatus: 'charging',
      gpsLat: 0,
      batteryCapacity: 0,
      acceleration: [0, 9.81, 0],
    };
    api.route('PUT', '/api/v3/instances/i-1/peripherals', STDIO_TOKEN, { status: 200, json: peripherals });
    await connect(api.url);

    const result = await callJson('set-peripherals', { instanceId: 'i-1', peripherals });

    expect(JSON.parse(api.requests[0].body.toString())).toEqual(peripherals);
    expect(result).toEqual({ isError: false, body: peripherals });
  });

  it('rejects unknown keys and wrong values before any request', async () => {
    const api = await fixture();
    await connect(api.url);

    for (const peripherals of [
      { temperture: 20 },
      { instanceId: 'other-device' },
      { acOnline: 2 },
      { biometricPass: true },
      { batteryStatus: 'full' },
      { batteryHealth: 'bad' },
      { gyroscope: ['1'] },
      { gpsLat: '51.5' },
    ]) {
      const result = await call('set-peripherals', { instanceId: 'i-1', peripherals });
      expect(result.isError, JSON.stringify(peripherals)).toBe(true);
      expect(result.text).toContain('Input validation error');
    }
    expect(api.requests).toEqual([]);
  });
});

describe('void and error responses through the shared serializer', () => {
  it('reports a real 204 media-play as accepted for either source', async () => {
    const api = await fixture();
    api.route('POST', '/api/v3/instances/i-1/media/play', STDIO_TOKEN, { status: 204 });
    await connect(api.url);

    for (const source of [{ url: 'https://media.example/a.mp4' }, { imageId: 'image-1' }]) {
      const result = await call('media-play', { instanceId: 'i-1', ...source });
      expect(result, JSON.stringify(source)).toEqual({ isError: false, text: '{"success":true}' });
    }
    expect(api.requests.map((r) => JSON.parse(r.body.toString()))).toEqual([
      { url: 'https://media.example/a.mp4' },
      { imageId: 'image-1' },
    ]);
  });

  it('keeps the status and body of a real 400 media-play failure', async () => {
    const api = await fixture();
    api.route('POST', '/api/v3/instances/i-1/media/play', STDIO_TOKEN, {
      status: 400,
      json: { error: 'Image is not a media file', field: 'imageId' },
    });
    await connect(api.url);

    const result = await callJson('media-play', { instanceId: 'i-1', imageId: 'img-9' });

    expect(result).toEqual({
      isError: true,
      body: {
        error: 'HTTP 400 Bad Request',
        status: 400,
        details: { error: 'Image is not a media file', field: 'imageId' },
      },
    });
    expect(JSON.parse(api.requests[0].body.toString())).toEqual({ imageId: 'img-9' });
  });

  it('maps rotate-device orientations 0-3 to the API codes 1, 3, 2, 4', async () => {
    const api = await fixture();
    api.route('POST', '/api/v3/instances/i-1/rotate', STDIO_TOKEN, { status: 204 });
    await connect(api.url);

    for (const orientation of [0, 1, 2, 3]) {
      expect(await call('rotate-device', { instanceId: 'i-1', orientation })).toEqual({
        isError: false,
        text: '{"success":true}',
      });
    }
    expect(api.requests.map((r) => JSON.parse(r.body.toString()).orientation)).toEqual([1, 3, 2, 4]);
  });
});

describe('download-matrix-test-results decodes the JSON report', () => {
  const report = { summary: { high: 1 }, findings: [{ id: 'F-1', severity: 'high' }] };
  const reportUrl = '/api/v3/services/matrix/i-1/assessments/a-1/download?format=json';

  it('returns the report and writes it locally in stdio mode', async () => {
    const api = await fixture();
    api.route('GET', reportUrl, STDIO_TOKEN, { status: 200, json: report });
    await connect(api.url);
    vi.stubGlobal('__basedir', path.join(tmpDir, 'dist'));

    const result = await callJson('download-matrix-test-results', { instanceId: 'i-1', assessmentId: 'a-1' });

    expect(result).toEqual({ isError: false, body: report });
    const written = fs.readFileSync(path.join(tmpDir, 'matrix_results', 'a-1.json'), 'utf8');
    expect(JSON.parse(written)).toEqual(report);
  });

  it('returns the report inline over HTTP without writing a file', async () => {
    const api = await fixture();
    api.route('GET', reportUrl, 'http-token', { status: 200, json: report });
    await connect(api.url);
    asTenant('http-token', api.url);
    vi.stubGlobal('__basedir', path.join(tmpDir, 'dist'));

    const result = await callJson('download-matrix-test-results', { instanceId: 'i-1', assessmentId: 'a-1' });

    expect(result).toEqual({ isError: false, body: report });
    expect(fs.existsSync(path.join(tmpDir, 'matrix_results'))).toBe(false);
  });
});

describe('install-firmware installs an uploaded fw image', () => {
  it('sends only the imageId and returns the API task', async () => {
    const api = await fixture();
    api.route('POST', '/api/v3/images/install-firmware', 'http-token', { status: 201, json: { taskId: 'task-1' } });
    await connect(api.url);
    asTenant('http-token', api.url);

    const result = await callJson('install-firmware', { imageId: 'image-1' });

    const [request] = api.requests;
    expect(request.authorization).toBe('Bearer http-token');
    expect(request.contentType).toBe('application/json');
    expect(JSON.parse(request.body.toString())).toEqual({ imageId: 'image-1' });
    expect(result).toEqual({ isError: false, body: { taskId: 'task-1' } });
  });
});

describe('create-interconnect validates the SDK protocol', () => {
  it('rejects an unknown protocol before any request', async () => {
    const api = await fixture();
    await connect(api.url);

    const result = await call('create-interconnect', {
      name: 'ic',
      protocol: 'bogus',
      project: 'p-1',
      type: 'hub',
      interfaces: [{ deviceId: 'd-1', interfaceId: 'if-1' }],
    });

    expect(result.isError).toBe(true);
    expect(result.text).toContain('Input validation error');
    expect(result.text).toContain('protocol');
    expect(api.requests).toEqual([]);
  });
});

describe('tools/list exposes the changed input schemas', () => {
  it('publishes SDK enums and strict peripheral fields', async () => {
    const api = await fixture();
    await connect(api.url);

    const { tools } = await client.listTools();
    const schema = (name: string) => tools.find((t) => t.name === name)?.inputSchema.properties ?? {};

    expect(schema('create-image').type).toMatchObject({ enum: Object.values(ImageType) });
    expect(schema('create-image').encoding).toMatchObject({ enum: Object.values(ImageEncoding) });
    expect(schema('create-device').patches).toMatchObject({ type: 'array', items: { type: 'string' } });
    expect(schema('set-peripherals').peripherals).toMatchObject({
      type: 'object',
      additionalProperties: false,
      properties: {
        acOnline: { enum: [0, 1] },
        batteryStatus: { enum: ['charging', 'discharging', 'not-charging'] },
        batteryHealth: { enum: ['good', 'overheat', 'dead', 'overvolt', 'failure'] },
        orientation: { type: 'array', items: { type: 'number' } },
      },
    });
    expect(schema('create-interconnect').protocol).toMatchObject({ enum: Object.values(InterconnectProtocol) });
    expect(Object.keys(schema('install-firmware'))).toEqual(['imageId']);
    expect(Object.keys(schema('upgrade-device'))).toEqual(['instanceId', 'os', 'osBuild']);
    expect(tools.find((t) => t.name === 'list-supported-firmwares')?.annotations).toMatchObject({
      readOnlyHint: true,
      openWorldHint: false,
    });
    expect(api.requests).toEqual([]);
  });
});

describe('patch-project-settings preserves explicit VPN disconnection', () => {
  it('sends null to disconnect, omits an unchanged connection, and preserves a connection ID', async () => {
    const api = await fixture();
    api.route('PATCH', '/api/v1/projects/p-1/settings', STDIO_TOKEN, { status: 204 });
    await connect(api.url);

    const connection = '11111111-2222-4333-8444-555555555555';
    for (const settings of [{ connection: null }, { internetAccess: false }, { connection }]) {
      expect(await callJson('patch-project-settings', { projectId: 'p-1', ...settings })).toEqual({
        isError: false,
        body: { success: true },
      });
    }

    expect(api.requests.map((request) => JSON.parse(request.body.toString()))).toEqual([
      { connection: null },
      { 'internet-access': false },
      { connection },
    ]);
    expect(api.requests.map((request) => request.contentType)).toEqual([
      'application/json',
      'application/json',
      'application/json',
    ]);
  });
});

describe('MATRIX guidance distinguishes Android rooting from iOS jailbreaks', () => {
  it('keeps iOS null-valued firmware eligible and directs creation to firmware OS versions', async () => {
    const api = await fixture();
    await connect(api.url);
    const { tools } = await client.listTools();
    const helper = await callJson('matrix-assessment-help', {});
    expect(helper.isError).toBe(false);
    const steps = helper.body as Array<{ tool: string; notes: string }>;
    const guidance = [
      ...['create-device', 'create-assessment', 'list-supported-firmwares'].map(
        (name) => tools.find((tool) => tool.name === name)?.description,
      ),
      steps.find((step) => step.tool === 'list-devices')?.notes,
    ];
    for (const text of guidance) {
      expect(text).toMatch(/On Android,[\s\S]*rooted: true/);
      expect(text).toMatch(/On iOS,[\s\S]*patches: \["jailbroken"\]/);
      expect(text).toContain('do not filter out firmware with rooted: null');
    }
    const osSchema = tools.find((tool) => tool.name === 'create-device')?.inputSchema.properties?.os as
      | { description?: string }
      | undefined;
    expect(osSchema?.description).toContain("'os' field of 'list-supported-firmwares'");
    expect(osSchema?.description).not.toContain('list-supported-devices');
    expect(api.requests).toEqual([]);
  });
});

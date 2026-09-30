import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { registerListSupportedDevicesTool } from './listSupported';

// The API host is read from config at call time; a getter lets a test move the
// same token to another host. Everything else (tenant key, SDK client, fetch
// wrapper, Zod validation, MCP protocol) is the real implementation.
const env = vi.hoisted(() => ({ host: 'https://corellium.example.test' }));
vi.mock('../config', () => ({
  CORELLIUM_API_KEY: '',
  get CORELLIUM_API_HOST() {
    return env.host;
  },
  MCP_TLS_REJECT_UNAUTHORIZED: true,
}));

// Coordinator GET /api/v3/models entries, shaped like routes/api/models.ts toV3Model.
const iphone = {
  type: 'ios',
  flavor: 'iphone16pm',
  description: 'iPhone 16 Pro Max',
  model: 'iPhone17,2',
  hardwareModel: 'D94AP',
  boardConfig: 'd94ap',
  platform: 't8140',
  cpid: 33088,
  bdid: 6,
  vendor: 'Apple',
  hidden: false,
  peripherals: true,
  isBeta: false,
  hasSoftware: true,
  supportsRapidStart: true,
  defaultFirmware: null,
  cores: 6,
  coresMin: 6,
  coresMax: 6,
  ram: 8192,
  ramMin: 8192,
  ramMax: 8192,
  dynamicHardwareChanges: false,
  partitions: [{ name: 'nand', blockSize: 4096, blocks: 16777216, blockValues: [16777216, 33554432] }],
  frame: { width: 1520, height: 3000, inner: { top: 70, left: 70, width: 1380, height: 2860 }, hasImage: true },
  productImage: null,
  hasFrameVariant: true,
  showOptions: [],
  stringUdid: true,
  requiresPresetBootOptions: false,
  supportsPresetBootOptions: true,
  supportsCustomFirmware: true,
  supportsCustomFirmwareImage: true,
  supportsCustomKernel: true,
  supportsCustomDevicetree: true,
  supportsCustomMmio: false,
  supportsFvp: false,
  mast: true,
};
const ranchu = {
  type: 'android',
  flavor: 'ranchu',
  description: 'Generic Android',
  model: 'ranchu',
  hardwareModel: null,
  boardConfig: null,
  platform: null,
  cpid: null,
  bdid: null,
  vendor: null,
  hidden: false,
  peripherals: true,
  isBeta: false,
  hasSoftware: true,
  supportsRapidStart: false,
  defaultFirmware: null,
  cores: 4,
  coresMin: 2,
  coresMax: 8,
  coresStep: 2,
  ram: 4096,
  ramMin: 2048,
  ramMax: 8192,
  dynamicHardwareChanges: true,
  partitions: [],
  frame: null,
  productImage: null,
  hasFrameVariant: false,
  showOptions: [],
  stringUdid: false,
  requiresPresetBootOptions: false,
  supportsPresetBootOptions: false,
  supportsCustomFirmware: true,
  supportsCustomFirmwareImage: true,
  supportsCustomKernel: true,
  supportsCustomDevicetree: true,
  supportsCustomMmio: false,
  supportsFvp: false,
  mast: true,
};
const rpi = {
  ...ranchu,
  type: 'iot',
  flavor: 'rpi4b',
  description: 'Raspberry Pi 4',
  model: 'rpi4b',
  vendor: 'Raspberry Pi',
  cores: 4,
  coresMin: 4,
  coresMax: 4,
  supportsCustomMmio: true,
  productImage: { width: 800, inner: { top: 10, left: 10, width: 780, height: 500 }, hasImage: true },
};
// A model type this MCP server has never heard of, with no description.
const futureBoard = {
  ...rpi,
  type: 'wearable',
  flavor: 'watch-dev',
  description: null,
  model: 'Watch9,1',
  productImage: null,
};

// What the tool projects each fixture to (null/absent fields are dropped by the
// SDK decoder and JSON serialization).
const iphoneOut = {
  name: 'iPhone 16 Pro Max',
  description: 'iPhone 16 Pro Max',
  flavor: 'iphone16pm',
  type: 'ios',
  model: 'iPhone17,2',
  boardConfig: 'd94ap',
  platform: 't8140',
  cpid: 33088,
  bdid: 6,
};
const ranchuOut = {
  name: 'Generic Android',
  description: 'Generic Android',
  flavor: 'ranchu',
  type: 'android',
  model: 'ranchu',
};
const rpiOut = { name: 'Raspberry Pi 4', description: 'Raspberry Pi 4', flavor: 'rpi4b', type: 'iot', model: 'rpi4b' };
const futureOut = { name: 'watch-dev', description: '', flavor: 'watch-dev', type: 'wearable', model: 'Watch9,1' };
const fullCatalog = [iphone, ranchu, rpi, futureBoard];
const fullOut = [iphoneOut, ranchuOut, rpiOut, futureOut];

// Fake coordinator. `catalogs` maps "origin token" to the response it serves.
type Reply = unknown[] | { status: number; body: unknown };
let catalogs: Map<string, Reply>;
const requests: Array<{ method: string; url: string; authorization: string | null }> = [];
const fakeFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  const authorization = new Headers(init?.headers).get('Authorization');
  requests.push({ method: init?.method ?? 'GET', url, authorization });
  const reply = catalogs.get(`${new URL(url).origin} ${authorization?.replace(/^Bearer /, '')}`);
  if (!reply) return new Response('{"error":"unexpected request"}', { status: 599 });
  const { status, body } = Array.isArray(reply) ? { status: 200, body: reply } : reply;
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
});

let register: typeof registerListSupportedDevicesTool;
const open: Array<{ close(): Promise<void> }> = [];

beforeEach(async () => {
  env.host = 'https://corellium.example.test';
  catalogs = new Map([[`${env.host} token-a`, fullCatalog]]);
  requests.length = 0;
  fakeFetch.mockClear();
  vi.stubGlobal('fetch', fakeFetch);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  // Dynamic import on purpose: after resetModules it yields a fresh module graph,
  // so no response or SDK client cache carries over between tests.
  vi.resetModules();
  ({ registerListSupportedDevicesTool: register } = await import('./listSupported.js'));
});

afterEach(async () => {
  await Promise.all(open.splice(0).map((c) => c.close()));
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// A real MCP client/server pair; every request carries `token` as HTTP-mode authInfo.
async function connect(token = 'token-a'): Promise<Client> {
  const server = new McpServer({ name: 'test', version: '0.0.0' });
  register(server);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const send = clientTransport.send.bind(clientTransport);
  clientTransport.send = (message, options) =>
    send(message, { ...options, authInfo: { token, clientId: token, scopes: [] } });
  const client = new Client({ name: 'test-client', version: '0.0.0' });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  open.push(client, server);
  return client;
}

async function call(client: Client, args: Record<string, unknown> = {}) {
  return (await client.callTool({ name: 'list-supported-devices', arguments: args })) as {
    content: Array<{ type: string; text: string }>;
    isError?: boolean;
  };
}

async function devices(client: Client, args: Record<string, unknown> = {}): Promise<unknown> {
  const result = await call(client, args);
  expect(result.isError).toBeFalsy();
  return JSON.parse(result.content[0].text);
}

describe('list-supported-devices schema', () => {
  it('advertises an optional free-form string type over tools/list', async () => {
    const { tools } = await (await connect()).listTools();
    const tool = tools.find((t) => t.name === 'list-supported-devices');
    expect(tool?.inputSchema.properties?.type).toMatchObject({ type: 'string' });
    expect(tool?.inputSchema.properties?.type).not.toHaveProperty('enum');
    expect(tool?.inputSchema.required ?? []).not.toContain('type');
    expect(tool?.annotations).toMatchObject({ readOnlyHint: true, openWorldHint: false });
    expect(tool?.description).toMatch(/omit type/i);
  });

  it('rejects a non-string type through real Zod validation without calling the API', async () => {
    const result = await call(await connect(), { type: 42 });
    expect(result.isError).toBe(true);
    expect(requests).toHaveLength(0);
  });
});

describe('list-supported-devices catalog', () => {
  it('returns every visible model when type is omitted, from one authenticated queryless GET', async () => {
    expect(await devices(await connect())).toEqual(fullOut);
    expect(requests).toEqual([
      { method: 'GET', url: 'https://corellium.example.test/api/v3/models', authorization: 'Bearer token-a' },
    ]);
  });

  it('filters by exact ios and android after the unfiltered catalog is cached', async () => {
    const client = await connect();
    expect(await devices(client)).toEqual(fullOut);
    expect(await devices(client, { type: 'ios' })).toEqual([iphoneOut]);
    expect(await devices(client, { type: 'android' })).toEqual([ranchuOut]);
    expect(requests).toHaveLength(3);
    // Each argument has its own cached entry.
    expect(await devices(client)).toEqual(fullOut);
    expect(await devices(client, { type: 'ios' })).toEqual([iphoneOut]);
    expect(await devices(client, { type: 'android' })).toEqual([ranchuOut]);
    expect(requests).toHaveLength(3);
    expect(requests.every((r) => r.url === 'https://corellium.example.test/api/v3/models')).toBe(true);
  });

  it('matches IoT and future server types exactly, without case folding or trimming', async () => {
    const client = await connect();
    expect(await devices(client, { type: 'iot' })).toEqual([rpiOut]);
    expect(await devices(client, { type: 'wearable' })).toEqual([futureOut]);
    expect(await devices(client, { type: 'IoT' })).toEqual([]);
    expect(await devices(client, { type: 'IOS' })).toEqual([]);
    expect(await devices(client, { type: ' ios' })).toEqual([]);
  });

  it('serves the full catalog after a filtered call primed the cache', async () => {
    const client = await connect();
    expect(await devices(client, { type: 'android' })).toEqual([ranchuOut]);
    expect(await devices(client)).toEqual(fullOut);
    expect(requests).toHaveLength(2);
  });

  it('keeps omitted type distinct from literal "undefined", "all" and empty-string types', async () => {
    const client = await connect();
    expect(await devices(client, { type: 'undefined' })).toEqual([]);
    expect(await devices(client, { type: 'all' })).toEqual([]);
    expect(await devices(client, { type: '' })).toEqual([]);
    expect(await devices(client)).toEqual(fullOut);
    expect(await devices(client, { type: 'null' })).toEqual([]);
    expect(requests).toHaveLength(5);
    expect(await devices(client, { type: 'undefined' })).toEqual([]);
    expect(await devices(client)).toEqual(fullOut);
    expect(requests).toHaveLength(5);
  });

  it('treats empty full and empty filtered results as valid cached data', async () => {
    catalogs.set('https://corellium.example.test token-empty', []);
    const empty = await connect('token-empty');
    expect(await devices(empty)).toEqual([]);
    expect(await devices(empty)).toEqual([]);
    expect(requests).toHaveLength(1);

    catalogs.set('https://corellium.example.test token-ios', [iphone]);
    const iosOnly = await connect('token-ios');
    expect(await devices(iosOnly, { type: 'android' })).toEqual([]);
    expect(await devices(iosOnly, { type: 'android' })).toEqual([]);
    expect(await devices(iosOnly)).toEqual([iphoneOut]);
    expect(requests).toHaveLength(3);
  });
});

describe('list-supported-devices cache scope', () => {
  it('isolates tenants by token', async () => {
    catalogs.set('https://corellium.example.test token-b', [ranchu]);
    const a = await connect('token-a');
    const b = await connect('token-b');
    expect(await devices(a)).toEqual(fullOut);
    expect(await devices(b)).toEqual([ranchuOut]);
    expect(await devices(b, { type: 'ios' })).toEqual([]);
    expect(await devices(a)).toEqual(fullOut);
    expect(await devices(b)).toEqual([ranchuOut]);
    expect(requests.map((r) => r.authorization)).toEqual(['Bearer token-a', 'Bearer token-b', 'Bearer token-b']);
  });

  it('isolates tenants by API host for the same token', async () => {
    catalogs.set('https://other.example.test token-a', [rpi]);
    const client = await connect('token-a');
    expect(await devices(client)).toEqual(fullOut);
    env.host = 'https://other.example.test';
    expect(await devices(client)).toEqual([rpiOut]);
    expect(requests.map((r) => r.url)).toEqual([
      'https://corellium.example.test/api/v3/models',
      'https://other.example.test/api/v3/models',
    ]);
  });

  it('expires cached entries after five minutes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-09-30T12:00:00Z'));
    const client = await connect();
    expect(await devices(client)).toEqual(fullOut);

    catalogs.set('https://corellium.example.test token-a', [iphone]);
    vi.setSystemTime(new Date('2026-09-30T12:04:59.999Z'));
    expect(await devices(client)).toEqual(fullOut);
    expect(requests).toHaveLength(1);

    vi.setSystemTime(new Date('2026-09-30T12:05:00Z'));
    expect(await devices(client)).toEqual([iphoneOut]);
    expect(requests).toHaveLength(2);
  });

  it('does not cache errors or turn them into an empty list or another tenant result', async () => {
    const detail = { error: 'Service Unavailable', code: 'coordinator' };
    catalogs.set('https://corellium.example.test token-a', { status: 503, body: detail });
    catalogs.set('https://corellium.example.test token-b', [ranchu]);
    const a = await connect('token-a');
    const b = await connect('token-b');

    const failed = await call(a);
    expect(failed.isError).toBe(true);
    expect(JSON.parse(failed.content[0].text)).toMatchObject({ status: 503, details: detail });
    expect(await devices(b)).toEqual([ranchuOut]);

    const stillFailing = await call(a, { type: 'android' });
    expect(stillFailing.isError).toBe(true);
    expect(JSON.parse(stillFailing.content[0].text)).toMatchObject({ status: 503 });

    catalogs.set('https://corellium.example.test token-a', fullCatalog);
    expect(await devices(a)).toEqual(fullOut);
    expect(await devices(a, { type: 'android' })).toEqual([ranchuOut]);
    expect(requests.map((r) => r.authorization)).toEqual([
      'Bearer token-a',
      'Bearer token-b',
      'Bearer token-a',
      'Bearer token-a',
      'Bearer token-a',
    ]);
  });
});

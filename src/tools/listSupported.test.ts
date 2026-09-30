import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { registerListSupportedDevicesTool } from './listSupported';

const HOST_A = 'https://a.corellium.example.test';
const HOST_B = 'https://b.corellium.example.test';
const T0 = Date.parse('2026-09-30T12:00:00Z');

// An HTTP-mode deployment with no service credential. Both host sources the auth
// layer may read (CORELLIUM_API_HOST and coordinatorUrl()) follow one mutable
// value, so a test can move the same token to another host. Everything else
// (tenant key, SDK client and decoder, fetch wrapper, Zod validation, MCP
// protocol) is the real implementation.
const env = vi.hoisted(() => ({ host: '' }));
vi.mock('../config', () => ({
  CORELLIUM_API_KEY: '',
  get CORELLIUM_API_HOST() {
    return env.host;
  },
  coordinatorUrl: () => env.host,
  MCP_HTTP_MODE: true,
  MCP_TLS_REJECT_UNAUTHORIZED: true,
}));

// Coordinator GET /api/v3/models wire records, shaped like routes/api/models.ts
// toV3Model. Synthetic fixtures, not claims about any tenant's inventory.
const iphone12 = {
  type: 'ios',
  flavor: 'iphone12',
  description: 'iPhone 12',
  model: 'iPhone13,2',
  hardwareModel: 'D53gAP',
  boardConfig: 'd53gap',
  platform: 't8101',
  cpid: 33025,
  bdid: 12,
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
  ram: 4096,
  ramMin: 4096,
  ramMax: 4096,
  dynamicHardwareChanges: false,
  partitions: [],
  frame: { width: 1284, height: 2600, inner: { top: 60, left: 60, width: 1164, height: 2480 }, hasImage: true },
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
  description: 'Android',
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
const rpi4 = {
  ...ranchu,
  type: 'iot',
  flavor: 'rpi4',
  description: null,
  model: 'rpi4',
  vendor: 'Raspberry Pi',
  coresMin: 4,
  coresMax: 4,
  supportsCustomMmio: true,
  productImage: { width: 800, inner: { top: 10, left: 10, width: 780, height: 500 }, hasImage: true },
};
// Further server-reported types: case variants, an unknown future type and type
// strings that look like sentinels. Only the type-bearing fields differ.
const variant = (type: string, flavor: string, description: string) => ({
  ...rpi4,
  type,
  flavor,
  description,
  model: flavor,
});
const rpi4Upper = variant('IoT', 'rpi4-upper', 'Upper-case IoT board');
const futureBoard = variant('embedded:vendor/future', 'future-board', 'Future board');
const literalUndefined = variant('undefined', 'type-undefined', 'Literal undefined type');
const literalAll = variant('all', 'type-all', 'Literal all type');
const literalEmpty = variant('', 'type-empty', 'Empty-string type');

// Exact tool projections: null hardware fields are omitted, a null description
// falls back to the flavor name and an empty description, nothing else is added.
const iphone12Out = {
  name: 'iPhone 12',
  description: 'iPhone 12',
  flavor: 'iphone12',
  type: 'ios',
  model: 'iPhone13,2',
  boardConfig: 'd53gap',
  platform: 't8101',
  cpid: 33025,
  bdid: 12,
};
const ranchuOut = { name: 'Android', description: 'Android', flavor: 'ranchu', type: 'android', model: 'ranchu' };
const rpi4Out = { name: 'rpi4', description: '', flavor: 'rpi4', type: 'iot', model: 'rpi4' };
const variantOut = (v: { type: string; flavor: string; description: string; model: string }) => ({
  name: v.description,
  description: v.description,
  flavor: v.flavor,
  type: v.type,
  model: v.model,
});
const catalogC = [iphone12, ranchu, rpi4];
const catalogCOut = [iphone12Out, ranchuOut, rpi4Out];

// Fake coordinator: serves each "origin token" pair its own reply.
type Reply = unknown[] | { status: number; body: unknown };
let catalogs: Map<string, Reply>;
const serve = (token: string, reply: Reply, host = HOST_A) => catalogs.set(`${host} ${token}`, reply);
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
const modelsGet = (token: string, host = HOST_A) => ({
  method: 'GET',
  url: `${host}/api/v3/models`,
  authorization: `Bearer ${token}`,
});

let register: typeof registerListSupportedDevicesTool;
const open: Array<{ close(): Promise<void> }> = [];

beforeEach(async () => {
  env.host = HOST_A;
  catalogs = new Map();
  serve('token-a', catalogC);
  requests.length = 0;
  fakeFetch.mockClear();
  vi.stubGlobal('fetch', fakeFetch);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  // A fixed clock: nothing expires unless a test moves time explicitly.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
  // Dynamic import after resetModules yields a fresh module graph, so no response
  // or SDK client cache carries over between tests.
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
  expect(result.content).toHaveLength(1);
  expect(result.content[0].type).toBe('text');
  return JSON.parse(result.content[0].text);
}

// The whole successful result is the bare JSON array: no licensing or
// availability explanation rides along with an empty list.
async function expectBareEmpty(client: Client, args: Record<string, unknown> = {}) {
  const result = await call(client, args);
  expect(result.isError).toBeFalsy();
  expect(result.content).toEqual([{ type: 'text', text: '[]' }]);
}

describe('list-supported-devices schema', () => {
  it('advertises an optional exact-match string type over tools/list', async () => {
    const { tools } = await (await connect()).listTools();
    const tool = tools.find((t) => t.name === 'list-supported-devices');
    const typeProperty = tool?.inputSchema.properties?.type as Record<string, unknown> | undefined;
    expect(typeProperty).toMatchObject({ type: 'string' });
    expect(typeProperty).not.toHaveProperty('enum');
    expect(typeProperty).not.toHaveProperty('default');
    expect(tool?.inputSchema.required ?? []).not.toContain('type');
    expect(typeProperty?.description).toMatch(/exact server model type/i);
    expect(typeProperty?.description).toMatch(/omit/i);
    expect(tool?.description).toMatch(/omit type/i);
    expect(tool?.description).toMatch(/authorized/i);
    expect(tool?.description).toMatch(/server-reported type equals it exactly/i);
    expect(tool?.annotations).toMatchObject({ readOnlyHint: true, openWorldHint: false });
  });

  it('rejects a non-string type through real Zod validation without calling the API', async () => {
    const result = await call(await connect(), { type: 42 });
    expect(result.isError).toBe(true);
    expect(requests).toHaveLength(0);
  });
});

describe('list-supported-devices catalog', () => {
  it('returns the whole authorized catalog when type is omitted, from one authenticated queryless GET', async () => {
    expect(await devices(await connect())).toStrictEqual(catalogCOut);
    expect(requests).toEqual([modelsGet('token-a')]);
  });

  it('filters by exact ios and android after the unfiltered catalog is cached', async () => {
    const client = await connect();
    expect(await devices(client)).toStrictEqual(catalogCOut);
    expect(await devices(client, { type: 'ios' })).toStrictEqual([iphone12Out]);
    expect(await devices(client, { type: 'android' })).toStrictEqual([ranchuOut]);
    expect(requests).toEqual([modelsGet('token-a'), modelsGet('token-a'), modelsGet('token-a')]);
  });

  it('selects IoT and iot as separate server types, without case folding or trimming', async () => {
    serve('token-a', [iphone12, rpi4, rpi4Upper]);
    const client = await connect();
    expect(await devices(client, { type: 'IoT' })).toStrictEqual([variantOut(rpi4Upper)]);
    expect(await devices(client, { type: 'iot' })).toStrictEqual([rpi4Out]);
    expect(await devices(client, { type: 'IOS' })).toStrictEqual([]);
    expect(await devices(client, { type: ' ios' })).toStrictEqual([]);
  });

  it('selects an unknown punctuation-bearing server type after the full catalog is cached', async () => {
    serve('token-a', [iphone12, futureBoard]);
    const client = await connect();
    expect(await devices(client)).toStrictEqual([iphone12Out, variantOut(futureBoard)]);
    expect(await devices(client, { type: 'embedded:vendor/future' })).toStrictEqual([variantOut(futureBoard)]);
    expect(requests).toHaveLength(2);
  });

  it('treats "undefined", "all" and empty-string types as literal filters distinct from omission', async () => {
    serve('token-a', [iphone12, literalUndefined, literalAll, literalEmpty]);
    const everything = [iphone12Out, variantOut(literalUndefined), variantOut(literalAll), variantOut(literalEmpty)];
    const client = await connect();
    expect(await devices(client)).toStrictEqual(everything);
    expect(await devices(client, { type: 'undefined' })).toStrictEqual([variantOut(literalUndefined)]);
    expect(await devices(client, { type: 'all' })).toStrictEqual([variantOut(literalAll)]);
    expect(await devices(client, { type: '' })).toStrictEqual([variantOut(literalEmpty)]);
    expect(await devices(client)).toStrictEqual(everything);
    expect(requests).toHaveLength(4);
  });

  it('caches an empty authorized catalog as a bare successful []', async () => {
    serve('token-a', []);
    const client = await connect();
    await expectBareEmpty(client);
    await expectBareEmpty(client);
    expect(requests).toHaveLength(1);
  });

  it('keeps an empty ios result from an Android-only catalog apart from the unfiltered catalog', async () => {
    serve('token-a', [ranchu]);
    const client = await connect();
    await expectBareEmpty(client, { type: 'ios' });
    expect(await devices(client)).toStrictEqual([ranchuOut]);
    await expectBareEmpty(client, { type: 'ios' });
    expect(requests).toEqual([modelsGet('token-a'), modelsGet('token-a')]);
  });
});

describe('list-supported-devices cache scope', () => {
  it('reuses cached full and filtered entries when the full catalog is requested first', async () => {
    serve('token-full-first', catalogC);
    const client = await connect('token-full-first');
    expect(await devices(client)).toStrictEqual(catalogCOut);
    expect(await devices(client)).toStrictEqual(catalogCOut);
    expect(await devices(client, { type: 'ios' })).toStrictEqual([iphone12Out]);
    expect(await devices(client, { type: 'ios' })).toStrictEqual([iphone12Out]);
    expect(await devices(client)).toStrictEqual(catalogCOut);
    expect(requests).toEqual([modelsGet('token-full-first'), modelsGet('token-full-first')]);
  });

  it('reuses cached filtered and full entries when a filtered catalog is requested first', async () => {
    serve('token-filtered-first', catalogC);
    const client = await connect('token-filtered-first');
    expect(await devices(client, { type: 'android' })).toStrictEqual([ranchuOut]);
    expect(await devices(client)).toStrictEqual(catalogCOut);
    expect(await devices(client, { type: 'android' })).toStrictEqual([ranchuOut]);
    expect(await devices(client)).toStrictEqual(catalogCOut);
    expect(requests).toEqual([modelsGet('token-filtered-first'), modelsGet('token-filtered-first')]);
  });

  it('isolates tenants by token and reuses the first tenant entry after switching back', async () => {
    serve('token-a', [iphone12]);
    serve('token-b', [rpi4]);
    const a = await connect('token-a');
    const b = await connect('token-b');
    expect(await devices(a)).toStrictEqual([iphone12Out]);
    expect(await devices(b)).toStrictEqual([rpi4Out]);
    expect(await devices(a)).toStrictEqual([iphone12Out]);
    expect(requests).toEqual([modelsGet('token-a'), modelsGet('token-b')]);
  });

  it('isolates tenants by API host for the same token and reuses the first host entry', async () => {
    serve('token-a', [ranchu], HOST_A);
    serve('token-a', [rpi4], HOST_B);
    const client = await connect('token-a');
    expect(await devices(client)).toStrictEqual([ranchuOut]);
    env.host = HOST_B;
    expect(await devices(client)).toStrictEqual([rpi4Out]);
    env.host = HOST_A;
    expect(await devices(client)).toStrictEqual([ranchuOut]);
    expect(requests).toEqual([modelsGet('token-a', HOST_A), modelsGet('token-a', HOST_B)]);
  });

  it('serves a cached entry until exactly five minutes have passed', async () => {
    const client = await connect();
    expect(await devices(client)).toStrictEqual(catalogCOut);

    serve('token-a', [rpi4]);
    vi.setSystemTime(T0 + 299_999);
    expect(await devices(client)).toStrictEqual(catalogCOut);
    expect(requests).toHaveLength(1);

    vi.setSystemTime(T0 + 300_000);
    expect(await devices(client)).toStrictEqual([rpi4Out]);
    expect(requests).toHaveLength(2);
  });

  it('does not cache an authorization error or answer it with another catalog', async () => {
    const forbidden = { error: 'Forbidden', code: 'forbidden' };
    serve('token-a', { status: 403, body: forbidden });
    serve('token-b', [ranchu]);
    const client = await connect('token-a');

    const failed = await call(client);
    expect(failed.isError).toBe(true);
    expect(JSON.parse(failed.content[0].text)).toMatchObject({ status: 403, details: forbidden });

    serve('token-a', catalogC);
    expect(await devices(client)).toStrictEqual(catalogCOut);
    expect(requests).toEqual([modelsGet('token-a'), modelsGet('token-a')]);
  });
});

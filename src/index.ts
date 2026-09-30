#!/usr/bin/env node
import { createRequire } from 'node:module';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CORELLIUM_API_HOST,
  CORELLIUM_API_KEY,
  MCP_ALLOWED_ORIGINS,
  MCP_BIND_HOST,
  MCP_HTTP_MODE,
  MCP_PORT,
  MCP_TRUSTED_PROXIES,
} from './config';
import * as tools from './tools';
import { registerToolsWithRequestContext } from './utils/requestContext';
import { startHttpServer } from './transports/http';

declare global {
  var __basedir: string;
}
global.__basedir = __dirname;

// Single source of truth for the version: read it from package.json at runtime
// so the initialize serverInfo never drifts from the published package version.
const requirePkg = createRequire(__filename);
const { version: SERVER_VERSION } = requirePkg('../package.json') as { version: string };

// Guidance surfaced in the initialize response so agents orient without a
// round-trip. MATRIX assessments have a strict tool ordering; point there first.
const SERVER_INSTRUCTIONS =
  'Corellium MCP exposes tools to manage virtual devices and run MATRIX security assessments. ' +
  'List resources with list-projects / list-devices / list-supported-devices. ' +
  'For MATRIX assessments, call matrix-assessment-help first — the assessment tools have a required ordering.';

function createServer(): McpServer {
  // Tool capabilities (tools.listChanged) are auto-declared by registerTool();
  // no other server features (logging, resources, prompts) are implemented.
  const server = new McpServer(
    {
      name: 'corellium-mcp',
      version: SERVER_VERSION,
    },
    { instructions: SERVER_INSTRUCTIONS },
  );

  // Every tool handler runs with the MCP request's abort signal in scope, so a
  // cancelled call cancels the coordinator request it started. Patched here,
  // once, before any tool module registers.
  registerToolsWithRequestContext(server);

  // Workflow helper — register first so agents discover it early
  tools.registerHelperTool(server);

  // Projects
  tools.registerCreateProjectTool(server);
  tools.registerListProjectsTool(server);
  tools.registerDeleteProjectTool(server);
  tools.registerUpdateProjectTool(server);
  tools.registerListProjectDevicesTool(server);
  tools.registerGetVpnConfigTool(server);

  // Devices
  tools.registerCreateDeviceTool(server);
  tools.registerListDevicesTool(server);
  tools.registerDeleteDeviceTool(server);
  tools.registerGetDeviceTool(server);
  tools.registerGetDeviceStatusTool(server);
  tools.registerUpdateDeviceTool(server);

  // Device lifecycle
  tools.registerStartDeviceTool(server);
  tools.registerStopDeviceTool(server);
  tools.registerRebootDeviceTool(server);
  tools.registerPauseDeviceTool(server);
  tools.registerUnpauseDeviceTool(server);

  // Device interaction
  tools.registerUnlockDeviceTool(server);
  tools.registerLockDeviceTool(server);
  tools.registerSendInputTool(server);
  tools.registerRotateDeviceTool(server);
  tools.registerSendMessageTool(server);
  tools.registerCreateScreenshotTool(server);

  // Apps
  tools.registerInstallAppTool(server);
  tools.registerListAppsTool(server);
  tools.registerGetAppInstallStatusTool(server);
  tools.registerUploadFileTool(server);
  tools.registerRunAppTool(server);
  tools.registerKillAppTool(server);
  tools.registerUninstallAppTool(server);

  // Snapshots
  tools.registerListSnapshotsTool(server);
  tools.registerCreateSnapshotTool(server);
  tools.registerRestoreSnapshotTool(server);
  tools.registerDeleteSnapshotTool(server);
  tools.registerRenameSnapshotTool(server);

  // Network monitoring
  tools.registerEnableNetworkMonitorTool(server);
  tools.registerDisableNetworkMonitorTool(server);
  tools.registerDownloadPcapTool(server);
  tools.registerEnableExposedPortTool(server);
  tools.registerDisableExposedPortTool(server);

  // Console & debugging
  tools.registerGetConsoleLogTool(server);
  tools.registerEnableCoreTraceTool(server);
  tools.registerDisableCoreTraceTool(server);
  tools.registerEnableHyperTraceTool(server);
  tools.registerDisableHyperTraceTool(server);
  tools.registerGetKernelPanicsTool(server);

  // System & configuration
  tools.registerGetSystemPropertyTool(server);
  tools.registerSetGpioTool(server);
  tools.registerGetPeripheralsTool(server);
  tools.registerSetPeripheralsTool(server);

  // Device files
  tools.registerGetFileTool(server);
  tools.registerDeleteFileTool(server);
  tools.registerWriteFileTool(server);

  // iOS profiles
  tools.registerListProfilesTool(server);
  tools.registerInstallProfileTool(server);

  // Images
  tools.registerCreateImageTool(server);
  tools.registerGetImageMetadataTool(server);

  // MATRIX assessments
  tools.registerCreateAssessmentTool(server);
  tools.registerListAssessmentsTool(server);
  tools.registerStartAssessmentMonitoringTool(server);
  tools.registerStopAssessmentMonitoringTool(server);
  tools.registerRunMatrixTestTool(server);
  tools.registerDownloadMatrixTestResultsTool(server);

  // Supported devices & firmware
  tools.registerListSupportedDevicesTool(server);
  tools.registerListSupportedFirmwaresTool(server);

  // Admin
  tools.registerListUsersTool(server);
  tools.registerCreateUserTool(server);
  tools.registerDeleteUserTool(server);
  tools.registerListTeamsTool(server);
  tools.registerListRolesTool(server);
  tools.registerAssignRoleTool(server);

  // Hypervisor hooks
  tools.registerListHooksTool(server);
  tools.registerGetHookTool(server);
  tools.registerCreateHookTool(server);
  tools.registerUpdateHookTool(server);
  tools.registerDeleteHookTool(server);
  tools.registerExecuteHooksTool(server);
  tools.registerClearHooksTool(server);

  // Interconnects
  tools.registerListInterconnectsTool(server);
  tools.registerGetInterconnectTool(server);
  tools.registerCreateInterconnectTool(server);
  tools.registerUpdateInterconnectTool(server);
  tools.registerPatchInterconnectTool(server);
  tools.registerDeleteInterconnectTool(server);

  // RAM dump
  tools.registerStartRamDumpTool(server);
  tools.registerPreauthorizeRamDumpTool(server);
  tools.registerClearRamDumpTool(server);

  // Frida (dynamic instrumentation)
  tools.registerRunFridaTool(server);
  tools.registerListFridaProcessesTool(server);
  tools.registerKillFridaTool(server);

  // Android containers
  tools.registerListContainersTool(server);
  tools.registerStartContainerTool(server);
  tools.registerStopContainerTool(server);
  tools.registerStartContainerAppTool(server);
  tools.registerStopContainerAppTool(server);
  tools.registerStartContainerAppMonitoredTool(server);
  tools.registerGetContainerHealthTool(server);

  // Agent system (extended)
  tools.registerShutdownDeviceTool(server);
  tools.registerSetDevicePropertiesTool(server);
  tools.registerGetNetworkTool(server);
  tools.registerInstallOpenGappsTool(server);

  // MATRIX assessments (extended)
  tools.registerGetAssessmentTool(server);
  tools.registerUpdateAssessmentTool(server);
  tools.registerDeleteAssessmentTool(server);
  tools.registerAddReportModificationTool(server);
  tools.registerDeleteReportModificationTool(server);

  // Instances (extended: interfaces, console, state, netdump, media)
  tools.registerAttachInterfaceTool(server);
  tools.registerDetachInterfaceTool(server);
  tools.registerGetConsoleTool(server);
  tools.registerGetQuickConnectCommandTool(server);
  tools.registerSetDeviceStateTool(server);
  tools.registerUpgradeDeviceTool(server);
  tools.registerRestoreBackupTool(server);
  tools.registerStartNetdumpTool(server);
  tools.registerStopNetdumpTool(server);
  tools.registerDownloadNetdumpPcapTool(server);
  tools.registerClearPanicsTool(server);
  tools.registerMediaPlayTool(server);
  tools.registerMediaStopTool(server);

  // Snapshots (extended: get/patch + sharing)
  tools.registerGetSnapshotTool(server);
  tools.registerGetSnapshotByIdTool(server);
  tools.registerPatchSnapshotTool(server);
  tools.registerShareSnapshotTool(server);
  tools.registerSetSnapshotPermissionsTool(server);
  tools.registerDeleteSnapshotPermissionsTool(server);
  tools.registerAcceptSharedSnapshotTool(server);
  tools.registerGetSharedSnapshotsTool(server);
  tools.registerDeleteSnapshotByIdTool(server);

  // Images (extended)
  tools.registerListImagesTool(server);
  tools.registerDeleteImageTool(server);
  tools.registerInstallFirmwareTool(server);
  tools.registerGetInstallFirmwareStatusTool(server);

  // Projects (extended: keys, network, settings)
  tools.registerGetProjectTool(server);
  tools.registerListProjectKeysTool(server);
  tools.registerCreateProjectKeyTool(server);
  tools.registerDeleteProjectKeyTool(server);
  tools.registerGetProjectNetworkLogTool(server);
  tools.registerGetProjectNetworkStatusTool(server);
  tools.registerPatchProjectSettingsTool(server);

  return server;
}

const useHttp = MCP_HTTP_MODE;

if (useHttp) {
  console.error(`Starting Corellium MCP server (HTTP mode) on port ${MCP_PORT}`);
  startHttpServer(createServer, {
    port: MCP_PORT,
    bindHost: MCP_BIND_HOST,
    allowedOrigins: MCP_ALLOWED_ORIGINS,
    trustedProxies: MCP_TRUSTED_PROXIES,
  }).catch((err) => {
    console.error('Failed to start HTTP server:', err);
    process.exit(1);
  });
} else {
  // stdio mode — requires CORELLIUM_API_KEY + CORELLIUM_API_HOST
  if (!CORELLIUM_API_HOST || !CORELLIUM_API_KEY) {
    console.error('Missing CORELLIUM_API_HOST or CORELLIUM_API_KEY');
    process.exit(1);
  }
  console.error(`Starting Corellium MCP server (stdio mode) on host ${CORELLIUM_API_HOST}`);
  const transport = new StdioServerTransport();
  const server = createServer();
  server.connect(transport).catch((err) => {
    console.error('Failed to start stdio server:', err);
    process.exit(1);
  });
}

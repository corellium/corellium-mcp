import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import * as tools from './tools';
import './config';
import './corellium';

declare global {
  var __basedir: string;
}
global.__basedir = __dirname;

// Create an MCP server
const server = new McpServer({
  name: 'corellium-mcp',
  version: '1.0.0',
  capabilities: {
    logging: {},
    tools: {},
  },
});

// Register tools
// Recommended: Register the help tool first so agents discover it early
tools.registerCreateAssessmentTool(server);
tools.registerCreateDeviceTool(server);
tools.registerCreateImageTool(server);
tools.registerCreateProjectTool(server);
tools.registerCreateScreenshotTool(server);
tools.registerDeleteDeviceTool(server);
tools.registerDeleteProjectTool(server);
tools.registerDownloadMatrixTestResultsTool(server);
tools.registerGetAppInstallStatusTool(server);
tools.registerGetDeviceStatusTool(server);
tools.registerGetImageMetadataTool(server);
tools.registerHelperTool(server);
tools.registerInstallAppTool(server);
tools.registerListAppsTool(server);
tools.registerListAssessmentsTool(server);
tools.registerListProjectsTool(server);
tools.registerListDevicesTool(server);
tools.registerListSupportedDevicesTool(server);
tools.registerListSupportedFirmwaresTool(server);
tools.registerRunMatrixTestTool(server);
tools.registerStartAssessmentMonitoringTool(server);
tools.registerStopAssessmentMonitoringTool(server);
tools.registerUploadFileTool(server);
tools.registerUnlockDeviceTool(server);

// Start receiving messages on stdin and sending messages on stdout
const transport = new StdioServerTransport();
(async () => {
  await server.connect(transport);
})();

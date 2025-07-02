import { registerCreateAssessmentTool } from './createAssessment';
import { registerCreateDeviceTool } from './createDevice';
import { registerCreateImageTool } from "./createImage";
import { registerCreateProjectTool } from './createProject';
import { registerCreateScreenshotTool } from './createScreenshot';
import { registerDeleteDeviceTool } from './deleteDevice';
import { registerDeleteProjectTool } from './deleteProject';
import { registerDownloadMatrixTestResultsTool } from './downloadMatrixTestResults';
import { registerGetAppInstallStatusTool } from './getAppInstallStatus';
import { registerGetDeviceStatusTool } from './getDeviceStatus';
import { registerGetImageMetadataTool } from './getImageMetadata';
import { registerListAppsTool } from './listApps';
import { registerListDevicesTool } from './listDevices';
import { registerListAssessmentsTool } from './listAssessments';
import { registerListProjectsTool } from './listProjects';
import { registerListSupportedDevicesTool, registerListSupportedFirmwaresTool } from './listSupported';
import { registerInstallAppTool } from './installApp';
import { registerStartAssessmentMonitoringTool } from './startAssessmentMonitoring';
import { registerStopAssessmentMonitoringTool } from './stopAssessmentMonitoring';
import { registerUploadFileTool } from './uploadFile';
import { registerUnlockDeviceTool } from './unlockDevice';
import { registerRunMatrixTestTool } from './runMatrixTest';

export {
  registerCreateAssessmentTool,
  registerCreateDeviceTool,
  registerCreateImageTool,
  registerCreateProjectTool,
  registerCreateScreenshotTool,
  registerDeleteDeviceTool,
  registerDeleteProjectTool,
  registerDownloadMatrixTestResultsTool,
  registerGetAppInstallStatusTool,
  registerGetDeviceStatusTool,
  registerGetImageMetadataTool,
  registerInstallAppTool,
  registerListAppsTool,
  registerListAssessmentsTool,
  registerListDevicesTool,
  registerListProjectsTool,
  registerListSupportedDevicesTool,
  registerListSupportedFirmwaresTool,
  registerStartAssessmentMonitoringTool,
  registerStopAssessmentMonitoringTool,
  registerUploadFileTool,
  registerUnlockDeviceTool,
  registerRunMatrixTestTool,
};

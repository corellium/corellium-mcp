import { registerCreateAssessmentTool } from './createAssessment';
import { registerCreateDeviceTool } from './createDevice';
import { registerCreateImageTool } from "./createImage";
import { registerCreateProjectTool } from './createProject';
import { registerDeleteDeviceTool } from './deleteDevice';
import { registerDeleteProjectTool } from './deleteProject';
import { registerGetDeviceStatusTool } from './getDeviceStatus';
import { registerGetImageMetadataTool } from './getImageMetadata';
import { registerListAppsTool } from './listApps';
import { registerListDevicesTool } from './listDevices';
import { registerListProjectsTool } from './listProjects';
import { registerListSupportedDevicesTool, registerListSupportedFirmwaresTool } from './listSupported';
import { registerInstallAppTool } from './installApp';
import { registerUploadFileTool } from './uploadFile';
import { registerUnlockDeviceTool } from './unlockDevice';

export {
  registerCreateAssessmentTool,
  registerCreateDeviceTool,
  registerCreateImageTool,
  registerCreateProjectTool,
  registerDeleteDeviceTool,
  registerDeleteProjectTool,
  registerGetDeviceStatusTool,
  registerGetImageMetadataTool,
  registerInstallAppTool,
  registerListAppsTool,
  registerListDevicesTool,
  registerListProjectsTool,
  registerListSupportedDevicesTool,
  registerListSupportedFirmwaresTool,
  registerUploadFileTool,
  registerUnlockDeviceTool,
};

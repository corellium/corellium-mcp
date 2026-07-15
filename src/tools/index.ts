import { registerAssignRoleTool } from './assignRole';
import { registerCreateAssessmentTool } from './createAssessment';
import { registerCreateDeviceTool } from './createDevice';
import { registerCreateImageTool } from './createImage';
import { registerCreateProjectTool } from './createProject';
import { registerCreateScreenshotTool } from './createScreenshot';
import { registerCreateSnapshotTool } from './createSnapshot';
import { registerCreateUserTool } from './createUser';
import { registerDeleteDeviceTool } from './deleteDevice';
import { registerDeleteFileTool } from './deleteFile';
import { registerDeleteProjectTool } from './deleteProject';
import { registerDeleteSnapshotTool } from './deleteSnapshot';
import { registerDeleteUserTool } from './deleteUser';
import { registerDisableCoreTraceTool } from './disableCoreTrace';
import { registerDisableExposedPortTool } from './disableExposedPort';
import { registerDisableHyperTraceTool } from './disableHyperTrace';
import { registerDisableNetworkMonitorTool } from './disableNetworkMonitor';
import { registerDownloadMatrixTestResultsTool } from './downloadMatrixTestResults';
import { registerDownloadPcapTool } from './downloadPcap';
import { registerEnableCoreTraceTool } from './enableCoreTrace';
import { registerEnableExposedPortTool } from './enableExposedPort';
import { registerEnableHyperTraceTool } from './enableHyperTrace';
// Network monitoring
import { registerEnableNetworkMonitorTool } from './enableNetworkMonitor';
import { registerGetAppInstallStatusTool } from './getAppInstallStatus';
// Console & debugging
import { registerGetConsoleLogTool } from './getConsoleLog';
import { registerGetDeviceTool } from './getDevice';
import { registerGetDeviceStatusTool } from './getDeviceStatus';
// Device files
import { registerGetFileTool } from './getFile';
import { registerGetImageMetadataTool } from './getImageMetadata';
import { registerGetKernelPanicsTool } from './getKernelPanics';
import { registerGetPeripheralsTool } from './getPeripherals';
// System & configuration
import { registerGetSystemPropertyTool } from './getSystemProperty';
import { registerGetVpnConfigTool } from './getVpnConfig';
import { registerHelperTool } from './helper';
import { registerInstallAppTool } from './installApp';
import { registerInstallProfileTool } from './installProfile';
import { registerKillAppTool } from './killApp';
import { registerListAppsTool } from './listApps';
import { registerListAssessmentsTool } from './listAssessments';
import { registerListDevicesTool } from './listDevices';
// iOS profiles
import { registerListProfilesTool } from './listProfiles';
import { registerListProjectDevicesTool } from './listProjectDevices';
import { registerListProjectsTool } from './listProjects';
import { registerListRolesTool } from './listRoles';
// Snapshots
import { registerListSnapshotsTool } from './listSnapshots';
import { registerListSupportedDevicesTool, registerListSupportedFirmwaresTool } from './listSupported';
import { registerListTeamsTool } from './listTeams';
// Admin
import { registerListUsersTool } from './listUsers';
import { registerLockDeviceTool } from './lockDevice';
import { registerPauseDeviceTool } from './pauseDevice';
import { registerRebootDeviceTool } from './rebootDevice';
import { registerRenameSnapshotTool } from './renameSnapshot';
import { registerRestoreSnapshotTool } from './restoreSnapshot';
import { registerRotateDeviceTool } from './rotateDevice';
import { registerRunAppTool } from './runApp';
import { registerRunMatrixTestTool } from './runMatrixTest';
import { registerSendInputTool } from './sendInput';
import { registerSendMessageTool } from './sendMessage';
import { registerSetGpioTool } from './setGpio';
import { registerSetPeripheralsTool } from './setPeripherals';
import { registerStartAssessmentMonitoringTool } from './startAssessmentMonitoring';
import { registerStartDeviceTool } from './startDevice';
import { registerStopAssessmentMonitoringTool } from './stopAssessmentMonitoring';
import { registerStopDeviceTool } from './stopDevice';
import { registerUninstallAppTool } from './uninstallApp';
import { registerUnlockDeviceTool } from './unlockDevice';
import { registerUnpauseDeviceTool } from './unpauseDevice';
import { registerUpdateDeviceTool } from './updateDevice';
// Projects (extended)
import { registerUpdateProjectTool } from './updateProject';
import { registerUploadFileTool } from './uploadFile';
import { registerWriteFileTool } from './writeFile';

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
  registerGetDeviceTool,
  registerGetDeviceStatusTool,
  registerGetImageMetadataTool,
  registerHelperTool,
  registerInstallAppTool,
  registerKillAppTool,
  registerListAppsTool,
  registerListAssessmentsTool,
  registerListDevicesTool,
  registerListProjectsTool,
  registerListSupportedDevicesTool,
  registerListSupportedFirmwaresTool,
  registerLockDeviceTool,
  registerPauseDeviceTool,
  registerRebootDeviceTool,
  registerRotateDeviceTool,
  registerRunAppTool,
  registerRunMatrixTestTool,
  registerSendInputTool,
  registerSendMessageTool,
  registerStartAssessmentMonitoringTool,
  registerStartDeviceTool,
  registerStopAssessmentMonitoringTool,
  registerStopDeviceTool,
  registerUninstallAppTool,
  registerUnlockDeviceTool,
  registerUnpauseDeviceTool,
  registerUpdateDeviceTool,
  registerUploadFileTool,
  // Snapshots
  registerListSnapshotsTool,
  registerCreateSnapshotTool,
  registerRestoreSnapshotTool,
  registerDeleteSnapshotTool,
  registerRenameSnapshotTool,
  // Network monitoring
  registerEnableNetworkMonitorTool,
  registerDisableNetworkMonitorTool,
  registerDownloadPcapTool,
  registerEnableExposedPortTool,
  registerDisableExposedPortTool,
  // Console & debugging
  registerGetConsoleLogTool,
  registerEnableCoreTraceTool,
  registerDisableCoreTraceTool,
  registerEnableHyperTraceTool,
  registerDisableHyperTraceTool,
  registerGetKernelPanicsTool,
  // System & configuration
  registerGetSystemPropertyTool,
  registerSetGpioTool,
  registerGetPeripheralsTool,
  registerSetPeripheralsTool,
  // Device files
  registerGetFileTool,
  registerDeleteFileTool,
  registerWriteFileTool,
  // iOS profiles
  registerListProfilesTool,
  registerInstallProfileTool,
  // Projects (extended)
  registerUpdateProjectTool,
  registerListProjectDevicesTool,
  registerGetVpnConfigTool,
  // Admin
  registerListUsersTool,
  registerCreateUserTool,
  registerDeleteUserTool,
  registerListTeamsTool,
  registerListRolesTool,
  registerAssignRoleTool,
};

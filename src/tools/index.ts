import { registerCreateDeviceTool } from "./createDevice";
import { registerDeleteDeviceTool } from "./deleteDevice";
import { registerListDevicesTool } from "./listDevices";
import { registerListProjectsTool } from "./listProjects";
import { registerListSupportedDevicesTool, registerListSupportedFirmwaresTool } from "./listSupported";
import { registerCreateProjectTool } from "./createProject";
import { registerDeleteProjectTool } from "./deleteProject";

export {
    registerCreateDeviceTool,
    registerCreateProjectTool,
    registerDeleteDeviceTool,
    registerDeleteProjectTool,
    registerListDevicesTool,
    registerListProjectsTool,
    registerListSupportedDevicesTool,
    registerListSupportedFirmwaresTool,
};
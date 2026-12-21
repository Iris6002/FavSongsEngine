const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("favSongsDesktop", {
  isDesktop: true,
  sendAudioState: (state) => ipcRenderer.send("audio:state", state),
  onAudioState: (cb) => {
    const listener = (_event, state) => cb(state);
    ipcRenderer.on("audio:state", listener);
    return () => ipcRenderer.removeListener("audio:state", listener);
  },
  sendWidgetCommand: (cmd) => ipcRenderer.send("widget:command", cmd),
  onWidgetCommand: (cb) => {
    const listener = (_event, cmd) => cb(cmd);
    ipcRenderer.on("widget:command", listener);
    return () => ipcRenderer.removeListener("widget:command", listener);
  },
  toggleWidget: () => ipcRenderer.send("widget:toggle"),
  onWidgetVisibility: (cb) => {
    const listener = (_event, visible) => cb(visible);
    ipcRenderer.on("widget:visibility", listener);
    return () => ipcRenderer.removeListener("widget:visibility", listener);
  },
  setWidgetPinMode: (mode) => ipcRenderer.send("widget:pin", mode),
  openMainWindow: () => ipcRenderer.send("main:open"),
  openUserDataFolder: () => ipcRenderer.send("system:openUserData"),
  updateTourPopover: (state) => ipcRenderer.send("tour:update", state),
  onTourState: (cb) => {
    const listener = (_event, state) => cb(state);
    ipcRenderer.on("tour:state", listener);
    return () => ipcRenderer.removeListener("tour:state", listener);
  },
  sendTourAction: (action) => ipcRenderer.send("tour:action", action),
  onTourAction: (cb) => {
    const listener = (_event, action) => cb(action);
    ipcRenderer.on("tour:action", listener);
    return () => ipcRenderer.removeListener("tour:action", listener);
  },
  sendTourCardSize: (size) => ipcRenderer.send("tour:resize", size),
});

import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  nativeImage,
  screen,
  shell,
  Tray,
} from "electron";
import path from "node:path";
import { pathToFileURL } from "node:url";

let mainWindow: BrowserWindow | null = null;
let widgetWindow: BrowserWindow | null = null;
let widgetHideTimer: ReturnType<typeof setTimeout> | null = null;
let widgetVisible = false;
let tray: Tray | null = null;
let isQuitting = false;
let serverPort = 3456;
let closeServer: (() => Promise<void>) | null = null;
let userDataDirPath = "";

const dynamicImport = new Function("p", "return import(p)") as (
  p: string
) => Promise<{
  startServer: (
    port?: number,
    customDistDir?: string
  ) => Promise<{ port: number; close: () => Promise<void> }>;
}>;

function createTrayIcon() {
  // 16x16 clean music-disc template icon (PNG data URL)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/></svg>`;
  const img = nativeImage.createFromDataURL(
    `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`
  );
  img.setTemplateImage(true);
  return img;
}

function createMainWindow() {
  const isMac = process.platform === "darwin";
  mainWindow = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    transparent: isMac,
    hasShadow: true,
    backgroundColor: isMac ? "#00000000" : "#F7F6F2",
    title: "FavSongsEngine",
    titleBarStyle: isMac ? "hiddenInset" : "default",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  void mainWindow.loadURL(`http://127.0.0.1:${serverPort}/`);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://") || url.startsWith("http://")) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.on("close", (e) => {
    if (!isQuitting) {
      e.preventDefault();
      mainWindow?.hide();
    }
  });
}

function createWidgetWindow() {
  const display = screen.getPrimaryDisplay();
  const { width: sw, height: sh } = display.workArea;
  const w = 380;
  const h = 210;

  widgetWindow = new BrowserWindow({
    width: w,
    height: h,
    x: sw - w - 24,
    y: sh - h - 24,
    transparent: true,
    frame: false,
    hasShadow: false,
    resizable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    backgroundColor: "#00000000",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  if (process.platform === "darwin") {
    widgetWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
    widgetWindow.setAlwaysOnTop(true, "floating");
  }

  void widgetWindow.loadURL(`http://127.0.0.1:${serverPort}/?mode=widget`);

  widgetWindow.webContents.on("did-finish-load", () => {
    widgetVisible = true;
    widgetWindow?.webContents.send("widget:visibility", true);
  });

  widgetWindow.on("closed", () => {
    widgetWindow = null;
    widgetVisible = false;
  });
}

function toggleWidgetWithAnimation() {
  if (widgetHideTimer) {
    clearTimeout(widgetHideTimer);
    widgetHideTimer = null;
  }
  if (!widgetWindow || widgetWindow.isDestroyed()) {
    createWidgetWindow();
    return;
  }
  if (widgetVisible && widgetWindow.isVisible()) {
    widgetVisible = false;
    widgetWindow.webContents.send("widget:visibility", false);
    widgetHideTimer = setTimeout(() => {
      if (!widgetVisible && widgetWindow && !widgetWindow.isDestroyed()) {
        widgetWindow.hide();
      }
      widgetHideTimer = null;
    }, 260);
  } else {
    widgetVisible = true;
    widgetWindow.showInactive();
    widgetWindow.webContents.send("widget:visibility", true);
  }
}

function createTray() {
  tray = new Tray(createTrayIcon());
  tray.setToolTip("FavSongsEngine — AI Music Taste Filter");

  const contextMenu = Menu.buildFromTemplate([
    {
      label: "Open FavSongsEngine",
      click: () => {
        mainWindow?.show();
        mainWindow?.focus();
      },
    },
    {
      label: "Toggle Vinyl Widget",
      click: () => toggleWidgetWithAnimation(),
    },
    { type: "separator" },
    {
      label: "Play / Pause",
      click: () => mainWindow?.webContents.send("widget:command", { type: "togglePlay" }),
    },
    {
      label: "Quick Hunt (5 Tracks)",
      click: () => mainWindow?.webContents.send("widget:command", { type: "quickHunt" }),
    },
    { type: "separator" },
    {
      label: "Open user-data Folder",
      click: () => {
        if (userDataDirPath) void shell.openPath(userDataDirPath);
      },
    },
    {
      label: "Quit",
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
}

app.whenReady().then(async () => {
  process.env.FAVSONGS_EMBEDDED = "1";
  userDataDirPath = app.isPackaged
    ? path.join(app.getPath("userData"), "user-data")
    : path.resolve(process.cwd(), "user-data");
  process.env.FAVSONGS_USER_DATA_DIR = userDataDirPath;

  const serverEntry = pathToFileURL(
    path.join(__dirname, "../dist-server/index.js")
  ).href;
  const distDir = path.join(__dirname, "../dist");

  const mod = await dynamicImport(serverEntry);
  const running = await mod.startServer(3456, distDir);
  serverPort = running.port;
  closeServer = running.close;

  createMainWindow();
  // Vinyl Widget defaults to OFF on launch; user can toggle it anytime from Sidebar or Tray
  try {
    createTray();
  } catch {
    // non-fatal if OS tray icon fails on Windows/Linux
  }

  ipcMain.on("audio:state", (_event, state) => {
    if (widgetWindow && !widgetWindow.isDestroyed()) {
      widgetWindow.webContents.send("audio:state", state);
    }
  });

  ipcMain.on("widget:command", (_event, cmd) => {
    if (cmd?.type === "openMain") {
      mainWindow?.show();
      mainWindow?.focus();
      return;
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("widget:command", cmd);
    }
  });

  ipcMain.on("widget:toggle", () => {
    toggleWidgetWithAnimation();
  });

  ipcMain.on("widget:pin", (_event, mode: "top" | "desktop") => {
    if (!widgetWindow || widgetWindow.isDestroyed()) return;
    if (mode === "top") {
      widgetWindow.setAlwaysOnTop(true, "floating");
    } else {
      widgetWindow.setAlwaysOnTop(false);
    }
  });

  ipcMain.on("main:open", () => {
    mainWindow?.show();
    mainWindow?.focus();
  });

  ipcMain.on("system:openUserData", () => {
    if (userDataDirPath) void shell.openPath(userDataDirPath);
  });
});

app.on("activate", () => {
  mainWindow?.show();
  mainWindow?.focus();
});

app.on("before-quit", async () => {
  isQuitting = true;
  if (closeServer) {
    try {
      await closeServer();
    } catch {
      // ignore
    }
  }
});

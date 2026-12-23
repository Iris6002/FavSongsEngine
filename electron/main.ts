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
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

let mainWindow: BrowserWindow | null = null;
let widgetWindow: BrowserWindow | null = null;
let tourWindow: BrowserWindow | null = null;
let widgetHideTimer: ReturnType<typeof setTimeout> | null = null;
let widgetVisible = false;
let lastTourState: {
  step: number;
  language: string;
  theme: string;
  dontShowAgain: boolean;
  placement: "right" | "bottom" | "top" | "left";
  targetRect: { left: number; top: number; width: number; height: number } | null;
} | null = null;
let tourCardSize = { width: 410, height: 420 };
const TOUR_SHADOW_PAD = 20;
let tray: Tray | null = null;
let isQuitting = false;
let serverPort = 3456;
let closeServer: (() => Promise<void>) | null = null;
let userDataDirPath = "";

function getWidgetStateFile(): string {
  return path.join(userDataDirPath, "widget-state.json");
}

function readSavedWidgetVisible(): boolean {
  try {
    if (!userDataDirPath) return false;
    const raw = fs.readFileSync(getWidgetStateFile(), "utf8");
    const parsed = JSON.parse(raw) as { visible?: boolean };
    return parsed?.visible === true;
  } catch {
    return false;
  }
}

function saveWidgetVisible(visible: boolean) {
  try {
    if (!userDataDirPath) return;
    fs.mkdirSync(userDataDirPath, { recursive: true });
    fs.writeFileSync(getWidgetStateFile(), JSON.stringify({ visible }), "utf8");
  } catch {
    // non-fatal
  }
}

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

  mainWindow.on("move", () => {
    if (lastTourState && tourWindow && !tourWindow.isDestroyed() && tourWindow.isVisible()) {
      positionTourWindow();
    }
  });

  mainWindow.on("resize", () => {
    if (lastTourState && tourWindow && !tourWindow.isDestroyed() && tourWindow.isVisible()) {
      positionTourWindow();
    }
  });

  mainWindow.on("hide", () => {
    if (tourWindow && !tourWindow.isDestroyed()) tourWindow.hide();
  });

  mainWindow.on("minimize", () => {
    if (tourWindow && !tourWindow.isDestroyed()) tourWindow.hide();
  });

  mainWindow.on("show", () => {
    if (lastTourState && tourWindow && !tourWindow.isDestroyed()) {
      positionTourWindow();
      tourWindow.showInactive();
    }
  });

  mainWindow.on("restore", () => {
    if (lastTourState && tourWindow && !tourWindow.isDestroyed()) {
      positionTourWindow();
      tourWindow.showInactive();
    }
  });

  mainWindow.on("close", (e) => {
    if (tourWindow && !tourWindow.isDestroyed()) tourWindow.hide();
    if (!isQuitting) {
      e.preventDefault();
      mainWindow?.hide();
    }
  });
}

type TourSide = "right" | "bottom" | "top" | "left";

function tourIntersectArea(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number }
) {
  const xOverlap = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const yOverlap = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return xOverlap * yOverlap;
}

function positionTourWindow() {
  if (!mainWindow || mainWindow.isDestroyed() || !tourWindow || tourWindow.isDestroyed() || !lastTourState) {
    return;
  }
  const contentBounds = mainWindow.getContentBounds();
  const workArea = screen.getDisplayMatching(contentBounds).workArea;
  const cardW = tourCardSize.width;
  const cardH = tourCardSize.height;
  const gap = 16;
  const margin = 12;

  const clamp = (x: number, y: number) => {
    const minX = workArea.x + margin;
    const maxX = Math.max(minX, workArea.x + workArea.width - cardW - margin);
    const minY = workArea.y + margin;
    const maxY = Math.max(minY, workArea.y + workArea.height - cardH - margin);
    return {
      x: Math.round(Math.min(Math.max(minX, x), maxX)),
      y: Math.round(Math.min(Math.max(minY, y), maxY)),
    };
  };

  const r = lastTourState.targetRect;
  const hole = r
    ? {
        x: contentBounds.x + r.left - 8,
        y: contentBounds.y + r.top - 8,
        w: r.width + 16,
        h: r.height + 16,
      }
    : null;

  let chosenPos: { x: number; y: number };
  if (!hole) {
    chosenPos = clamp(
      contentBounds.x + (contentBounds.width - cardW) / 2,
      contentBounds.y + (contentBounds.height - cardH) / 2
    );
  } else {
    const sides: TourSide[] = [
      lastTourState.placement,
      ...(["right", "left", "bottom", "top"] as TourSide[]).filter(
        (s) => s !== lastTourState?.placement
      ),
    ];

    const coordsFor = (side: TourSide) => {
      if (side === "right") return { x: hole.x + hole.w + gap, y: hole.y + hole.h / 2 - cardH / 2 };
      if (side === "left") return { x: hole.x - gap - cardW, y: hole.y + hole.h / 2 - cardH / 2 };
      if (side === "bottom") return { x: hole.x + hole.w / 2 - cardW / 2, y: hole.y + hole.h + gap };
      return { x: hole.x + hole.w / 2 - cardW / 2, y: hole.y - gap - cardH };
    };

    let found: { x: number; y: number } | null = null;
    for (const side of sides) {
      const raw = coordsFor(side);
      const clamped = clamp(raw.x, raw.y);
      const fitsExactly =
        raw.x >= workArea.x + margin &&
        raw.x + cardW <= workArea.x + workArea.width - margin &&
        raw.y >= workArea.y + margin &&
        raw.y + cardH <= workArea.y + workArea.height - margin;
      if (fitsExactly && tourIntersectArea({ x: clamped.x, y: clamped.y, w: cardW, h: cardH }, hole) === 0) {
        found = clamped;
        break;
      }
    }
    if (!found) {
      for (const side of sides) {
        const clamped = clamp(coordsFor(side).x, coordsFor(side).y);
        if (tourIntersectArea({ x: clamped.x, y: clamped.y, w: cardW, h: cardH }, hole) === 0) {
          found = clamped;
          break;
        }
      }
    }
    if (!found) {
      let minOverlap = Infinity;
      found = clamp(coordsFor(lastTourState.placement).x, coordsFor(lastTourState.placement).y);
      for (const side of sides) {
        const clamped = clamp(coordsFor(side).x, coordsFor(side).y);
        const area = tourIntersectArea({ x: clamped.x, y: clamped.y, w: cardW, h: cardH }, hole);
        if (area < minOverlap) {
          minOverlap = area;
          found = clamped;
        }
      }
    }
    chosenPos = found;
  }

  tourWindow.setBounds({
    x: Math.round(chosenPos.x - TOUR_SHADOW_PAD),
    y: Math.round(chosenPos.y - TOUR_SHADOW_PAD),
    width: Math.round(cardW + TOUR_SHADOW_PAD * 2),
    height: Math.round(cardH + TOUR_SHADOW_PAD * 2),
  });
}

function ensureTourWindow() {
  if (tourWindow && !tourWindow.isDestroyed()) return tourWindow;

  tourWindow = new BrowserWindow({
    width: tourCardSize.width + TOUR_SHADOW_PAD * 2,
    height: tourCardSize.height + TOUR_SHADOW_PAD * 2,
    parent: mainWindow || undefined,
    transparent: true,
    frame: false,
    hasShadow: false,
    resizable: false,
    skipTaskbar: true,
    show: false,
    backgroundColor: "#00000000",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  tourWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://") || url.startsWith("http://")) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });

  void tourWindow.loadURL(`http://127.0.0.1:${serverPort}/?mode=tour`);

  tourWindow.webContents.on("did-finish-load", () => {
    if (lastTourState && tourWindow && !tourWindow.isDestroyed()) {
      tourWindow.webContents.send("tour:state", lastTourState);
      positionTourWindow();
      tourWindow.showInactive();
    }
  });

  tourWindow.on("close", (e) => {
    if (lastTourState && !isQuitting) {
      e.preventDefault();
    }
  });

  tourWindow.on("closed", () => {
    tourWindow = null;
  });

  return tourWindow;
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
    if (!isQuitting) {
      saveWidgetVisible(false);
    }
  });
}

function toggleWidgetWithAnimation() {
  if (widgetHideTimer) {
    clearTimeout(widgetHideTimer);
    widgetHideTimer = null;
  }
  if (!widgetWindow || widgetWindow.isDestroyed()) {
    saveWidgetVisible(true);
    createWidgetWindow();
    return;
  }
  if (widgetVisible && widgetWindow.isVisible()) {
    widgetVisible = false;
    saveWidgetVisible(false);
    widgetWindow.webContents.send("widget:visibility", false);
    widgetHideTimer = setTimeout(() => {
      if (!widgetVisible && widgetWindow && !widgetWindow.isDestroyed()) {
        widgetWindow.hide();
      }
      widgetHideTimer = null;
    }, 260);
  } else {
    widgetVisible = true;
    saveWidgetVisible(true);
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
  process.env.FAVSONGS_BUNDLED_BIN_DIR = app.isPackaged
    ? path.join(process.resourcesPath, "bin")
    : path.resolve(process.cwd(), "build-bins");

  const serverEntry = pathToFileURL(
    path.join(__dirname, "../dist-server/index.js")
  ).href;
  const distDir = path.join(__dirname, "../dist");

  const mod = await dynamicImport(serverEntry);
  const running = await mod.startServer(3456, distDir);
  serverPort = running.port;
  closeServer = running.close;

  createMainWindow();
  // First-launch default is OFF; restore last user toggle state across launches
  if (readSavedWidgetVisible()) {
    createWidgetWindow();
  }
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

  ipcMain.on("tour:update", (_event, state) => {
    if (!state) {
      lastTourState = null;
      if (tourWindow && !tourWindow.isDestroyed()) {
        tourWindow.hide();
      }
      return;
    }
    lastTourState = state;
    const win = ensureTourWindow();
    if (!win.webContents.isLoading()) {
      win.webContents.send("tour:state", state);
      positionTourWindow();
      if (!win.isVisible()) {
        win.showInactive();
      }
    }
  });

  ipcMain.on("tour:resize", (_event, size: { width: number; height: number }) => {
    if (!size) return;
    tourCardSize = {
      width: Math.min(460, Math.max(320, Math.round(size.width))),
      height: Math.min(720, Math.max(220, Math.round(size.height))),
    };
    if (lastTourState && tourWindow && !tourWindow.isDestroyed()) {
      positionTourWindow();
    }
  });

  ipcMain.on("tour:action", (_event, action) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("tour:action", action);
    }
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

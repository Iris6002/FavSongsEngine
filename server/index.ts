import cors from "cors";
import express from "express";
import fs from "node:fs";
import type { Server } from "node:http";
import path from "node:path";
import { abortAllActiveJobs, apiRouter } from "./routes/api.js";
import { checkDependencies } from "./services/media.js";
import { initStorage } from "./services/storage.js";
import { ensureManagedTools } from "./services/tools.js";

export interface RunningServer {
  port: number;
  server: Server;
  close: () => Promise<void>;
}

export async function startServer(
  port = Number(process.env.PORT) || 3456,
  customDistDir?: string
): Promise<RunningServer> {
  initStorage();

  // Auto-install missing yt-dlp / ffmpeg in the background if neither bundled nor on PATH
  void checkDependencies().then((deps) => {
    if (!deps.ytDlp.available || !deps.ffmpeg.available) {
      void ensureManagedTools({
        installYtDlp: !deps.ytDlp.available,
        installFfmpeg: !deps.ffmpeg.available,
      });
    }
  });

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "2mb" }));

  app.use("/api", apiRouter);

  const distDir = customDistDir || path.resolve(process.cwd(), "dist");
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  return new Promise((resolve, reject) => {
    const server = app.listen(port, "127.0.0.1", () => {
      const addr = server.address();
      const actualPort = typeof addr === "object" && addr ? addr.port : port;
      console.log(`🎧 FavSongsEngine API listening on http://localhost:${actualPort}`);
      resolve({
        port: actualPort,
        server,
        close: () =>
          new Promise<void>((resClose) => {
            abortAllActiveJobs();
            server.close(() => resClose());
          }),
      });
    });
    server.on("error", reject);
  });
}

if (process.env.FAVSONGS_EMBEDDED !== "1") {
  void startServer();
}

import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === "production";

const ALLOWED_AUDIO_PREFIXES = [
  "https://verses.quran.com/",
  "https://everyayah.com/",
  "https://mirrors.quranicaudio.com/",
  "https://pub-ee9041af06e644c2932c50c137c28aef.r2.dev/",
  "https://mp3.duas.org/",
];

async function startServer() {
  const app = express();

  // Same-origin audio proxy so MP3 recitations from R2/Quran.com can be
  // cached as readable 200 OK Blobs in CacheStorage for 100% offline playback.
  app.get("/api/audio-proxy", async (req, res) => {
    const rawUrl = typeof req.query.url === "string" ? req.query.url : "";
    if (
      !rawUrl ||
      !ALLOWED_AUDIO_PREFIXES.some((prefix) => rawUrl.startsWith(prefix))
    ) {
      res.status(400).json({ error: "Invalid or unsupported audio URL." });
      return;
    }

    try {
      const upstream = await fetch(rawUrl);
      if (!upstream.ok) {
        res.status(upstream.status).json({ error: "Upstream audio fetch failed." });
        return;
      }

      const contentType = upstream.headers.get("content-type") || "audio/mpeg";
      const arrayBuffer = await upstream.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      res.setHeader("Content-Type", contentType);
      res.setHeader("Content-Length", String(buffer.length));
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.status(200).send(buffer);
    } catch {
      res.status(502).json({ error: "Failed to fetch upstream audio." });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(
      express.static(distDir, {
        maxAge: "7d",
        setHeaders(res, filePath) {
          if (filePath.endsWith("sw.js") || filePath.endsWith("index.html")) {
            res.setHeader("Cache-Control", "no-cache");
          }
        },
      })
    );
    app.get("/{*splat}", (_req, res) => {
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build not found");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();

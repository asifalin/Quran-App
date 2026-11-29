import express from "express";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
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
  "https://www.duas.org/",
  "https://shiavoice.com/",
  "https://static.rafed.net/",
  "https://www.nahjalbalagha.org/",
];

const ttsCache = new Map<string, Buffer>();
const TTS_CACHE_MAX = 800;

const audioProxyCache = new Map<string, { contentType: string; buf: Buffer }>();
const AUDIO_PROXY_CACHE_MAX = 80;
const AUDIO_PROXY_CACHE_LIMIT_BYTES = 600 * 1024;

function setTtsCache(key: string, buf: Buffer) {
  if (ttsCache.has(key)) {
    ttsCache.delete(key);
  } else if (ttsCache.size >= TTS_CACHE_MAX) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey !== undefined) {
      ttsCache.delete(oldestKey);
    }
  }
  ttsCache.set(key, buf);
}

function shiftPitchToMaleVoice(inputBuf: Buffer): Promise<Buffer> {
  return new Promise((resolve) => {
    try {
      const ff = spawn(
        "ffmpeg",
        [
          "-hide_banner",
          "-loglevel",
          "error",
          "-i",
          "pipe:0",
          "-af",
          "rubberband=pitch=0.74:formant=shifted",
          "-f",
          "mp3",
          "-b:a",
          "64k",
          "pipe:1",
        ],
        { stdio: ["pipe", "pipe", "ignore"] }
      );

      const chunks: Buffer[] = [];
      let settled = false;

      const finish = (out: Buffer) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(out);
      };

      const timer = setTimeout(() => {
        try {
          ff.kill("SIGKILL");
        } catch {
          // ignore
        }
        finish(inputBuf);
      }, 6000);

      ff.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
      ff.on("error", () => finish(inputBuf));
      ff.on("close", (code) => {
        if (code === 0 && chunks.length > 0) {
          finish(Buffer.concat(chunks));
        } else {
          finish(inputBuf);
        }
      });

      ff.stdin.on("error", () => {});
      ff.stdin.end(inputBuf);
    } catch {
      resolve(inputBuf);
    }
  });
}

function setAudioProxyCache(key: string, contentType: string, buf: Buffer) {
  if (buf.length === 0 || buf.length > AUDIO_PROXY_CACHE_LIMIT_BYTES) return;
  if (audioProxyCache.has(key)) {
    audioProxyCache.delete(key);
  } else if (audioProxyCache.size >= AUDIO_PROXY_CACHE_MAX) {
    const oldestKey = audioProxyCache.keys().next().value;
    if (oldestKey !== undefined) {
      audioProxyCache.delete(oldestKey);
    }
  }
  audioProxyCache.set(key, { contentType, buf });
}

async function startServer() {
  const app = express();

  // Streaming same-origin audio proxy with Range support & small-file memory cache
  app.get("/api/audio-proxy", async (req, res) => {
    const rawUrl = typeof req.query.url === "string" ? req.query.url : "";
    if (
      !rawUrl ||
      !ALLOWED_AUDIO_PREFIXES.some((prefix) => rawUrl.startsWith(prefix))
    ) {
      res.status(400).json({ error: "Invalid or unsupported audio URL." });
      return;
    }

    const hasRange = typeof req.headers.range === "string" && req.headers.range.length > 0;
    if (!hasRange) {
      const cachedAudio = audioProxyCache.get(rawUrl);
      if (cachedAudio) {
        res.setHeader("Content-Type", cachedAudio.contentType);
        res.setHeader("Content-Length", String(cachedAudio.buf.length));
        res.setHeader("Accept-Ranges", "bytes");
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        res.status(200).send(cachedAudio.buf);
        return;
      }
    }

    try {
      const forwardHeaders: Record<string, string> = {};
      if (hasRange) {
        forwardHeaders.Range = req.headers.range as string;
      }

      const upstream = await fetch(rawUrl, { headers: forwardHeaders });
      if (!upstream.ok && upstream.status !== 206) {
        res.status(upstream.status).json({ error: "Upstream audio fetch failed." });
        return;
      }

      const contentType = upstream.headers.get("content-type") || "audio/mpeg";
      const contentLength = upstream.headers.get("content-length");
      const contentRange = upstream.headers.get("content-range");
      const acceptRanges = upstream.headers.get("accept-ranges") || "bytes";

      res.setHeader("Content-Type", contentType);
      res.setHeader("Accept-Ranges", acceptRanges);
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      if (contentLength) res.setHeader("Content-Length", contentLength);
      if (contentRange) res.setHeader("Content-Range", contentRange);

      res.status(upstream.status);

      const numericLen = contentLength ? Number(contentLength) : 0;
      if (
        !hasRange &&
        upstream.status === 200 &&
        numericLen > 0 &&
        numericLen <= AUDIO_PROXY_CACHE_LIMIT_BYTES
      ) {
        const buf = Buffer.from(await upstream.arrayBuffer());
        setAudioProxyCache(rawUrl, contentType, buf);
        res.send(buf);
        return;
      }

      if (upstream.body) {
        const nodeStream = Readable.fromWeb(
          upstream.body as unknown as import("node:stream/web").ReadableStream
        );
        nodeStream.on("error", () => {
          if (!res.headersSent) {
            res.status(502).end();
          } else {
            res.end();
          }
        });
        nodeStream.pipe(res);
      } else {
        const arrayBuffer = await upstream.arrayBuffer();
        const buf = Buffer.from(arrayBuffer);
        if (!hasRange && upstream.status === 200) {
          setAudioProxyCache(rawUrl, contentType, buf);
        }
        res.send(buf);
      }
    } catch {
      if (!res.headersSent) {
        res.status(502).json({ error: "Failed to fetch upstream audio." });
      }
    }
  });

  // Reliable Arabic / Urdu / English TTS audio endpoint for Munajat & Duas
  app.get("/api/tts", async (req, res) => {
    const rawLang = typeof req.query.tl === "string" ? req.query.tl : "ar";
    const tl = rawLang === "ur" || rawLang === "en" ? rawLang : "ar";
    const rawText = typeof req.query.q === "string" ? req.query.q.trim() : "";

    if (!rawText || rawText.length > 300) {
      res.status(400).json({ error: "Invalid TTS query." });
      return;
    }

    const cacheKey = `male:${tl}:${rawText}`;
    const cached = ttsCache.get(cacheKey);
    if (cached) {
      res.setHeader("Content-Type", "audio/mpeg");
      res.setHeader("Content-Length", String(cached.length));
      res.setHeader("Cache-Control", "public, max-age=604800");
      res.status(200).send(cached);
      return;
    }

    try {
      const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(
        tl
      )}&q=${encodeURIComponent(rawText)}`;

      const upstream = await fetch(ttsUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
          Referer: "https://translate.google.com/",
        },
      });

      if (!upstream.ok) {
        res.status(upstream.status).json({ error: "Upstream TTS failed." });
        return;
      }

      const rawBuf = Buffer.from(await upstream.arrayBuffer());
      if (rawBuf.length === 0) {
        res.status(502).json({ error: "Empty TTS audio." });
        return;
      }

      const maleBuf = await shiftPitchToMaleVoice(rawBuf);
      setTtsCache(cacheKey, maleBuf);
      res.setHeader("Content-Type", "audio/mpeg");
      res.setHeader("Content-Length", String(maleBuf.length));
      res.setHeader("Cache-Control", "public, max-age=604800");
      res.status(200).send(maleBuf);
    } catch {
      res.status(502).json({ error: "TTS service unavailable." });
    }
  });

  // Never serve index.html for missing JSON data files
  app.use("/data", (req, res, next) => {
    const relPath = decodeURIComponent(req.path || "").replace(/^\/+/, "");
    const localFile = path.resolve(__dirname, "public", "data", relPath);
    if (!localFile.startsWith(path.resolve(__dirname, "public", "data"))) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    if (fs.existsSync(localFile) && fs.statSync(localFile).isFile()) {
      res.sendFile(localFile);
      return;
    }
    res.status(404).json({ error: "Data file not found" });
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

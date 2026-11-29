const AUDIO_CACHE_NAME = "quran-offline-audio-v1";
const DATA_CACHE_NAME = "quran-offline-data-v1";

const inFlightWarmUps = new Set<string>();
const memoryAudioBlobMap = new Map<string, string>();
const MEMORY_AUDIO_MAX = 40;

function rememberAudioBlobUrl(url: string, blobUrl: string) {
  if (memoryAudioBlobMap.has(url)) return;
  if (memoryAudioBlobMap.size >= MEMORY_AUDIO_MAX) {
    const oldestKey = memoryAudioBlobMap.keys().next().value;
    if (oldestKey !== undefined) {
      const oldUrl = memoryAudioBlobMap.get(oldestKey);
      if (oldUrl) URL.revokeObjectURL(oldUrl);
      memoryAudioBlobMap.delete(oldestKey);
    }
  }
  memoryAudioBlobMap.set(url, blobUrl);
}

function shouldUseAudioProxy(url: string): boolean {
  return (
    url.includes("r2.dev") ||
    url.includes("duas.org") ||
    url.includes("shiavoice.com") ||
    url.includes("rafed.net") ||
    url.includes("nahjalbalagha.org")
  );
}

/**
 * Synchronous, zero-latency audio source resolver for click handlers.
 * Calling new Audio(getImmediateAudioSrc(url)).play() synchronously preserves
 * mobile browser user-gesture activation and starts streaming immediately.
 */
export function getImmediateAudioSrc(url: string): string {
  const mem = memoryAudioBlobMap.get(url);
  if (mem) return mem;

  // Hydrate memory map in background from CacheStorage if available (never blocks play)
  if (typeof caches !== "undefined") {
    caches
      .open(AUDIO_CACHE_NAME)
      .then((cache) => cache.match(url))
      .then((res) => (res ? res.blob() : null))
      .then((blob) => {
        if (blob && blob.size > 0) {
          rememberAudioBlobUrl(url, URL.createObjectURL(blob));
        }
      })
      .catch(() => {});
  }

  const needsProxy = shouldUseAudioProxy(url);
  if (needsProxy) {
    return `/api/audio-proxy?url=${encodeURIComponent(url)}`;
  }
  return url;
}

async function fetchPlayableAudioResponse(url: string): Promise<Response | null> {
  const needsProxy = shouldUseAudioProxy(url);

  if (!needsProxy && url.includes("verses.quran.com")) {
    try {
      const direct = await fetch(url, { mode: "cors" });
      if (direct.ok) return direct;
    } catch {
      // Fall through to proxy
    }
  }

  try {
    const proxied = await fetch(
      `/api/audio-proxy?url=${encodeURIComponent(url)}`
    );
    if (proxied.ok) return proxied;
  } catch {
    // Ignore proxy failure
  }

  return null;
}

export async function getCachedAudioObjectUrl(
  url: string
): Promise<string | null> {
  const mem = memoryAudioBlobMap.get(url);
  if (mem) return mem;
  if (typeof caches === "undefined") return null;
  try {
    const cache = await caches.open(AUDIO_CACHE_NAME);
    const match = await cache.match(url);
    if (!match) return null;
    const blob = await match.blob();
    if (blob.size === 0) return null;
    const objUrl = URL.createObjectURL(blob);
    rememberAudioBlobUrl(url, objUrl);
    return objUrl;
  } catch {
    return null;
  }
}

export function warmAudioCache(url: string): void {
  if (
    typeof caches === "undefined" ||
    !navigator.onLine ||
    inFlightWarmUps.has(url) ||
    memoryAudioBlobMap.has(url)
  ) {
    return;
  }
  inFlightWarmUps.add(url);
  (async () => {
    try {
      const cache = await caches.open(AUDIO_CACHE_NAME);
      const existing = await cache.match(url);
      if (existing) {
        const blob = await existing.blob();
        if (blob.size > 0) {
          rememberAudioBlobUrl(url, URL.createObjectURL(blob));
        }
        return;
      }
      const res = await fetchPlayableAudioResponse(url);
      if (res && res.ok) {
        const buffer = await res.arrayBuffer();
        if (buffer.byteLength > 0) {
          const contentType = res.headers.get("content-type") || "audio/mpeg";
          const blob = new Blob([buffer], { type: contentType });
          rememberAudioBlobUrl(url, URL.createObjectURL(blob));
          await cache.put(
            url,
            new Response(buffer, {
              status: 200,
              headers: { "Content-Type": contentType },
            })
          );
        }
      }
    } catch {
      // ignore background warm failure
    } finally {
      inFlightWarmUps.delete(url);
    }
  })();
}

/**
 * Resolves an immediately playable audio URL without blocking on network download.
 */
export async function getFastAudioSource(
  url: string,
  warmInBackground = true
): Promise<{ src: string; revoke: boolean; fromCache: boolean }> {
  const mem = memoryAudioBlobMap.get(url);
  if (mem) {
    return { src: mem, revoke: false, fromCache: true };
  }

  const cachedUrl = await getCachedAudioObjectUrl(url);
  if (cachedUrl) {
    return { src: cachedUrl, revoke: false, fromCache: true };
  }

  const needsProxy = shouldUseAudioProxy(url);
  if (warmInBackground && !needsProxy && navigator.onLine) {
    warmAudioCache(url);
  }

  if (needsProxy) {
    return {
      src: `/api/audio-proxy?url=${encodeURIComponent(url)}`,
      revoke: false,
      fromCache: false,
    };
  }

  return { src: url, revoke: false, fromCache: false };
}

export async function fetchAndCacheAudioObjectUrl(
  url: string
): Promise<{ src: string; revoke: boolean; fromCache: boolean }> {
  return getFastAudioSource(url, true);
}

export async function countCachedAudioUrls(urls: string[]): Promise<number> {
  if (typeof caches === "undefined" || urls.length === 0) return 0;
  try {
    const cache = await caches.open(AUDIO_CACHE_NAME);
    let count = 0;
    for (const u of urls) {
      const match = await cache.match(u);
      if (match) count += 1;
    }
    return count;
  } catch {
    return 0;
  }
}

export async function downloadAudioListOffline(
  urls: string[],
  onProgress?: (done: number, total: number) => void
): Promise<number> {
  if (typeof caches === "undefined") {
    throw new Error("Offline Cache API is not supported in this browser.");
  }
  const cache = await caches.open(AUDIO_CACHE_NAME);
  let done = 0;
  const total = urls.length;

  for (const url of urls) {
    const existing = await cache.match(url);
    if (!existing) {
      const res = await fetchPlayableAudioResponse(url);
      if (!res || !res.ok) {
        throw new Error("Failed to download audio file.");
      }
      const buffer = await res.arrayBuffer();
      const contentType = res.headers.get("content-type") || "audio/mpeg";
      await cache.put(
        url,
        new Response(buffer, {
          status: 200,
          headers: { "Content-Type": contentType },
        })
      );
    }
    done += 1;
    onProgress?.(done, total);
  }

  return done;
}

export async function prefetchAllOfflineTextData(
  onProgress?: (done: number, total: number) => void
): Promise<number> {
  if (typeof caches === "undefined") return 0;
  const cache = await caches.open(DATA_CACHE_NAME);

  const duaIds = [
    "E31", "E24", "E19", "E20", "E18", "E34", "E29", "E30", "E11",
    "E27", "E28", "E35", "E26", "E33", "AA10", "AA12", "AC12", "A3",
    "G4", "AG14", "G1", "G2", "G3", "G13", "G11", "AG18", "G50",
    "G52", "G73", "AE3", "AP8", "AC1", "E14", "AS20", "H17", "AA5",
    "E4", "E8", "E10", "E15", "E21", "E1", "E6", "E9", "AA11", "E12",
    "AS31", "AS15", "AS24", "G51", "G53", "G55", "G56", "G59", "G60",
    "G12", "G14", "G75", "AH9", "AL1", "AQ5", "AL8", "AE17",
  ];

  const munajatIds = [
    ...Array.from({ length: 27 }, (_, i) => `H${i + 1}`),
    "Y4",
  ];
  const sahifaIds = Array.from({ length: 54 }, (_, i) => `AS${i + 1}`);
  const allDuaIds = Array.from(new Set([...duaIds, ...munajatIds, ...sahifaIds]));

  const urls: string[] = [
    "/",
    "/quran",
    "/duas",
    "/books",
    "/favorites",
    "/nahj",
    "/masail",
    "/qibla",
    "/calendar",
    "/tasbih",
    "/settings",
    "/data/juzs.json",
    "/data/zikr-index.json",
    "/data/nahj/khutab.json",
    "/data/nahj/kutub.json",
    "/data/nahj/hikam.json",
    "/data/masail/khamenei.json",
    "/data/masail/sistani.json",
    "/data/sections/taqibaat.json",
    "/data/sections/amaal.json",
    "/data/sections/months.json",
    "/data/sections/namaz.json",
    "/data/books/monthly-amaal.json",
    "/data/books/baqiyat-explain.json",
    "/data/books/tehzeeb.json",
    "/data/books/gunahan-e-kabira.json",
    "/data/books/14-sitare.json",
    "/data/books/250-sala-insan.json",
    "/data/books/risalat-al-huquq.json",
    "/data/books/ahadith.json",
    ...Array.from({ length: 114 }, (_, i) => `/data/surahs/${i + 1}.json`),
    ...allDuaIds.map((id) => `/data/duas/${id}.json`),
  ];

  let done = 0;
  const total = urls.length;
  const batchSize = 10;

  for (let i = 0; i < urls.length; i += batchSize) {
    const slice = urls.slice(i, i + batchSize);
    await Promise.all(
      slice.map(async (u) => {
        try {
          const hit = await cache.match(u);
          if (!hit) {
            const res = await fetch(u);
            if (res.ok) {
              await cache.put(u, res);
            }
          }
        } catch {
          // ignore individual failure
        } finally {
          done += 1;
          onProgress?.(done, total);
        }
      })
    );
  }

  return done;
}

export async function getOfflineTextSyncCount(): Promise<number> {
  if (typeof caches === "undefined") return 0;
  try {
    const cache = await caches.open(DATA_CACHE_NAME);
    const keys = await cache.keys();
    return keys.filter((k) => k.url.includes("/data/surahs/")).length;
  } catch {
    return 0;
  }
}

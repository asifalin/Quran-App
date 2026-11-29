import { speakSegmentText, stopSpeech } from "@/utils/speechPlayer";

export function cleanForTts(raw: string): string {
  return raw
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .replace(/[*_`#>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function splitIntoTtsChunks(raw: string, maxLen = 220): string[] {
  const cleaned = cleanForTts(raw);
  if (!cleaned) return [];
  if (cleaned.length <= maxLen) return [cleaned];

  const parts = cleaned.split(/(?<=[۔.!؟?؛\n])\s+/);
  const chunks: string[] = [];
  let buf = "";

  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;

    if (trimmed.length > maxLen) {
      if (buf) {
        chunks.push(buf.trim());
        buf = "";
      }
      const words = trimmed.split(/\s+/);
      let wordBuf = "";
      for (const w of words) {
        if ((wordBuf ? `${wordBuf} ${w}` : w).length <= maxLen) {
          wordBuf = wordBuf ? `${wordBuf} ${w}` : w;
        } else {
          if (wordBuf) chunks.push(wordBuf);
          wordBuf = w.length > maxLen ? w.slice(0, maxLen) : w;
        }
      }
      if (wordBuf) chunks.push(wordBuf);
    } else if ((buf ? `${buf} ${trimmed}` : trimmed).length <= maxLen) {
      buf = buf ? `${buf} ${trimmed}` : trimmed;
    } else {
      if (buf) chunks.push(buf.trim());
      buf = trimmed;
    }
  }

  if (buf.trim()) chunks.push(buf.trim());
  return chunks;
}

export function buildMaleTtsUrl(text: string, lang: "ar" | "ur" | "en"): string {
  return `/api/tts?tl=${encodeURIComponent(lang)}&q=${encodeURIComponent(text.slice(0, 290))}`;
}

export function prefetchMaleTtsChunk(text: string, lang: "ar" | "ur" | "en"): void {
  if (typeof navigator !== "undefined" && !navigator.onLine) return;
  const trimmed = cleanForTts(text);
  if (!trimmed) return;
  fetch(buildMaleTtsUrl(trimmed, lang)).catch(() => {});
}

export function playMaleTtsSingleChunk(
  chunkText: string,
  lang: "ar" | "ur" | "en",
  getSpeed: () => number,
  isCancelled: () => boolean,
  onAudioElement?: (audio: HTMLAudioElement | null) => void,
  nextChunkHint?: { text: string; lang: "ar" | "ur" | "en" }
): Promise<void> {
  return new Promise((resolve) => {
    const cleaned = cleanForTts(chunkText);
    if (!cleaned || isCancelled()) {
      resolve();
      return;
    }

    if (nextChunkHint) {
      prefetchMaleTtsChunk(nextChunkHint.text, nextChunkHint.lang);
    }

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      speakSegmentText(cleaned, lang, getSpeed(), isCancelled).then(resolve);
      return;
    }

    const url = buildMaleTtsUrl(cleaned, lang);
    const audio = new Audio(url);
    audio.preload = "auto";
    audio.playbackRate = getSpeed();
    onAudioElement?.(audio);

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      audio.onended = null;
      audio.onerror = null;
      onAudioElement?.(null);
      resolve();
    };

    const fallbackToSpeech = () => {
      if (settled) return;
      settled = true;
      audio.onended = null;
      audio.onerror = null;
      onAudioElement?.(null);
      if (isCancelled()) {
        resolve();
        return;
      }
      speakSegmentText(cleaned, lang, getSpeed(), isCancelled).then(resolve);
    };

    audio.onended = finish;
    audio.onerror = fallbackToSpeech;

    audio.play().catch(fallbackToSpeech);
  });
}

export async function playMaleTtsText(
  rawText: string,
  lang: "ar" | "ur" | "en",
  getSpeed: () => number,
  isCancelled: () => boolean,
  onAudioElement?: (audio: HTMLAudioElement | null) => void
): Promise<void> {
  const chunks = splitIntoTtsChunks(rawText, 220);
  for (let i = 0; i < chunks.length; i++) {
    if (isCancelled()) return;
    const nextHint =
      i + 1 < chunks.length ? { text: chunks[i + 1], lang } : undefined;
    await playMaleTtsSingleChunk(
      chunks[i],
      lang,
      getSpeed,
      isCancelled,
      onAudioElement,
      nextHint
    );
  }
}

export function stopMaleTtsSpeech(): void {
  stopSpeech();
}

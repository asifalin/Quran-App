export function isSpeechSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof SpeechSynthesisUtterance !== "undefined"
  );
}

export function stopSpeech(): void {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

function findBestVoice(langCode: "ar" | "en" | "ur"): SpeechSynthesisVoice | null {
  if (!isSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return null;

  const lowerPrefixes =
    langCode === "ar"
      ? ["ar-sa", "ar-eg", "ar-ae", "ar"]
      : langCode === "ur"
      ? ["ur-pk", "ur-in", "ur", "hi-in"]
      : ["en-us", "en-gb", "en"];

  for (const prefix of lowerPrefixes) {
    const match = voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (match) return match;
  }
  return null;
}

export function speakSegmentText(
  text: string,
  langCode: "ar" | "en" | "ur",
  rate: number,
  isCancelled: () => boolean
): Promise<void> {
  return new Promise((resolve) => {
    const cleaned = text.trim();
    if (!cleaned || !isSpeechSupported() || isCancelled()) {
      resolve();
      return;
    }

    const startSpeaking = () => {
      if (isCancelled()) {
        resolve();
        return;
      }

      try {
        try {
          if (window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          }
        } catch {
          // ignore
        }

        const utterance = new SpeechSynthesisUtterance(cleaned);
        utterance.lang =
          langCode === "ar" ? "ar-SA" : langCode === "ur" ? "ur-PK" : "en-US";
        utterance.rate = Math.min(2, Math.max(0.6, rate));

        const voice = findBestVoice(langCode);
        if (voice) {
          utterance.voice = voice;
        }

        let settled = false;
        const estMs = Math.max(4000, (cleaned.length * 110) / utterance.rate);
        const timer = window.setTimeout(() => {
          if (!settled) {
            settled = true;
            resolve();
          }
        }, Math.min(estMs, 45000));

        const finish = () => {
          window.clearTimeout(timer);
          if (settled) return;
          settled = true;
          resolve();
        };

        utterance.onend = finish;
        utterance.onerror = finish;

        window.speechSynthesis.speak(utterance);
      } catch {
        resolve();
      }
    };

    // Chrome/Android drops speak() if called synchronously right after cancel()
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
      window.setTimeout(startSpeaking, 65);
    } else {
      startSpeaking();
    }
  });
}

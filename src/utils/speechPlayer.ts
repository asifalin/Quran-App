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

const MALE_VOICE_KEYWORDS = [
  "hamed",
  "naayf",
  "asad",
  "salman",
  "maged",
  "tarik",
  "majed",
  "bassel",
  "shakir",
  "male",
  "david",
  "mark",
  "daniel",
  "guy",
  "george",
  "james",
  "rishi",
  "aaron",
  "ravi",
  "hemant",
  "madhur",
  "christopher",
  "eric",
  "andrew",
];

const FEMALE_VOICE_KEYWORDS = [
  "zariyah",
  "fatima",
  "salma",
  "laila",
  "rana",
  "uzma",
  "gul",
  "swara",
  "kalpana",
  "heera",
  "zira",
  "samantha",
  "victoria",
  "karen",
  "jenny",
  "aria",
  "female",
];

function isMaleVoiceName(name: string): boolean {
  const n = name.toLowerCase();
  if (FEMALE_VOICE_KEYWORDS.some((kw) => n.includes(kw))) return false;
  return MALE_VOICE_KEYWORDS.some((kw) => n.includes(kw));
}

function findBestVoice(langCode: "ar" | "en" | "ur"): {
  voice: SpeechSynthesisVoice | null;
  isMale: boolean;
} {
  if (!isSpeechSupported()) return { voice: null, isMale: false };
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return { voice: null, isMale: false };

  const lowerPrefixes =
    langCode === "ar"
      ? ["ar-sa", "ar-eg", "ar-ae", "ar"]
      : langCode === "ur"
      ? ["ur-pk", "ur-in", "ur", "hi-in"]
      : ["en-us", "en-gb", "en"];

  for (const prefix of lowerPrefixes) {
    const langMatches = voices.filter((v) =>
      v.lang.toLowerCase().startsWith(prefix)
    );
    if (langMatches.length === 0) continue;
    const maleMatch = langMatches.find((v) => isMaleVoiceName(v.name));
    if (maleMatch) return { voice: maleMatch, isMale: true };
  }

  for (const prefix of lowerPrefixes) {
    const match = voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (match) return { voice: match, isMale: isMaleVoiceName(match.name) };
  }
  return { voice: null, isMale: false };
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

        const { voice, isMale } = findBestVoice(langCode);
        if (voice) {
          utterance.voice = voice;
        }
        utterance.pitch = isMale ? 0.92 : 0.72;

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

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import pagesBg from "@/assets/images/pages.png";
import { useAppSettings } from "@/context/AppSettingsContext";
import { getZikrUrduTitle } from "@/data/zikrUrduTitles";
import {
  countCachedAudioUrls,
  downloadAudioListOffline,
  getImmediateAudioSrc,
  warmAudioCache,
} from "@/utils/offlineCache";
import { useSmartBack } from "@/utils/scrollRestore";
import {
  isSpeechSupported,
  speakSegmentText,
  stopSpeech,
} from "@/utils/speechPlayer";

type DuaSegment = {
  index: number;
  note?: string;
  arabic: string;
  transliteration?: string;
  english?: string;
  urdu?: string;
};

type DuaAudioTrack = {
  url: string;
  label: string;
  reciter?: string;
};

type VoiceQueueItem = {
  segIdx: number;
  tl: "ar" | "en" | "ur";
  text: string;
};

type CachedDuaPayload = {
  title: string;
  merits: string | null;
  urduIntro: string | null;
  segments: DuaSegment[];
  urduTitle: string | null;
  urduParagraphs: string[];
  urduProseLines: string[];
  englishProseLines: string[];
  tracks: DuaAudioTrack[];
};

const duaMemoryCache = new Map<string, CachedDuaPayload>();

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2] as const;

// Concise Urdu merits/introductions for major Duas & Ziyarat (replaces long English intros)
const URDU_MERITS_SUMMARY: Record<string, string> = {
  D1: "نمازِ واجب کے فوراً بعد دنیاوی مشاغل میں لگ جانے کے بجائے اللہ تعالیٰ کی بارگاہ میں ٹھہر کر دعا، ذکر اور تسبیحِ فاطمہ زہراؑ پڑھنا تعقیب کہلاتا ہے۔ روایات کے مطابق ہر تعقیب دعا ہے، اس سے رزق میں وسعت آتی ہے، نماز کی تکمیل ہوتی ہے اور ہزار رکعت نماز کا ثواب ملتا ہے۔",
  E9: "امام زین العابدینؑ سے منقول دعائے امان ہر قسم کے خوف، مصیبت، دشمن کے شر اور دنیا و آخرت کی سختیوں سے حفاظت اور دل کے سکون کے لیے نہایت مجرب دعا ہے۔",
  E18: "امام جعفر صادقؑ نے فرمایا کہ جو شخص چالیس صبح تک دعائے عہد پڑھے وہ امام زمانہ (عج) کے انصار میں شمار ہوگا اور اگر ظہور سے پہلے انتقال کر جائے تو اللہ اسے قبر سے زندہ فرمائے گا۔",
  E19: "امام زمانہ (عج) کی سلامتی اور ظہور کے لیے پڑھی جانے والی مشہور دعا (اللّٰهم کن لولیک الحجۃ بن الحسن) جو خصوصاً شبِ قدر اور ہر نماز کے بعد پڑھی جاتی ہے۔",
  E24: "دعائے توسل علامہ مجلسیؒ نے معتبر کتب سے نقل فرمائی ہے کہ چودہ معصومینؑ کے وسیلے سے اللہ کی بارگاہ میں دعا مانگنا قبولیتِ حاجات کا یقینی ذریعہ ہے۔",
  E26: "دعائے سمات جمعہ کے آخری اوقات میں پڑھی جاتی ہے، اس میں اسمِ اعظم شامل ہے اور امام محمد باقرؑ و امام جعفر صادقؑ سے اس کی عظیم فضیلت مروی ہے۔",
  E29: "دعائے جوشن کبیر میں اللہ تعالیٰ کے ایک ہزار اسمائے حسنیٰ ہیں جو حضرت جبرائیلؑ نے رسولِ اکرمﷺ کو جنگِ احد کے موقع پر بطورِ حفاظت تعلیم فرمائے۔",
  E31: "دعائے کمیل حضرت امیرالمؤمنین امام علیؑ نے اپنے صحابی کمیل بن زیاد کو شبِ برات اور ہر شبِ جمعہ کو پڑھنے کی تعلیم فرمائی؛ یہ بخششِ گناہ، دفعِ شر اور وسعتِ رزق کی عظیم دعا ہے۔",
  E34: "دعائے ندبہ عیدین اور ہر جمعہ کی صبح امام زمانہ (عج) کے فراق اور ظہور کے اشتیاق میں پڑھی جانے والی نہایت رقت انگیز دعا ہے۔",
  E35: "دعائے صباح امام علیؑ کی صبح کے وقت پڑھی جانے والی مشہور مناجات و دعا ہے۔",
  G1: "زیارتِ آلِ یٰسین امام زمانہ (عج) کی مشہور ترین زیارت ہے جو خود ناحیۂ مقدسہ سے صادر ہوئی ہے اور ہر وقت پڑھی جا سکتی ہے۔",
  G2: "زیارتِ امین اللہ امام علیؑ کی معتبر ترین زیارات میں سے ہے جسے امام زین العابدینؑ نے نجفِ اشرف میں روضۂ امیرالمؤمنینؑ پر پڑھا اور یہ تمام ائمہؑ کے لیے بھی پڑھی جاتی ہے۔",
  G3: "زیارتِ اربعین ۲۰ صفر کو شہدائے کربلا اور امام حسینؑ کی چہلم کے موقع پر پڑھی جاتی ہے؛ امام حسن عسکریؑ نے اسے مومن کی پانچ نشانیوں میں شمار فرمایا ہے۔",
  G4: "زیارتِ عاشوراء حدیثِ قدسی کی حیثیت رکھتی ہے۔ امام محمد باقرؑ نے فرمایا کہ جو شخص روزانہ خلوصِ نیت سے زیارتِ عاشوراء پڑھے، اللہ اس کے لیے ہزار حج و عمرہ کا ثواب لکھتا ہے اور اس کی حاجات پوری فرماتا ہے۔",
  G11: "زیارتِ ناحیہ مقدسہ امام زمانہ (عج) سے مروی کربلا کے شہداء اور امام حسینؑ کے مصائب پر مشتمل عظیم زیارت ہے۔",
  G13: "زیارتِ جامعہ کبیرہ امام علی نقیؑ سے مروی تمام چودہ معصومینؑ کی معرفت اور ولایت پر مشتمل سب سے جامع زیارت ہے۔",
  AG14: "زیارتِ وارث امام جعفر صادقؑ سے مروی امام حسینؑ کی مشہور ترین زیارت ہے جس میں آپؑ کو تمام انبیاءؑ کا وارث قرار دیا گیا ہے۔",
  AA10: "دعائے افتتاح ماہِ رمضان کی ہر رات پڑھی جانے والی دعا ہے جسے امام زمانہ (عج) نے تعلیم فرمایا۔",
  AA12: "دعائے ابو حمزہ ثمالی امام زین العابدینؑ ماہِ رمضان کی سحریوں میں تلاوت فرمایا کرتے تھے۔",
  AC12: "دعائے عرفہ ۹ ذی الحجہ کو میدانِ عرفات میں امام حسینؑ کی عظیم ترین مناجات و دعا ہے۔",
};

function hasArabic(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

function cleanText(raw: string): string {
  return raw
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .replace(/\r/g, "")
    .trim();
}

function isBismillahLine(text: string): boolean {
  const stripped = text
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
    .replace(/\u0671/g, "ا")
    .trim();
  return (
    stripped.length <= 90 &&
    (stripped.includes("بسم الله الرحمن الرحيم") ||
      stripped.includes("بسم اللہ الرحمن الرحیم") ||
      stripped.includes("خدا کے نام سے") ||
      stripped.includes("رحمتوں والے خدا کے نام") ||
      stripped.includes("بڑا مہربان نہایت رحم"))
  );
}

function splitTtsChunks(raw: string, maxLen = 160): string[] {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxLen) return [cleaned];

  const sentences = cleaned.split(/(?<=[.!?،؛۔])\s+/);
  const chunks: string[] = [];
  let buffer = "";

  const pushWordSplit = (part: string) => {
    const words = part.split(" ");
    let line = "";
    for (const w of words) {
      if (!w) continue;
      if ((line ? `${line} ${w}` : w).length <= maxLen) {
        line = line ? `${line} ${w}` : w;
      } else {
        if (line) chunks.push(line);
        line = w.length > maxLen ? w.slice(0, maxLen) : w;
      }
    }
    if (line) chunks.push(line);
  };

  for (const s of sentences) {
    const candidate = buffer ? `${buffer} ${s}` : s;
    if (candidate.length <= maxLen) {
      buffer = candidate;
    } else {
      if (buffer) {
        chunks.push(buffer);
        buffer = "";
      }
      if (s.length <= maxLen) {
        buffer = s;
      } else {
        pushWordSplit(s);
      }
    }
  }
  if (buffer) chunks.push(buffer);
  return chunks;
}

function parseDuaPayload(
  id: string,
  localJson: {
    title?: string;
    merits?: string | null;
    data?: string;
    urduSegments?: Record<string, string>;
    urduTitle?: string;
    urduParagraphs?: string[];
    tracks?: DuaAudioTrack[];
  }
): CachedDuaPayload {
  const rawData = localJson.data || "";
  const urduSegments = localJson.urduSegments || {};
  const lines = rawData
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const rawSegments: DuaSegment[] = [];
  let pendingNote: string | undefined;
  let current: DuaSegment | null = null;
  let segIndex = 0;

  for (const line of lines) {
    if (hasArabic(line)) {
      if (current) {
        rawSegments.push(current);
      }
      current = {
        index: segIndex,
        note: pendingNote,
        arabic: cleanText(line),
      };
      pendingNote = undefined;
      segIndex += 1;
    } else if (current) {
      if (!current.transliteration && !current.english) {
        current.transliteration = cleanText(line);
      } else if (!current.english) {
        current.english = cleanText(line);
      } else {
        pendingNote = pendingNote ? `${pendingNote} ${line}` : line;
      }
    } else {
      pendingNote = pendingNote ? `${pendingNote} ${line}` : line;
    }
  }

  if (current) {
    rawSegments.push(current);
  }

  // Detect if urduSegments["0"] is a pre-Bismillah Urdu introduction (like D2)
  let urduOffset = 0;
  let urduIntro: string | null = null;
  if (
    rawSegments.length > 0 &&
    isBismillahLine(rawSegments[0].arabic) &&
    urduSegments["0"] &&
    !isBismillahLine(urduSegments["0"]) &&
    urduSegments["1"] &&
    isBismillahLine(urduSegments["1"])
  ) {
    urduIntro = cleanText(urduSegments["0"]);
    urduOffset = 1;
  }

  const segments = rawSegments.map((seg) => {
    const rawUr = urduSegments[String(seg.index + urduOffset)];
    return {
      ...seg,
      note: seg.note ? cleanText(seg.note) : undefined,
      urdu: rawUr ? cleanText(rawUr) : undefined,
    };
  });

  const urduProseLines = Object.entries(urduSegments)
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .map(([, val]) => cleanText(val))
    .filter(Boolean);

  const englishProseLines = lines.map(cleanText).filter(Boolean);

  return {
    title: localJson.title || id,
    merits:
      typeof localJson.merits === "string" && localJson.merits.trim()
        ? cleanText(localJson.merits)
        : null,
    urduIntro,
    segments,
    urduTitle:
      typeof localJson.urduTitle === "string" ? localJson.urduTitle : null,
    urduParagraphs: Array.isArray(localJson.urduParagraphs)
      ? localJson.urduParagraphs.map(cleanText).filter(Boolean)
      : [],
    urduProseLines,
    englishProseLines,
    tracks: Array.isArray(localJson.tracks) ? localJson.tracks : [],
  };
}

function resolveBackPath(fromCat: string | null): string {
  if (!fromCat) return "/duas";
  if (fromCat.startsWith("book:")) {
    return `/books?book=${encodeURIComponent(fromCat.slice(5))}`;
  }
  return `/duas?cat=${encodeURIComponent(fromCat)}`;
}

export function DuaReaderPage() {
  const [searchParams] = useSearchParams();
  const id = searchParams.get("id") || "E31";
  const fromCat = searchParams.get("from");
  const { settings, isDuaFavorite, toggleFavoriteDua } = useAppSettings();
  const handleBack = useSmartBack(resolveBackPath(fromCat));

  const initialCached = duaMemoryCache.get(id) ?? null;

  const [payload, setPayload] = useState<CachedDuaPayload | null>(initialCached);
  const [loading, setLoading] = useState(!initialCached);
  const [error, setError] = useState<string | null>(null);

  const [lang, setLang] = useState<"en" | "ur" | "none">(() => {
    if (settings.defaultTranslation === "en") return "en";
    if (
      initialCached &&
      initialCached.segments.length === 0 &&
      initialCached.urduProseLines.length > 0
    ) {
      return "ur";
    }
    return settings.defaultTranslation;
  });
  const [showTranslit, setShowTranslit] = useState<boolean>(
    settings.showTransliteration
  );
  const [verseByVerse, setVerseByVerse] = useState(false);
  const [meritsExpanded, setMeritsExpanded] = useState(false);
  const [selectedTrackIdx, setSelectedTrackIdx] = useState(0);

  // Unified audio state (MP3 track when available, guaranteed audible TTS voice otherwise or on line tap)
  const [activeEngine, setActiveEngine] = useState<"mp3" | "voice">(
    initialCached && initialCached.tracks.length > 0 ? "mp3" : "voice"
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [isAudioLoading, setIsAudioLoading] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [audioExpanded, setAudioExpanded] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [activeSegmentIdx, setActiveSegmentIdx] = useState<number | null>(null);

  const [cachedTracksCount, setCachedTracksCount] = useState(0);
  const [downloadingAudio, setDownloadingAudio] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playTokenRef = useRef(0);
  const voiceQueueRef = useRef<VoiceQueueItem[]>([]);
  const voicePosRef = useRef(0);
  const segmentRefs = useRef<Record<number, HTMLElement | null>>({});

  const speedRef = useRef(playbackSpeed);
  speedRef.current = playbackSpeed;
  const langRef = useRef(lang);
  langRef.current = lang;

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  function stopAllAudio() {
    playTokenRef.current += 1;
    stopSpeech();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.oncanplay = null;
      audioRef.current.onplaying = null;
      audioRef.current.src = "";
      audioRef.current = null;
    }
    voiceQueueRef.current = [];
    voicePosRef.current = 0;
    setIsPlaying(false);
    setIsAudioLoading(false);
    setActiveSegmentIdx(null);
  }

  useEffect(() => {
    let mounted = true;
    setError(null);
    setAudioError(null);
    setSelectedTrackIdx(0);
    setDownloadingAudio(false);
    setMeritsExpanded(false);
    stopAllAudio();

    const cached = duaMemoryCache.get(id);
    if (cached) {
      setPayload(cached);
      setActiveEngine(cached.tracks.length > 0 ? "mp3" : "voice");
      if (
        cached.segments.length === 0 &&
        cached.urduProseLines.length > 0 &&
        settings.defaultTranslation !== "en"
      ) {
        setLang("ur");
      }
      setLoading(false);
      return () => {
        mounted = false;
        stopAllAudio();
      };
    }

    setPayload(null);
    setLoading(true);

    async function loadDua() {
      try {
        const localRes = await fetch(
          `/data/duas/${encodeURIComponent(id)}.json`
        );
        const contentType = localRes.headers.get("content-type") || "";
        if (!localRes.ok || !contentType.includes("json")) {
          throw new Error("یہ دعا یا زیارت فی الحال دستیاب نہیں ہے۔");
        }
        const localJson = await localRes.json();
        if (!mounted) return;
        const parsed = parseDuaPayload(id, localJson);
        duaMemoryCache.set(id, parsed);
        setPayload(parsed);
        setActiveEngine(parsed.tracks.length > 0 ? "mp3" : "voice");
        if (
          parsed.segments.length === 0 &&
          parsed.urduProseLines.length > 0 &&
          settings.defaultTranslation !== "en"
        ) {
          setLang("ur");
        }
        setLoading(false);
      } catch (e: unknown) {
        if (!mounted) return;
        setError(
          e instanceof Error
            ? e.message
            : "یہ دعا یا زیارت لوڈ نہیں ہو سکی۔"
        );
        setLoading(false);
      }
    }

    loadDua();

    return () => {
      mounted = false;
      stopAllAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (activeSegmentIdx === null) return;
    const el = segmentRefs.current[activeSegmentIdx];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [activeSegmentIdx]);

  const title = payload?.title ?? "لوڈ ہو رہا ہے…";
  const merits = payload?.merits ?? null;
  const segments = payload?.segments ?? [];
  const urduTitle = payload?.urduTitle ?? null;
  const urduParagraphs = payload?.urduParagraphs ?? [];
  const urduProseLines = payload?.urduProseLines ?? [];
  const englishProseLines = payload?.englishProseLines ?? [];
  const tracks = payload?.tracks ?? [];

  const displayUrduTitle = getZikrUrduTitle(id, title, urduTitle);
  const trackUrls = useMemo(() => tracks.map((t) => t.url), [tracks]);

  useEffect(() => {
    let mounted = true;
    if (trackUrls.length === 0) {
      setCachedTracksCount(0);
      return;
    }
    countCachedAudioUrls(trackUrls).then((count) => {
      if (mounted) setCachedTracksCount(count);
    });
    return () => {
      mounted = false;
    };
  }, [trackUrls]);

  async function handleSaveTracksOffline() {
    if (downloadingAudio || trackUrls.length === 0) return;
    setDownloadingAudio(true);
    setAudioError(null);
    try {
      const done = await downloadAudioListOffline(trackUrls);
      setCachedTracksCount(done);
    } catch {
      setAudioError(
        "آڈیو آف لائن محفوظ نہیں ہو سکا۔ انٹرنیٹ چیک کر کے دوبارہ کوشش کریں۔"
      );
    } finally {
      setDownloadingAudio(false);
    }
  }

  function playMp3Track(trackIndex: number) {
    const track = tracks[trackIndex];
    if (!track) return;

    if (audioRef.current && activeEngine === "mp3") {
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        setAudioError(null);
        audioRef.current.playbackRate = speedRef.current;
        audioRef.current
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => {
            setIsPlaying(false);
            setAudioError("آڈیو چلانے میں مسئلہ ہوا، دوبارہ Play دبائیں۔");
          });
      }
      return;
    }

    stopAllAudio();
    const token = ++playTokenRef.current;
    setActiveEngine("mp3");
    setAudioError(null);
    setIsAudioLoading(true);

    const immediateSrc = getImmediateAudioSrc(track.url);
    const audio = new Audio(immediateSrc);
    audio.preload = "auto";
    audio.playbackRate = speedRef.current;
    audioRef.current = audio;

    audio.onplaying = () => {
      if (audioRef.current !== audio || playTokenRef.current !== token) return;
      setIsAudioLoading(false);
      setIsPlaying(true);
      if (navigator.onLine) {
        warmAudioCache(track.url);
      }
    };

    audio.oncanplay = () => {
      if (audioRef.current === audio && playTokenRef.current === token) {
        setIsAudioLoading(false);
      }
    };

    audio.onended = () => {
      if (audioRef.current === audio && playTokenRef.current === token) {
        setIsPlaying(false);
      }
    };

    audio.onerror = () => {
      if (audioRef.current !== audio || playTokenRef.current !== token) return;
      setIsAudioLoading(false);
      setIsPlaying(false);
      if (segments.length > 0 && navigator.onLine) {
        playVoiceFromSegment(0, false);
      } else {
        setAudioError(
          navigator.onLine
            ? "MP3 آڈیو لوڈ نہیں ہو سکا۔ کسی عربی سطر پر ٹیپ کر کے آواز سنیں۔"
            : "یہ MP3 آف لائن محفوظ نہیں ہے۔"
        );
      }
    };

    audio
      .play()
      .then(() => {
        if (audioRef.current === audio && playTokenRef.current === token) {
          setIsAudioLoading(false);
          setIsPlaying(true);
        }
      })
      .catch(() => {
        if (audioRef.current !== audio || playTokenRef.current !== token) return;
        setIsAudioLoading(false);
        setIsPlaying(false);
        if (segments.length > 0) {
          playVoiceFromSegment(0, false);
        } else {
          setAudioError("آڈیو شروع کرنے کے لیے دوبارہ Play دبائیں۔");
        }
      });
  }

  function buildVoiceQueue(
    startIndex: number,
    arabicOnlyForTap: boolean
  ): VoiceQueueItem[] {
    const items: VoiceQueueItem[] = [];
    const curLang = langRef.current;

    if (segments.length === 0) {
      const prose =
        curLang === "en" && englishProseLines.length > 0
          ? englishProseLines
          : urduProseLines;
      const proseTl: "en" | "ur" = curLang === "en" ? "en" : "ur";
      for (let i = startIndex; i < prose.length; i++) {
        for (const chunk of splitTtsChunks(prose[i])) {
          items.push({ segIdx: i, tl: proseTl, text: chunk });
        }
      }
      return items;
    }

    for (let i = startIndex; i < segments.length; i++) {
      const seg = segments[i];
      for (const chunk of splitTtsChunks(seg.arabic)) {
        items.push({ segIdx: seg.index, tl: "ar", text: chunk });
      }
      if (!arabicOnlyForTap) {
        if (curLang === "en" && seg.english) {
          for (const chunk of splitTtsChunks(seg.english)) {
            items.push({ segIdx: seg.index, tl: "en", text: chunk });
          }
        } else if (curLang === "ur" && seg.urdu) {
          for (const chunk of splitTtsChunks(seg.urdu)) {
            items.push({ segIdx: seg.index, tl: "ur", text: chunk });
          }
        }
      }
    }

    if (
      !arabicOnlyForTap &&
      curLang === "ur" &&
      urduParagraphs.length > 0 &&
      segments.filter((s) => Boolean(s.urdu)).length <= 1 &&
      segments.length > 0
    ) {
      const lastIdx = segments[segments.length - 1].index;
      for (const para of urduParagraphs) {
        for (const chunk of splitTtsChunks(para)) {
          items.push({ segIdx: lastIdx, tl: "ur", text: chunk });
        }
      }
    }

    return items;
  }

  function playVoiceQueueItem(pos: number, token: number) {
    if (playTokenRef.current !== token) return;
    const queue = voiceQueueRef.current;

    if (pos < 0 || pos >= queue.length) {
      if (audioRef.current) {
        audioRef.current.onended = null;
        audioRef.current.onerror = null;
        audioRef.current.oncanplay = null;
        audioRef.current.onplaying = null;
        audioRef.current = null;
      }
      voiceQueueRef.current = [];
      voicePosRef.current = 0;
      setIsPlaying(false);
      setIsAudioLoading(false);
      setActiveSegmentIdx(null);
      return;
    }

    const item = queue[pos];
    voicePosRef.current = pos;
    setActiveSegmentIdx(item.segIdx);
    setAudioError(null);
    setIsAudioLoading(true);

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.oncanplay = null;
      audioRef.current.onplaying = null;
    }

    const ttsUrl = `/api/tts?tl=${item.tl}&q=${encodeURIComponent(item.text)}`;
    const audio = new Audio(ttsUrl);
    audio.preload = "auto";
    audio.playbackRate = speedRef.current;
    audioRef.current = audio;

    audio.onplaying = () => {
      if (audioRef.current !== audio || playTokenRef.current !== token) return;
      setIsAudioLoading(false);
      setIsPlaying(true);
      // Warm only the next single clip after current playback starts
      if (navigator.onLine && pos + 1 < queue.length) {
        const nextItem = queue[pos + 1];
        fetch(
          `/api/tts?tl=${nextItem.tl}&q=${encodeURIComponent(nextItem.text)}`
        ).catch(() => {});
      }
    };

    audio.oncanplay = () => {
      if (audioRef.current === audio && playTokenRef.current === token) {
        setIsAudioLoading(false);
      }
    };

    audio.onended = () => {
      if (audioRef.current === audio && playTokenRef.current === token) {
        playVoiceQueueItem(pos + 1, token);
      }
    };

    const handleFallbackToSpeech = async () => {
      if (playTokenRef.current !== token) return;
      if (isSpeechSupported()) {
        setIsAudioLoading(false);
        setIsPlaying(true);
        await speakSegmentText(
          item.text,
          item.tl,
          speedRef.current,
          () => playTokenRef.current !== token
        );
        if (playTokenRef.current === token) {
          playVoiceQueueItem(pos + 1, token);
        }
      } else {
        setIsAudioLoading(false);
        setIsPlaying(false);
        setAudioError(
          navigator.onLine
            ? "آواز چلانے میں مسئلہ ہوا۔ دوبارہ Play دبائیں۔"
            : "آواز سننے کے لیے انٹرنیٹ سے منسلک ہوں۔"
        );
      }
    };

    audio.onerror = () => {
      if (audioRef.current !== audio || playTokenRef.current !== token) return;
      void handleFallbackToSpeech();
    };

    audio
      .play()
      .then(() => {
        if (audioRef.current === audio && playTokenRef.current === token) {
          setIsAudioLoading(false);
          setIsPlaying(true);
        }
      })
      .catch(() => {
        if (audioRef.current !== audio || playTokenRef.current !== token) return;
        void handleFallbackToSpeech();
      });
  }

  function playVoiceFromSegment(startIndex: number, arabicOnlyForTap = false) {
    if (segments.length === 0 && urduProseLines.length === 0) return;

    stopAllAudio();
    const token = ++playTokenRef.current;
    const queue = buildVoiceQueue(startIndex, arabicOnlyForTap);
    if (queue.length === 0) return;

    setActiveEngine("voice");
    voiceQueueRef.current = queue;
    voicePosRef.current = 0;
    playVoiceQueueItem(0, token);
  }

  function handleToggleMainPlay() {
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        setAudioError(null);
        audioRef.current.playbackRate = speedRef.current;
        audioRef.current
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => {
            if (activeEngine === "voice" && voiceQueueRef.current.length > 0) {
              playVoiceQueueItem(voicePosRef.current, playTokenRef.current);
            } else {
              setIsPlaying(false);
              setAudioError("آڈیو دوبارہ چلانے کے لیے Play دبائیں۔");
            }
          });
      }
      return;
    }

    if (tracks.length > 0 && activeEngine === "mp3") {
      playMp3Track(selectedTrackIdx);
      return;
    }

    playVoiceFromSegment(activeSegmentIdx ?? 0, false);
  }

  function handleSegmentPlayClick(idx: number, arabicOnlyForTap = false) {
    if (
      activeEngine === "voice" &&
      activeSegmentIdx === idx &&
      audioRef.current
    ) {
      handleToggleMainPlay();
      return;
    }
    playVoiceFromSegment(idx, arabicOnlyForTap);
  }

  function handlePrevControl() {
    if (activeEngine === "mp3" && audioRef.current) {
      audioRef.current.currentTime = Math.max(
        0,
        audioRef.current.currentTime - 15
      );
      return;
    }
    const target = Math.max(0, (activeSegmentIdx ?? 0) - 1);
    playVoiceFromSegment(target, false);
  }

  function handleNextControl() {
    if (activeEngine === "mp3" && audioRef.current) {
      const dur = Number.isFinite(audioRef.current.duration)
        ? audioRef.current.duration
        : audioRef.current.currentTime + 15;
      audioRef.current.currentTime = Math.min(
        dur,
        audioRef.current.currentTime + 15
      );
      return;
    }
    const totalCount =
      segments.length > 0 ? segments.length : urduProseLines.length;
    const target = Math.min(totalCount - 1, (activeSegmentIdx ?? -1) + 1);
    playVoiceFromSegment(target, false);
  }

  function handleSelectTrack(idx: number) {
    setSelectedTrackIdx(idx);
    stopAllAudio();
    setActiveEngine("mp3");
    playMp3Track(idx);
  }

  function cycleSpeed() {
    const curIdx = SPEED_OPTIONS.indexOf(
      playbackSpeed as (typeof SPEED_OPTIONS)[number]
    );
    const next = SPEED_OPTIONS[(curIdx + 1) % SPEED_OPTIONS.length];
    setPlaybackSpeed(next);
  }

  const isProseOnly = segments.length === 0;
  const urduSegCount = segments.filter((s) => Boolean(s.urdu)).length;
  const hasFullUrduPanel = urduParagraphs.length > 0 && urduSegCount <= 1;
  const hasUrdu =
    urduSegCount > 0 || urduParagraphs.length > 0 || urduProseLines.length > 0;
  const duaSaved = isDuaFavorite(id);

  const hasTopBismillah =
    segments.length > 0 && isBismillahLine(segments[0].arabic);
  const topBismillah = hasTopBismillah ? segments[0] : null;
  const bodySegments = hasTopBismillah ? segments.slice(1) : segments;

  const urduIntroSummary =
    payload?.urduIntro || URDU_MERITS_SUMMARY[id] || null;
  const visibleIntroText = lang === "en" ? merits : urduIntroSummary;
  const isIntroRtl = lang !== "en";

  const isPausedState = !isPlaying && Boolean(audioRef.current);

  return (
    <div className="reader-container">
      <img src={pagesBg} alt="" className="reader-bg-image" />
      <main className="reader-content">
        <div className="reader-page">
          <header className="reader-header-fixed">
            <button
              type="button"
              className="reader-back-link"
              onClick={handleBack}
            >
              ← Back
            </button>
            <button
              type="button"
              className={`header-fav-btn${duaSaved ? " active" : ""}`}
              onClick={() => toggleFavoriteDua({ id, title: displayUrduTitle })}
              aria-label={
                duaSaved ? "Remove from Favorites" : "Save to Favorites"
              }
            >
              {duaSaved ? "♥ Saved" : "♡ Favorite"}
            </button>
            <h1 className="reader-header-title dua-reader-title-ur" dir="rtl">
              {displayUrduTitle}
            </h1>
            {title && title !== displayUrduTitle && (
              <p className="reader-header-meta">{title}</p>
            )}
          </header>

          {loading && <p className="status-text">لوڈ ہو رہا ہے…</p>}
          {error && (
            <div className="glass-panel" style={{ textAlign: "center" }}>
              <p className="status-text" dir="rtl">
                {error}
              </p>
            </div>
          )}

          {!loading && !error && payload && (
            <>
              <div className="selector-row" role="group" aria-label="Language">
                {!isProseOnly && (
                  <button
                    type="button"
                    onClick={() => setLang("none")}
                    className={`selector-button${
                      lang === "none" ? " active" : ""
                    }`}
                  >
                    صرف عربی
                  </button>
                )}
                {hasUrdu && (
                  <button
                    type="button"
                    onClick={() => setLang("ur")}
                    className={`selector-button${lang === "ur" ? " active" : ""}`}
                  >
                    اردو
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setLang("en")}
                  className={`selector-button${lang === "en" ? " active" : ""}`}
                >
                  English
                </button>
                {!isProseOnly && (
                  <button
                    type="button"
                    onClick={() => setShowTranslit((v) => !v)}
                    className={`selector-button${showTranslit ? " active" : ""}`}
                  >
                    تلفظ
                  </button>
                )}
              </div>

              <div className="audio-bar-compact">
                <div className="audio-compact-main">
                  <button
                    type="button"
                    className="audio-step-btn"
                    aria-label={
                      activeEngine === "mp3" ? "Rewind 15s" : "Previous Line"
                    }
                    disabled={
                      activeEngine === "mp3"
                        ? !audioRef.current
                        : activeSegmentIdx === null || activeSegmentIdx <= 0
                    }
                    onClick={handlePrevControl}
                  >
                    ⏮
                  </button>

                  <button
                    type="button"
                    className="audio-play-pill"
                    onClick={handleToggleMainPlay}
                  >
                    <span className="audio-play-arrow" aria-hidden="true">
                      {isAudioLoading ? "⏳" : isPlaying ? "⏸" : "▶"}
                    </span>
                    <span>
                      {isAudioLoading
                        ? "لوڈ ہو رہا ہے…"
                        : isPlaying
                        ? "Pause"
                        : isPausedState
                        ? "Resume"
                        : "Play"}
                    </span>
                  </button>

                  <button
                    type="button"
                    className="audio-step-btn"
                    aria-label={
                      activeEngine === "mp3" ? "Forward 15s" : "Next Line"
                    }
                    disabled={
                      activeEngine === "mp3"
                        ? !audioRef.current
                        : activeSegmentIdx === null ||
                          activeSegmentIdx >=
                            (isProseOnly
                              ? urduProseLines.length
                              : segments.length) -
                              1
                    }
                    onClick={handleNextControl}
                  >
                    ⏭
                  </button>

                  <button
                    type="button"
                    className="audio-speed-chip"
                    onClick={cycleSpeed}
                    title="Change Playback Speed"
                  >
                    {playbackSpeed}x
                  </button>

                  <button
                    type="button"
                    className={`audio-expand-arrow${
                      audioExpanded ? " open" : ""
                    }`}
                    onClick={() => setAudioExpanded((v) => !v)}
                    aria-expanded={audioExpanded}
                    aria-label="Audio Options"
                    title="More audio options"
                  >
                    ▾
                  </button>
                </div>

                <p className="audio-compact-meta">
                  {activeEngine === "mp3" && tracks[selectedTrackIdx]
                    ? tracks[selectedTrackIdx].reciter ||
                      tracks[selectedTrackIdx].label
                    : activeSegmentIdx !== null
                    ? `سطر ${activeSegmentIdx + 1}/${
                        isProseOnly ? urduProseLines.length : segments.length
                      }`
                    : "سننے کے لیے ▶ یا کسی عربی سطر پر ٹیپ کریں"}
                </p>

                {audioExpanded && (
                  <div className="audio-compact-drawer">
                    <div
                      className="audio-speed-row"
                      role="group"
                      aria-label="Playback Speed"
                    >
                      <span className="audio-speed-label">Speed:</span>
                      {SPEED_OPTIONS.map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => setPlaybackSpeed(spd)}
                          className={`surah-nav-btn${
                            playbackSpeed === spd ? " active-pill" : ""
                          }`}
                        >
                          {spd}x
                        </button>
                      ))}
                    </div>

                    <div className="audio-controls-row">
                      {(isPlaying || audioRef.current) && (
                        <button
                          type="button"
                          className="surah-nav-btn"
                          onClick={stopAllAudio}
                        >
                          ⏹ ری سیٹ
                        </button>
                      )}
                      {!isProseOnly && (
                        <button
                          type="button"
                          className={`surah-nav-btn${
                            verseByVerse ? " active-pill" : ""
                          }`}
                          onClick={() => setVerseByVerse((v) => !v)}
                        >
                          {verseByVerse ? "ملا کر پڑھیں" : "سطر بہ سطر"}
                        </button>
                      )}
                      {tracks.length > 0 && (
                        <button
                          type="button"
                          className={`surah-nav-btn${
                            cachedTracksCount >= trackUrls.length
                              ? " active-pill"
                              : ""
                          }`}
                          disabled={
                            downloadingAudio ||
                            cachedTracksCount >= trackUrls.length
                          }
                          onClick={handleSaveTracksOffline}
                        >
                          {downloadingAudio
                            ? "محفوظ ہو رہا ہے…"
                            : cachedTracksCount >= trackUrls.length
                            ? "آف لائن محفوظ ✓"
                            : "آف لائن محفوظ کریں"}
                        </button>
                      )}
                    </div>

                    {tracks.length > 1 && (
                      <div className="reciter-pills">
                        {tracks.map((t, idx) => (
                          <button
                            key={t.url}
                            type="button"
                            onClick={() => handleSelectTrack(idx)}
                            className={`surah-nav-btn${
                              selectedTrackIdx === idx && activeEngine === "mp3"
                                ? " active-pill"
                                : ""
                            }`}
                          >
                            {t.reciter || t.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {audioError && <p className="audio-error-text">{audioError}</p>}
              </div>

              {visibleIntroText && (
                <button
                  type="button"
                  className={`merits-card clickable${
                    isIntroRtl ? " rtl" : ""
                  }`}
                  onClick={() => setMeritsExpanded((v) => !v)}
                  dir={isIntroRtl ? "rtl" : "ltr"}
                  aria-expanded={meritsExpanded}
                >
                  <p
                    className={`merits-text${
                      isIntroRtl ? " rtl" : ""
                    }${!meritsExpanded ? " clamped" : ""}`}
                  >
                    {visibleIntroText}
                  </p>
                  <span className="merits-toggle-hint">
                    {meritsExpanded
                      ? isIntroRtl
                        ? "کم کریں ▴"
                        : "Show less ▴"
                      : isIntroRtl
                      ? "مزید پڑھیں ▾"
                      : "Read more ▾"}
                  </span>
                </button>
              )}

              {isProseOnly ? (
                <section
                  className={`prose-reader-card${
                    lang === "en" && englishProseLines.length > 0 ? "" : " rtl"
                  }`}
                  dir={
                    lang === "en" && englishProseLines.length > 0
                      ? "ltr"
                      : "rtl"
                  }
                  lang={lang === "en" ? "en" : "ur"}
                >
                  {(lang === "en" && englishProseLines.length > 0
                    ? englishProseLines
                    : urduProseLines.length > 0
                    ? urduProseLines
                    : englishProseLines
                  ).map((line, i) => (
                    <p
                      key={i}
                      ref={(el) => {
                        segmentRefs.current[i] = el;
                      }}
                      className={`prose-reader-para${
                        lang !== "en" && urduProseLines.length > 0
                          ? " rtl"
                          : ""
                      }${
                        activeEngine === "voice" && activeSegmentIdx === i
                          ? " active"
                          : ""
                      }`}
                      onClick={() => handleSegmentPlayClick(i, false)}
                    >
                      {line}
                    </p>
                  ))}
                </section>
              ) : (
                <>
                  {lang === "ur" && hasFullUrduPanel && (
                    <div className="urdu-jump-bar" dir="rtl" lang="ur">
                      <span>
                        {urduTitle
                          ? `${urduTitle} — مکمل اردو ترجمہ`
                          : "مکمل اردو ترجمہ دستیاب ہے"}
                      </span>
                      <button
                        type="button"
                        className="surah-nav-btn active-pill"
                        onClick={() => {
                          document
                            .getElementById("full-urdu-translation")
                            ?.scrollIntoView({
                              behavior: "smooth",
                              block: "start",
                            });
                        }}
                      >
                        اردو ترجمہ پڑھیں ↓
                      </button>
                    </div>
                  )}

                  {topBismillah && (
                    <article
                      ref={(el) => {
                        segmentRefs.current[topBismillah.index] = el;
                      }}
                      className={`bismillah-card${
                        activeEngine === "voice" &&
                        activeSegmentIdx === topBismillah.index
                          ? " active"
                          : ""
                      }`}
                    >
                      <p
                        className="bismillah-arabic"
                        dir="rtl"
                        lang="ar"
                        role="button"
                        tabIndex={0}
                        onClick={() =>
                          handleSegmentPlayClick(topBismillah.index, false)
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleSegmentPlayClick(topBismillah.index, false);
                          }
                        }}
                      >
                        {topBismillah.arabic}
                      </p>
                      {showTranslit && topBismillah.transliteration && (
                        <p
                          className="dua-translit"
                          style={{ textAlign: "center" }}
                        >
                          {topBismillah.transliteration}
                        </p>
                      )}
                      {lang === "en" && topBismillah.english && (
                        <p className="bismillah-translation">
                          {topBismillah.english}
                        </p>
                      )}
                      {lang === "ur" && topBismillah.urdu && (
                        <p
                          className="bismillah-translation rtl"
                          dir="rtl"
                          lang="ur"
                        >
                          {topBismillah.urdu}
                        </p>
                      )}
                    </article>
                  )}

                  {!verseByVerse ? (
                    <>
                      <div className="mushaf-flow" dir="rtl" lang="ar">
                        {bodySegments.map((seg, i) => {
                          const isActive =
                            activeEngine === "voice" &&
                            activeSegmentIdx === seg.index;
                          return (
                            <span
                              key={seg.index}
                              ref={(el) => {
                                segmentRefs.current[seg.index] = el;
                              }}
                              className={`mushaf-ayah-inline${
                                isActive ? " active" : ""
                              }`}
                            >
                              <span
                                className="mushaf-ayah-text"
                                role="button"
                                tabIndex={0}
                                onClick={() =>
                                  handleSegmentPlayClick(seg.index, false)
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    handleSegmentPlayClick(seg.index, false);
                                  }
                                }}
                                title="سننے کے لیے ٹیپ کریں"
                              >
                                {seg.arabic}
                              </span>
                              {i < bodySegments.length - 1 && (
                                <span className="mushaf-ayah-num">۞</span>
                              )}{" "}
                            </span>
                          );
                        })}
                      </div>

                      {showTranslit && (
                        <div className="mushaf-translation-flow">
                          {bodySegments.map((seg) =>
                            seg.transliteration ? (
                              <span
                                key={seg.index}
                                className={`mushaf-trans-inline${
                                  activeEngine === "voice" &&
                                  activeSegmentIdx === seg.index
                                    ? " active"
                                    : ""
                                }`}
                                onClick={() =>
                                  handleSegmentPlayClick(seg.index, false)
                                }
                              >
                                {seg.transliteration}{" "}
                              </span>
                            ) : null
                          )}
                        </div>
                      )}

                      {lang === "en" && (
                        <div className="mushaf-translation-flow" lang="en">
                          {bodySegments.map((seg, i) =>
                            seg.english ? (
                              <span
                                key={seg.index}
                                className={`mushaf-trans-inline${
                                  activeEngine === "voice" &&
                                  activeSegmentIdx === seg.index
                                    ? " active"
                                    : ""
                                }`}
                                onClick={() =>
                                  handleSegmentPlayClick(seg.index, false)
                                }
                              >
                                <span className="mushaf-trans-num">
                                  ({i + 1})
                                </span>{" "}
                                {seg.english}{" "}
                              </span>
                            ) : null
                          )}
                        </div>
                      )}

                      {lang === "ur" && !hasFullUrduPanel && (
                        <div
                          className="mushaf-translation-flow rtl"
                          dir="rtl"
                          lang="ur"
                        >
                          {bodySegments.map((seg, i) =>
                            seg.urdu ? (
                              <span
                                key={seg.index}
                                className={`mushaf-trans-inline${
                                  activeEngine === "voice" &&
                                  activeSegmentIdx === seg.index
                                    ? " active"
                                    : ""
                                }`}
                                onClick={() =>
                                  handleSegmentPlayClick(seg.index, false)
                                }
                              >
                                <span className="mushaf-trans-num">
                                  ({i + 1})
                                </span>{" "}
                                {seg.urdu}{" "}
                              </span>
                            ) : null
                          )}
                        </div>
                      )}
                    </>
                  ) : (
                    bodySegments.map((seg) => {
                      const isActive =
                        activeEngine === "voice" &&
                        activeSegmentIdx === seg.index;
                      return (
                        <article
                          key={seg.index}
                          ref={(el) => {
                            segmentRefs.current[seg.index] = el;
                          }}
                          className={`verse-card${isActive ? " active" : ""}`}
                        >
                          {lang === "en" && seg.note && (
                            <p className="dua-note-badge">{seg.note}</p>
                          )}
                          <div className="verse-arabic-row">
                            <span
                              className="verse-arabic-text clickable-arabic"
                              dir="rtl"
                              lang="ar"
                              role="button"
                              tabIndex={0}
                              onClick={() =>
                                handleSegmentPlayClick(seg.index, true)
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  handleSegmentPlayClick(seg.index, true);
                                }
                              }}
                              title="عربی آواز سننے کے لیے ٹیپ کریں"
                            >
                              {seg.arabic}
                            </span>
                            <div className="verse-actions">
                              <button
                                type="button"
                                className={`verse-play-btn${
                                  isActive && isPlaying ? " playing" : ""
                                }`}
                                onClick={() =>
                                  handleSegmentPlayClick(seg.index, false)
                                }
                                aria-label={
                                  isActive && isPlaying
                                    ? "Pause line"
                                    : "Play line"
                                }
                              >
                                {isActive && isPlaying ? "⏸" : "▶"}
                              </button>
                            </div>
                          </div>
                          {showTranslit && seg.transliteration && (
                            <p
                              className="dua-translit"
                              style={{ textAlign: "center" }}
                            >
                              {seg.transliteration}
                            </p>
                          )}
                          {lang === "en" && seg.english && (
                            <p
                              className="verse-translation"
                              style={{ textAlign: "center" }}
                            >
                              {seg.english}
                            </p>
                          )}
                          {lang === "ur" && seg.urdu && (
                            <p
                              className="verse-translation rtl dua-centered-ur"
                              dir="rtl"
                              lang="ur"
                            >
                              {seg.urdu}
                            </p>
                          )}
                        </article>
                      );
                    })
                  )}

                  {lang === "ur" && hasFullUrduPanel && (
                    <section
                      id="full-urdu-translation"
                      className="glass-panel nahj-translation-box rtl dua-centered-panel"
                      dir="rtl"
                      lang="ur"
                      aria-label="Complete Urdu Translation"
                    >
                      <div className="nahj-translation-label">
                        {urduTitle
                          ? `اردو ترجمہ — ${urduTitle}`
                          : "مکمل اردو ترجمہ"}
                      </div>
                      {urduParagraphs.map((para, idx) => (
                        <p
                          key={idx}
                          className="verse-translation rtl dua-centered-ur"
                        >
                          {para}
                        </p>
                      ))}
                    </section>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}

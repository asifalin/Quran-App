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
  cleanForTts,
  playMaleTtsSingleChunk,
  splitIntoTtsChunks,
  stopMaleTtsSpeech,
} from "@/utils/maleTtsPlayer";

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

// Complete Urdu merits & explanations for Duas, Ziyarat & Baqiyat al-Salihat
const URDU_MERITS_SUMMARY: Record<string, string> = {
  D1: "نمازِ واجب کے فوراً بعد دنیاوی مشاغل میں لگ جانے کے بجائے اللہ تعالیٰ کی بارگاہ میں ٹھہر کر دعا، ذکر اور تسبیحِ فاطمہ زہراؑ پڑھنا تعقیب کہلاتا ہے۔ روایات کے مطابق ہر تعقیب دعا ہے، اس سے رزق میں وسعت آتی ہے، نماز کی تکمیل ہوتی ہے اور ہزار رکعت نماز کا ثواب ملتا ہے۔",
  E9: "امام زین العابدینؑ سے منقول دعائے امان ہر قسم کے خوف، مصیبت، دشمن کے شر اور دنیا و آخرت کی سختیوں سے حفاظت اور دل کے سکون کے لیے نہایت مجرب دعا ہے۔",
  E10: "دعائے عشرات صبح و شام پڑھی جانے والی نہایت عظیم دعا ہے جس میں دس بار تسبیحات و اذکار شامل ہیں۔ احادیث میں آیا ہے کہ اس کے پڑھنے سے انسان شیاطین کے شر سے محفوظ رہتا ہے اور نامۂ اعمال میں عظیم نیکیاں لکھی جاتی ہیں۔",
  E11: "دعائے یستشیر رسولِ اکرمﷺ نے حضرت علیؑ کو تعلیم فرمائی اور فرمایا کہ یہ عرشِ الٰہی کے خزانوں میں سے ہے؛ اس کے پڑھنے والے کے تمام جائز مقاصد پورے ہوتے ہیں اور قلب کو نورانیت حاصل ہوتی ہے۔",
  E14: "حدیثِ کساء پنجتنِ پاکؑ (رسولِ خداﷺ، امام علیؑ، حضرت فاطمہ زہراؑ، امام حسنؑ و امام حسینؑ) کی عظیم ترین فضیلت، عصمت اور تطہیر کا مستند بیان ہے۔ جس محفل میں یہ حدیث پڑھی جائے وہاں رحمتِ الٰہی نازل ہوتی ہے، غم دور ہوتے ہیں اور حاجات پوری ہوتی ہیں۔",
  E18: "امام جعفر صادقؑ نے فرمایا کہ جو شخص چالیس صبح تک دعائے عہد پڑھے وہ امام زمانہ (عج) کے انصار میں شمار ہوگا اور اگر ظہور سے پہلے انتقال کر جائے تو اللہ اسے قبر سے زندہ فرمائے گا۔",
  E19: "امام زمانہ (عج) کی سلامتی اور ظہور کے لیے پڑھی جانے والی مشہور دعا (اللّٰهم کن لولیک الحجۃ بن الحسن) جو خصوصاً شبِ قدر اور ہر نماز کے بعد پڑھی جاتی ہے۔",
  E24: "دعائے توسل علامہ مجلسیؒ نے معتبر کتب سے نقل فرمائی ہے کہ چودہ معصومینؑ کے وسیلے سے اللہ کی بارگاہ میں دعا مانگنا قبولیتِ حاجات کا یقینی ذریعہ ہے۔",
  E26: "دعائے سمات جمعہ کے آخری اوقات میں پڑھی جاتی ہے، اس میں اسمِ اعظم شامل ہے اور امام محمد باقرؑ و امام جعفر صادقؑ سے اس کی عظیم فضیلت مروی ہے۔",
  E27: "دعائے مشلول حضرت امیرالمؤمنینؑ نے ایک مفلوج نوجوان کو تعلیم فرمائی جس کی برکت سے وہ فوراً صحت یاب ہو گیا۔ یہ دعا اسمِ اعظم پر مشتمل ہے اور بیماریوں و سختیوں سے شفاء کے لیے بے مثال ہے۔",
  E28: "دعائے مجیر رسولِ اکرمﷺ پر حضرت جبرائیلؑ نازل لے کر آئے؛ اس میں اللہ کے اسمائے حسنیٰ کا واسطہ دے کر آگ، عذاب اور دنیا و آخرت کی آفات سے پناہ مانگی جاتی ہے۔",
  E29: "دعائے جوشن کبیر میں اللہ تعالیٰ کے ایک ہزار اسمائے حسنیٰ ہیں جو حضرت جبرائیلؑ نے رسولِ اکرمﷺ کو جنگِ احد کے موقع پر بطورِ حفاظت تعلیم فرمائے۔",
  E31: "دعائے کمیل حضرت امیرالمؤمنین امام علیؑ نے اپنے صحابی کمیل بن زیاد کو شبِ برات اور ہر شبِ جمعہ کو پڑھنے کی تعلیم فرمائی؛ یہ بخششِ گناہ، دفعِ شر اور وسعتِ رزق کی عظیم دعا ہے۔",
  E33: "دعائے نور حضرت فاطمہ زہراؑ سے منقول ہے جسے آپؑ نے حضرت سلمان فارسیؒ کو بخار اور ہر قسم کی بیماری و مصیبت سے بچاؤ کے لیے عطا فرمایا تھا۔",
  E34: "دعائے ندبہ عیدین اور ہر جمعہ کی صبح امام زمانہ (عج) کے فراق اور ظہور کے اشتیاق میں پڑھی جانے والی نہایت رقت انگیز دعا ہے۔",
  E35: "دعائے صباح امام علیؑ کی صبح کے وقت پڑھی جانے والی مشہور مناجات و دعا ہے۔",
  G1: "زیارتِ آلِ یٰسین امام زمانہ (عج) کی مشہور ترین زیارت ہے جو خود ناحیۂ مقدسہ سے صادر ہوئی ہے اور ہر وقت پڑھی جا سکتی ہے۔",
  G2: "زیارتِ امین اللہ امام علیؑ کی معتبر ترین زیارات میں سے ہے جسے امام زین العابدینؑ نے نجفِ اشرف میں روضۂ امیرالمؤمنینؑ پر پڑھا اور یہ تمام ائمہؑ کے لیے بھی پڑھی جاتی ہے۔",
  G3: "زیارتِ اربعین ۲۰ صفر کو شہدائے کربلا اور امام حسینؑ کی چہلم کے موقع پر پڑھی جاتی ہے؛ امام حسن عسکریؑ نے اسے مومن کی پانچ نشانیوں میں شمار فرمایا ہے۔",
  G4: "زیارتِ عاشوراء حدیثِ قدسی کی حیثیت رکھتی ہے۔ امام محمد باقرؑ نے فرمایا کہ جو شخص روزانہ خلوصِ نیت سے زیارتِ عاشوراء پڑھے، اللہ اس کے لیے ہزار حج و عمرہ کا ثواب لکھتا ہے اور اس کی حاجات پوری فرماتا ہے۔",
  G11: "زیارتِ ناحیہ مقدسہ امام زمانہ (عج) سے مروی کربلا کے شہداء اور امام حسینؑ کے مصائب پر مشتمل عظیم زیارت ہے۔",
  G12: "زیارتِ جامعہ صغیرہ تمام چودہ معصومینؑ کی مختصر مگر نہایت بلیغ و جامع زیارت ہے جو امام محمد تقیؑ یا امام علی نقیؑ سے منقول ہے۔",
  G13: "زیارتِ جامعہ کبیرہ امام علی نقیؑ سے مروی تمام چودہ معصومینؑ کی معرفت اور ولایت پر مشتمل سب سے جامع زیارت ہے۔",
  G50: "زیارتِ خاتم الانبیاء حضرت محمد مصطفیٰﷺ: روضۂ رسولﷺ یا دور سے سلام و درود پیش کرنے کی مسنون زیارت جس میں آپﷺ کی نبوت، رسالت اور امانت کی ادائیگی کی گواہی دی جاتی ہے۔",
  G51: "زیارتِ امیرالمؤمنین امام علیؑ (مطلقہ): نجفِ اشرف میں یا دور سے مولا علیؑ پر سلام پیش کرنے کی معتبر زیارت جس میں آپؑ کی ولایت، عدل اور شجاعت کا اقرار ہے۔",
  G52: "زیارتِ صدیقۂ طاہرہ حضرت فاطمہ زہراؑ: خاتونِ جنت پر سلام پیش کرنے کی معتبر زیارت جو خاص طور پر یومِ ولادت، شہادت اور ایامِ فاطمیہ میں پڑھی جاتی ہے۔",
  G53: "زیارتِ امام حسن مجتبیٰؑ: جنت البقیع کے مظلوم امام، سبطِ اکبر رسولﷺ امام حسنؑ کی معتبر زیارت۔",
  AE3: "زیارتِ امام علی بن موسیٰ الرضاؑ: مشہد مقدس میں غریب الغرباء، سلطانِ خراسان آٹھویں امامؑ پر سلام پیش کرنے کی مشہور ترین زیارت۔",
  AP8: "زیارتِ ائمہ بقیعؑ: مدینہ منورہ میں جنت البقیع میں مدفون چار ائمہؑ (امام حسنؑ، امام زین العابدینؑ، امام محمد باقرؑ اور امام جعفر صادقؑ) کی مشترکہ زیارت۔",
  AH9: "زیارتِ امامین کاظمینؑ: کاظمین شریف میں مدفون ساتویں امام حضرت موسیٰ کاظمؑ اور نویں امام حضرت محمد تقی الجوادؑ کی معتبر زیارت۔",
  AL1: "زیارتِ امامین عسکریینؑ: سامراء میں مدفون دسویں امام حضرت علی نقیؑ اور گیارہویں امام حضرت حسن عسکریؑ کی مشترکہ زیارت۔",
  AC1: "زیارتِ یومِ غدیر: ۱۸ ذی الحجہ عیدِ غدیر خم کے دن امام جعفر صادقؑ سے مروی امیرالمؤمنینؑ کی عظیم ترین زیارت جس میں تمام قرآنی آیاتِ ولایت و مناقب کا ذکر ہے۔",
  AG14: "زیارتِ وارث امام جعفر صادقؑ سے مروی امام حسینؑ کی مشہور ترین زیارت ہے جس میں آپؑ کو تمام انبیاءؑ کا وارث قرار دیا گیا ہے۔",
  AG18: "زیارتِ قمر بنی ہاشم حضرت عباس بن علیؑ: شہنشاہِ وفا، علمدارِ کربلا حضرت ابوالفضل العباسؑ کے روضے پر پڑھی جانے والی نہایت مؤثر زیارت۔",
  AA10: "دعائے افتتاح ماہِ رمضان کی ہر رات پڑھی جانے والی دعا ہے جسے امام زمانہ (عج) نے تعلیم فرمایا۔",
  AA12: "دعائے ابو حمزہ ثمالی امام زین العابدینؑ ماہِ رمضان کی سحریوں میں تلاوت فرمایا کرتے تھے۔",
  AC12: "دعائے عرفہ ۹ ذی الحجہ کو میدانِ عرفات میں امام حسینؑ کی عظیم ترین مناجات و دعا ہے۔",
  I1: "طلوعِ فجر سے طلوعِ آفتاب کا وقت روایات میں نزولِ برکات اور تقسیمِ رزق کا وقت قرار دیا گیا ہے؛ اس دوران تلاوتِ قرآن، تسبیحاتِ اربعہ اور دعائے صباح پڑھنے کی بڑی فضیلت ہے۔",
  I4: "وضو کے ہر مرحلے (ہاتھ دھونے، کلی کرنے، چہرہ اور مسح کرنے) کی مسنون دعائیں پڑھنے سے وضو نورانیتِ قلب اور گناہوں کی مغفرت کا سبب بنتا ہے۔",
  I5: "مسجد میں داخل ہوتے وقت دائیں قدم سے داخل ہونا، درود پڑھنا اور دعا مانگنا مومن کو شیطان کے شر سے محفوظ رکھتا ہے۔",
  I24: "سونے سے پہلے تسبیحِ فاطمہ زہراؑ، آیۃ الکرسی اور چاروں قل پڑھنا روح کی حفاظت اور قبولیتِ عبادت کا باعث بنتا ہے۔",
  I28: "احادیثِ معصومینؑ میں وارد عظیم ثواب والے صلوات و درود جو گناہوں کی بخشش، حاجات کی برآری اور قربِ الٰہی کا ذریعہ ہیں۔",
  I65: "مرحومین، والدین اور مؤمنین کو ایصالِ ثواب (نمازِ ہدیہ، صدقہ، تلاوتِ قرآن اور استغفار) پہنچانا زندہ اور مرحوم دونوں کے لیے باعثِ رحمت و برکت ہے۔",
  I98: "رسولِ اکرمﷺ نے حضرت فاطمہ زہراؑ کو ہر نماز کے بعد ۳۴ مرتبہ اللہ اکبر، ۳۳ مرتبہ الحمد للہ اور ۳۳ مرتبہ سبحان اللہ (تسبیحِ فاطمہؑ) عطا فرمائی جو ہزار رکعت نماز سے افضل ہے۔",
  I111: "سورۂ اخلاص (قل هو الله احد) کو قرآنِ مجید کی ایک تہائی کے برابر قرار دیا گیا ہے؛ اس کی کثرتِ تلاوت سے دنیا و آخرت کی برکتیں نصیب ہوتی ہیں۔",
  I112: "عقیق کی انگوٹھی پہننا سنتِ رسولﷺ و ائمہؑ ہے؛ عقیق فقر کو دور کرتا ہے اور ہر شر و بلا سے حفاظت کا ذریعہ ہے۔",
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

function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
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
  const [verseByVerse, setVerseByVerse] = useState(true);
  const [meritsExpanded, setMeritsExpanded] = useState(true);
  const [selectedTrackIdx, setSelectedTrackIdx] = useState(0);
  const [aiVoiceLang, setAiVoiceLang] = useState<"ar" | "ur">("ar");

  // Verified human reciter MP3 playback state + Male AI Voice state (only when tracks.length === 0)
  const [isPlaying, setIsPlaying] = useState(false);
  const [isAudioLoading, setIsAudioLoading] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [audioExpanded, setAudioExpanded] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [activeSegmentIdx, setActiveSegmentIdx] = useState<number | null>(null);
  const [audioCurrentTime, setAudioCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);

  const [cachedTracksCount, setCachedTracksCount] = useState(0);
  const [downloadingAudio, setDownloadingAudio] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const loadedTrackIdxRef = useRef<number>(-1);
  const playTokenRef = useRef(0);
  const pausedVoiceSegRef = useRef<number | null>(null);
  const voiceLoopActiveRef = useRef(false);
  const segmentRefs = useRef<Record<number, HTMLElement | null>>({});

  const speedRef = useRef(playbackSpeed);
  speedRef.current = playbackSpeed;

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  function stopAllAudio() {
    playTokenRef.current += 1;
    voiceLoopActiveRef.current = false;
    pausedVoiceSegRef.current = null;
    stopMaleTtsSpeech();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.oncanplay = null;
      audioRef.current.onloadedmetadata = null;
      audioRef.current.onplaying = null;
      audioRef.current.ontimeupdate = null;
      audioRef.current.src = "";
      audioRef.current = null;
    }
    loadedTrackIdxRef.current = -1;
    setIsPlaying(false);
    setIsAudioLoading(false);
    setActiveSegmentIdx(null);
    setAudioCurrentTime(0);
    setAudioDuration(0);
  }

  useEffect(() => {
    let mounted = true;
    setError(null);
    setAudioError(null);
    setSelectedTrackIdx(0);
    setDownloadingAudio(false);
    setMeritsExpanded(true);
    stopAllAudio();

    const cached = duaMemoryCache.get(id);
    if (cached) {
      setPayload(cached);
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
    if (activeSegmentIdx === null || !isPlaying) return;
    const targetEl = segmentRefs.current[activeSegmentIdx];
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [activeSegmentIdx, isPlaying]);

  const title = payload?.title ?? "لوڈ ہو رہا ہے…";
  const merits = payload?.merits ?? null;
  const segments = payload?.segments ?? [];
  const urduTitle = payload?.urduTitle ?? null;
  const urduParagraphs = payload?.urduParagraphs ?? [];
  const urduProseLines = payload?.urduProseLines ?? [];
  const englishProseLines = payload?.englishProseLines ?? [];
  const tracks = payload?.tracks ?? [];

  const mp3Timeline = useMemo(() => {
    if (segments.length === 0) return [];
    const weights = segments.map((s) => Math.max(18, s.arabic.length) + 32);
    const total = weights.reduce((acc, w) => acc + w, 0) || 1;
    let acc = 0;
    return segments.map((s, i) => {
      const start = acc / total;
      acc += weights[i];
      const end = acc / total;
      return { index: s.index, start, end };
    });
  }, [segments]);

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

  function playMp3Track(trackIndex: number, seekRatio?: number) {
    const track = tracks[trackIndex];
    if (!track) return;

    if (audioRef.current && loadedTrackIdxRef.current === trackIndex) {
      if (typeof seekRatio === "number") {
        const applySeekAndPlay = () => {
          const curAudio = audioRef.current;
          if (!curAudio) return;
          if (Number.isFinite(curAudio.duration) && curAudio.duration > 0) {
            curAudio.currentTime = Math.min(
              curAudio.duration - 0.1,
              Math.max(0, seekRatio * curAudio.duration)
            );
          }
          setAudioError(null);
          curAudio.playbackRate = speedRef.current;
          curAudio
            .play()
            .then(() => setIsPlaying(true))
            .catch(() => {
              setIsPlaying(false);
              setAudioError("آڈیو چلانے میں مسئلہ ہوا، دوبارہ ▶ دبائیں۔");
            });
        };
        applySeekAndPlay();
        return;
      }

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
            setAudioError("آڈیو چلانے میں مسئلہ ہوا، دوبارہ ▶ دبائیں۔");
          });
      }
      return;
    }

    stopAllAudio();
    const token = ++playTokenRef.current;
    loadedTrackIdxRef.current = trackIndex;
    setAudioError(null);
    setIsAudioLoading(true);

    let pendingSeekRatio = typeof seekRatio === "number" ? seekRatio : null;

    const immediateSrc = getImmediateAudioSrc(track.url);
    const audio = new Audio(immediateSrc);
    audio.preload = "auto";
    audio.playbackRate = speedRef.current;
    audioRef.current = audio;

    const applyPendingSeek = () => {
      if (
        pendingSeekRatio !== null &&
        Number.isFinite(audio.duration) &&
        audio.duration > 0
      ) {
        audio.currentTime = Math.min(
          audio.duration - 0.1,
          Math.max(0, pendingSeekRatio * audio.duration)
        );
        pendingSeekRatio = null;
      }
    };

    audio.onloadedmetadata = () => {
      if (audioRef.current !== audio || playTokenRef.current !== token) return;
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setAudioDuration(audio.duration);
        applyPendingSeek();
      }
    };

    audio.onplaying = () => {
      if (audioRef.current !== audio || playTokenRef.current !== token) return;
      applyPendingSeek();
      setIsAudioLoading(false);
      setIsPlaying(true);
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setAudioDuration(audio.duration);
      }
      if (mp3Timeline.length > 0) {
        setActiveSegmentIdx((prev) => prev ?? mp3Timeline[0].index);
      }
      if (navigator.onLine) {
        warmAudioCache(track.url);
      }
    };

    audio.ontimeupdate = () => {
      if (audioRef.current !== audio || playTokenRef.current !== token) return;
      setAudioCurrentTime(audio.currentTime);
      if (
        !Number.isFinite(audio.duration) ||
        audio.duration <= 0 ||
        mp3Timeline.length === 0
      ) {
        return;
      }
      setAudioDuration(audio.duration);
      const leadIn = Math.min(4.5, audio.duration * 0.045);
      const effectiveElapsed = Math.max(0, audio.currentTime - leadIn);
      const effectiveDuration = Math.max(1, audio.duration - leadIn);
      const ratio = Math.min(
        0.9999,
        Math.pow(effectiveElapsed / effectiveDuration, 1.06)
      );
      const matched =
        mp3Timeline.find((entry) => ratio >= entry.start && ratio < entry.end) ??
        mp3Timeline[mp3Timeline.length - 1];
      if (matched) {
        setActiveSegmentIdx((prev) =>
          prev === matched.index ? prev : matched.index
        );
      }
    };

    audio.oncanplay = () => {
      if (audioRef.current === audio && playTokenRef.current === token) {
        applyPendingSeek();
        setIsAudioLoading(false);
      }
    };

    audio.onended = () => {
      if (audioRef.current === audio && playTokenRef.current === token) {
        setIsPlaying(false);
        setActiveSegmentIdx(null);
        setAudioCurrentTime(0);
      }
    };

    audio.onerror = () => {
      if (audioRef.current !== audio || playTokenRef.current !== token) return;
      setIsAudioLoading(false);
      setIsPlaying(false);
      setAudioError(
        navigator.onLine
          ? "آڈیو لوڈ نہیں ہو سکا۔ دوبارہ ▶ دبائیں یا دوسرا قاری منتخب کریں۔"
          : "یہ MP3 آڈیو آف لائن محفوظ نہیں ہے۔"
      );
    };

    audio
      .play()
      .then(() => {
        if (audioRef.current === audio && playTokenRef.current === token) {
          applyPendingSeek();
          setIsAudioLoading(false);
          setIsPlaying(true);
        }
      })
      .catch(() => {
        if (audioRef.current !== audio || playTokenRef.current !== token) return;
        setIsAudioLoading(false);
        setIsPlaying(false);
        setAudioError("آڈیو شروع کرنے کے لیے دوبارہ ▶ دبائیں۔");
      });
  }

  const isProseOnly = (payload?.segments?.length ?? 0) === 0;
  const hasProseUrdu = (payload?.urduProseLines?.length ?? 0) > 0;
  const hasSegUrdu = (payload?.segments ?? []).some((s) => Boolean(s.urdu));

  async function startMaleAiPlayback(
    startIndex: number,
    overrideLang?: "ar" | "ur"
  ) {
    if (!payload) return;
    const effectiveLang: "ar" | "ur" = isProseOnly
      ? hasProseUrdu && (overrideLang ?? (lang === "en" ? "ar" : "ur")) === "ur"
        ? "ur"
        : "ar"
      : overrideLang ?? aiVoiceLang;

    const queue: Array<{ idx: number; text: string; lang: "ar" | "ur" | "en" }> =
      isProseOnly
        ? (lang === "en" && payload.englishProseLines.length > 0
            ? payload.englishProseLines.map((t, i) => ({
                idx: i,
                text: cleanForTts(t),
                lang: "en" as const,
              }))
            : payload.urduProseLines.length > 0
            ? payload.urduProseLines.map((t, i) => ({
                idx: i,
                text: cleanForTts(t),
                lang: "ur" as const,
              }))
            : payload.englishProseLines.map((t, i) => ({
                idx: i,
                text: cleanForTts(t),
                lang: "en" as const,
              }))
          ).filter((item) => Boolean(item.text))
        : payload.segments
            .map((s) => ({
              idx: s.index,
              text: cleanForTts(
                effectiveLang === "ur" && s.urdu
                  ? s.urdu
                  : s.arabic || s.urdu || ""
              ),
              lang: (effectiveLang === "ur" && s.urdu ? "ur" : "ar") as "ar" | "ur",
            }))
            .filter((item) => Boolean(item.text));

    if (queue.length === 0) return;

    stopAllAudio();
    const token = ++playTokenRef.current;
    voiceLoopActiveRef.current = true;
    pausedVoiceSegRef.current = null;
    setIsPlaying(true);
    setAudioError(null);

    const startPos = Math.max(
      0,
      queue.findIndex((item) => item.idx >= startIndex)
    );
    const actualStartPos = startPos === -1 ? 0 : startPos;

    for (let pos = actualStartPos; pos < queue.length; pos++) {
      if (playTokenRef.current !== token) return;
      const item = queue[pos];
      setActiveSegmentIdx(item.idx);
      pausedVoiceSegRef.current = item.idx;

      const chunks = splitIntoTtsChunks(item.text, 220);
      for (let c = 0; c < chunks.length; c++) {
        if (playTokenRef.current !== token) return;
        const nextChunkText =
          c + 1 < chunks.length
            ? { text: chunks[c + 1], lang: item.lang }
            : pos + 1 < queue.length
            ? {
                text: splitIntoTtsChunks(queue[pos + 1].text, 220)[0] || "",
                lang: queue[pos + 1].lang,
              }
            : undefined;

        setIsAudioLoading(true);
        await playMaleTtsSingleChunk(
          chunks[c],
          item.lang,
          () => speedRef.current,
          () => playTokenRef.current !== token,
          (el) => {
            if (playTokenRef.current === token) {
              audioRef.current = el;
              if (el) setIsAudioLoading(false);
            }
          },
          nextChunkText && nextChunkText.text ? nextChunkText : undefined
        );
        setIsAudioLoading(false);
      }
    }

    if (playTokenRef.current === token) {
      voiceLoopActiveRef.current = false;
      pausedVoiceSegRef.current = null;
      setIsPlaying(false);
      setActiveSegmentIdx(null);
    }
  }

  function handleToggleMainPlay() {
    if (tracks.length > 0) {
      playMp3Track(selectedTrackIdx);
      return;
    }

    if (isPlaying) {
      const resumeAt = pausedVoiceSegRef.current ?? activeSegmentIdx ?? 0;
      stopAllAudio();
      pausedVoiceSegRef.current = resumeAt;
      setActiveSegmentIdx(resumeAt);
      return;
    }

    const startAt = pausedVoiceSegRef.current ?? activeSegmentIdx ?? 0;
    startMaleAiPlayback(startAt);
  }

  function handleSegmentPlayClick(idx: number) {
    if (tracks.length > 0) {
      const entry = mp3Timeline.find((item) => item.index === idx);
      const ratio = entry ? entry.start : 0;
      setActiveSegmentIdx(idx);
      playMp3Track(selectedTrackIdx, ratio);
      return;
    }

    if (isPlaying && activeSegmentIdx === idx) {
      stopAllAudio();
      pausedVoiceSegRef.current = idx;
      setActiveSegmentIdx(idx);
      return;
    }
    startMaleAiPlayback(idx);
  }

  function handlePrevControl() {
    if (tracks.length > 0 && audioRef.current) {
      audioRef.current.currentTime = Math.max(
        0,
        audioRef.current.currentTime - 15
      );
      return;
    }
    if (tracks.length === 0) {
      const cur = activeSegmentIdx ?? pausedVoiceSegRef.current ?? 0;
      startMaleAiPlayback(Math.max(0, cur - 1));
    }
  }

  function handleNextControl() {
    if (tracks.length > 0 && audioRef.current) {
      const dur = Number.isFinite(audioRef.current.duration)
        ? audioRef.current.duration
        : audioRef.current.currentTime + 15;
      audioRef.current.currentTime = Math.min(
        dur,
        audioRef.current.currentTime + 15
      );
      return;
    }
    if (tracks.length === 0) {
      const cur = activeSegmentIdx ?? pausedVoiceSegRef.current ?? 0;
      startMaleAiPlayback(cur + 1);
    }
  }

  function handleSelectTrack(idx: number) {
    setSelectedTrackIdx(idx);
    stopAllAudio();
    playMp3Track(idx);
  }

  function cycleSpeed() {
    const curIdx = SPEED_OPTIONS.indexOf(
      playbackSpeed as (typeof SPEED_OPTIONS)[number]
    );
    const next = SPEED_OPTIONS[(curIdx + 1) % SPEED_OPTIONS.length];
    setPlaybackSpeed(next);
  }

  const urduSegCount = segments.filter((s) => Boolean(s.urdu)).length;
  const hasFullUrduPanel = urduParagraphs.length > 0 && urduSegCount <= 1;
  const hasUrdu =
    urduSegCount > 0 || urduParagraphs.length > 0 || urduProseLines.length > 0;
  const duaSaved = isDuaFavorite(id);

  const hasTopBismillah =
    segments.length > 0 && isBismillahLine(segments[0].arabic);
  const topBismillah = hasTopBismillah ? segments[0] : null;
  const bodySegments = hasTopBismillah ? segments.slice(1) : segments;

  const fallbackUrduExplain =
    id.startsWith("I")
      ? `${displayUrduTitle} — باقیاتِ صالحات و مفاتیح الجنان کا معتبر وظیفہ و عمل۔ اس باب کی تفصیلی اردو شرح "مفاتیح الجنان و باقیاتِ صالحات — مکمل اردو شرح" کتاب میں بھی دستیاب ہے۔`
      : id.startsWith("G") || id.startsWith("AE") || id.startsWith("AH") || id.startsWith("AL") || id.startsWith("AP") || id.startsWith("AG")
      ? `${displayUrduTitle} — مستند شیعہ کتبِ ادعیہ و زیارات سے منقول زیارتِ معصومینؑ۔ باوضو ہو کر قبلہ رخ خلوصِ نیت کے ساتھ تلاوت کریں۔`
      : null;

  const urduIntroSummary =
    payload?.urduIntro || URDU_MERITS_SUMMARY[id] || fallbackUrduExplain;
  const visibleIntroText = lang === "en" ? merits : urduIntroSummary;
  const isIntroRtl = lang !== "en";

  const hasAnyVoiceLines =
    tracks.length > 0 ||
    segments.length > 0 ||
    urduProseLines.length > 0 ||
    englishProseLines.length > 0;
  const isPausedState =
    !isPlaying &&
    (Boolean(audioRef.current) || pausedVoiceSegRef.current !== null);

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

              {tracks.length > 0 ? (
                <div className="audio-bar-compact">
                  <div className="audio-compact-main">
                    <button
                      type="button"
                      className="audio-step-btn"
                      aria-label="Rewind 15s"
                      disabled={!audioRef.current}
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
                      aria-label="Forward 15s"
                      disabled={!audioRef.current}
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
                    {audioDuration > 0
                      ? `${formatAudioTime(audioCurrentTime)} / ${formatAudioTime(audioDuration)}${
                          activeSegmentIdx !== null && segments.length > 0
                            ? ` · سطر ${activeSegmentIdx + 1}/${segments.length}`
                            : ""
                        }${
                          tracks[selectedTrackIdx]
                            ? ` · ${
                                tracks[selectedTrackIdx].reciter ||
                                tracks[selectedTrackIdx].label
                              }`
                            : ""
                        }`
                      : tracks[selectedTrackIdx]
                      ? `${
                          tracks[selectedTrackIdx].reciter ||
                          tracks[selectedTrackIdx].label
                        } · سننے کے لیے ▶ یا کسی سطر پر ٹیپ کریں`
                      : "سننے کے لیے ▶ دبائیں"}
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
                      </div>

                      {tracks.length > 1 && (
                        <div className="reciter-pills">
                          {tracks.map((t, idx) => (
                            <button
                              key={t.url}
                              type="button"
                              onClick={() => handleSelectTrack(idx)}
                              className={`surah-nav-btn${
                                selectedTrackIdx === idx ? " active-pill" : ""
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
              ) : hasAnyVoiceLines ? (
                <div className="audio-bar-compact">
                  <div className="audio-compact-main">
                    <button
                      type="button"
                      className="audio-step-btn"
                      aria-label="Previous Line"
                      disabled={activeSegmentIdx === null || activeSegmentIdx <= 0}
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
                      aria-label="Next Line"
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

                  <p className="audio-compact-meta" dir="rtl">
                    {activeSegmentIdx !== null && segments.length > 0
                      ? `مردانہ AI آواز · سطر ${activeSegmentIdx + 1}/${segments.length}`
                      : "مردانہ AI آواز · سننے کے لیے ▶ یا کسی سطر پر ٹیپ کریں"}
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
                        {(isPlaying || isPausedState) && (
                          <button
                            type="button"
                            className="surah-nav-btn"
                            onClick={stopAllAudio}
                          >
                            ⏹ ری سیٹ
                          </button>
                        )}
                        {!isProseOnly && hasSegUrdu && (
                          <>
                            <button
                              type="button"
                              className={`surah-nav-btn${
                                aiVoiceLang === "ar" ? " active-pill" : ""
                              }`}
                              onClick={() => {
                                setAiVoiceLang("ar");
                                if (isPlaying) {
                                  startMaleAiPlayback(
                                    activeSegmentIdx ?? 0,
                                    "ar"
                                  );
                                }
                              }}
                            >
                              عربی آواز
                            </button>
                            <button
                              type="button"
                              className={`surah-nav-btn${
                                aiVoiceLang === "ur" ? " active-pill" : ""
                              }`}
                              onClick={() => {
                                setAiVoiceLang("ur");
                                if (isPlaying) {
                                  startMaleAiPlayback(
                                    activeSegmentIdx ?? 0,
                                    "ur"
                                  );
                                }
                              }}
                            >
                              اردو ترجمہ آواز
                            </button>
                          </>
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
                      </div>
                    </div>
                  )}

                  {audioError && <p className="audio-error-text">{audioError}</p>}
                </div>
              ) : null}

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
                      }`}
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
                        activeSegmentIdx === topBismillah.index ? " active" : ""
                      }`}
                    >
                      <p
                        className="bismillah-arabic"
                        dir="rtl"
                        lang="ar"
                        role="button"
                        tabIndex={0}
                        onClick={() =>
                          handleSegmentPlayClick(topBismillah.index)
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleSegmentPlayClick(topBismillah.index);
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
                          const isActive = activeSegmentIdx === seg.index;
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
                                onClick={() => handleSegmentPlayClick(seg.index)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    handleSegmentPlayClick(seg.index);
                                  }
                                }}
                                title="یہاں سے تلاوت سننے کے لیے ٹیپ کریں"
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
                                  activeSegmentIdx === seg.index
                                    ? " active"
                                    : ""
                                }`}
                                onClick={() => handleSegmentPlayClick(seg.index)}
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
                                  activeSegmentIdx === seg.index ? " active" : ""
                                }`}
                                onClick={() => handleSegmentPlayClick(seg.index)}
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
                                  activeSegmentIdx === seg.index ? " active" : ""
                                }`}
                                onClick={() => handleSegmentPlayClick(seg.index)}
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
                      const isActive = activeSegmentIdx === seg.index;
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
                              onClick={() => handleSegmentPlayClick(seg.index)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  handleSegmentPlayClick(seg.index);
                                }
                              }}
                              title="یہاں سے تلاوت سننے کے لیے ٹیپ کریں"
                            >
                              {seg.arabic}
                            </span>
                            <div className="verse-actions">
                              <button
                                type="button"
                                className={`verse-play-btn${
                                  isActive && isPlaying ? " playing" : ""
                                }`}
                                onClick={() => handleSegmentPlayClick(seg.index)}
                                aria-label={
                                  isActive && isPlaying
                                    ? "Pause line"
                                    : "Play from line"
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

import { useEffect, useMemo, useRef, useState } from "react";
import pagesBg from "@/assets/images/pages.png";
import { useAppSettings } from "@/context/AppSettingsContext";
import { getImmediateAudioSrc, warmAudioCache } from "@/utils/offlineCache";
import { useScrollMemory, useSmartBack } from "@/utils/scrollRestore";
import {
  cleanForTts,
  playMaleTtsSingleChunk,
  splitIntoTtsChunks,
  stopMaleTtsSpeech,
} from "@/utils/maleTtsPlayer";

type NahjCategory = "khutab" | "kutub" | "hikam";
type NahjLang = "ur" | "en" | "none";
type AudioTrack = "ar" | "ur";

type NahjEntry = {
  number: string;
  titleEn: string;
  titleAr: string;
  textAr: string;
  textUr: string;
  textEn: string;
  audioAr?: string;
  reciterAr?: string;
  audioUr?: string;
  reciterUr?: string;
};

type TimelineSlice = {
  paraIdx: number;
  start: number;
  end: number;
};

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2] as const;

const CATEGORY_TABS: Array<{
  value: NahjCategory;
  labelEn: string;
  labelUr: string;
}> = [
  { value: "khutab", labelEn: "Sermons (Khutbat)", labelUr: "خطبات" },
  { value: "kutub", labelEn: "Letters (Kutub)", labelUr: "خطوط" },
  { value: "hikam", labelEn: "Sayings (Hikam)", labelUr: "حکمتیں" },
];

function computeParagraphTimeline(rawText: string): TimelineSlice[] {
  const paras = rawText
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (paras.length === 0) return [];
  const weights = paras.map((p) => Math.max(20, p.length) + 36);
  const total = weights.reduce((sum, w) => sum + w, 0) || 1;
  let acc = 0;
  return paras.map((_, idx) => {
    const start = acc / total;
    acc += weights[idx];
    const end = acc / total;
    return { paraIdx: idx, start, end };
  });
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

function getTrackUrl(item: NahjEntry, track: AudioTrack): string | null {
  if (track === "ar") return item.audioAr || null;
  return item.audioUr || null;
}

// Single-load module-level cache so switching tabs or revisiting never reloads
let nahjMemoryCache: Record<NahjCategory, NahjEntry[]> | null = null;
let nahjLoadPromise: Promise<Record<NahjCategory, NahjEntry[]>> | null = null;

async function loadAllNahjOnce(): Promise<Record<NahjCategory, NahjEntry[]>> {
  if (nahjMemoryCache) return nahjMemoryCache;
  if (nahjLoadPromise) return nahjLoadPromise;

  nahjLoadPromise = Promise.all([
    fetch("/data/nahj/khutab.json").then((r) => {
      if (!r.ok) throw new Error("Failed to load Khutbat.");
      return r.json() as Promise<NahjEntry[]>;
    }),
    fetch("/data/nahj/kutub.json").then((r) => {
      if (!r.ok) throw new Error("Failed to load Kutub.");
      return r.json() as Promise<NahjEntry[]>;
    }),
    fetch("/data/nahj/hikam.json").then((r) => {
      if (!r.ok) throw new Error("Failed to load Hikam.");
      return r.json() as Promise<NahjEntry[]>;
    }),
  ])
    .then(([khutab, kutub, hikam]) => {
      nahjMemoryCache = { khutab, kutub, hikam };
      return nahjMemoryCache;
    })
    .catch((err) => {
      nahjLoadPromise = null;
      throw err;
    });

  return nahjLoadPromise;
}

export function NahjPage() {
  const { settings } = useAppSettings();
  const [category, setCategory] = useState<NahjCategory>("khutab");
  const [lang, setLang] = useState<NahjLang>(
    settings.defaultTranslation === "en" ? "en" : "ur"
  );
  const [query, setQuery] = useState("");
  const [dataMap, setDataMap] = useState<Record<NahjCategory, NahjEntry[]> | null>(
    nahjMemoryCache
  );
  const [loading, setLoading] = useState(!nahjMemoryCache);
  const [error, setError] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<NahjEntry | null>(null);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [activeAudio, setActiveAudio] = useState<{
    key: string;
    track: AudioTrack;
    playing: boolean;
    loading: boolean;
    currentTime: number;
    duration: number;
    paraIdx: number;
    error: string | null;
  } | null>(null);

  const listScrollRef = useRef(0);
  const arParaRefs = useRef<Record<number, HTMLElement | null>>({});
  const transParaRefs = useRef<Record<number, HTMLElement | null>>({});
  const playbackSpeedRef = useRef<number>(1);
  const playbackRef = useRef<{
    token: number;
    audio: HTMLAudioElement | null;
    timeline: TimelineSlice[];
    key: string;
    track: AudioTrack;
    url: string;
  }>({
    token: 0,
    audio: null,
    timeline: [],
    key: "",
    track: "ar",
    url: "",
  });

  const handleBack = useSmartBack("/");
  useScrollMemory(`nahj-${category}`, !loading);

  useEffect(() => {
    playbackSpeedRef.current = playbackSpeed;
    if (playbackRef.current.audio) {
      playbackRef.current.audio.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  function stopNahjAudio() {
    playbackRef.current.token += 1;
    stopMaleTtsSpeech();
    if (playbackRef.current.audio) {
      playbackRef.current.audio.onended = null;
      playbackRef.current.audio.onerror = null;
      playbackRef.current.audio.onplaying = null;
      playbackRef.current.audio.oncanplay = null;
      playbackRef.current.audio.onloadedmetadata = null;
      playbackRef.current.audio.ontimeupdate = null;
      playbackRef.current.audio.pause();
      playbackRef.current.audio.src = "";
      playbackRef.current.audio = null;
    }
    playbackRef.current.timeline = [];
    playbackRef.current.key = "";
    playbackRef.current.url = "";
    setActiveAudio(null);
  }

  useEffect(() => {
    return () => {
      stopNahjAudio();
    };
  }, []);

  useEffect(() => {
    if (!selectedItem || !activeAudio || !activeAudio.playing) return;
    if (activeAudio.key !== `${category}-${selectedItem.number}`) return;
    const targetEl =
      activeAudio.track === "ar"
        ? arParaRefs.current[activeAudio.paraIdx]
        : transParaRefs.current[activeAudio.paraIdx];
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [selectedItem, category, activeAudio?.key, activeAudio?.track, activeAudio?.paraIdx, activeAudio?.playing]);

  useEffect(() => {
    if (nahjMemoryCache) {
      setDataMap(nahjMemoryCache);
      setLoading(false);
      return;
    }

    let mounted = true;
    setLoading(true);
    setError(null);

    loadAllNahjOnce()
      .then((all) => {
        if (!mounted) return;
        setDataMap(all);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!mounted) return;
        setError(
          err instanceof Error
            ? err.message
            : "Could not load Nahj al-Balagha offline data."
        );
        setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  async function startMaleAiNahj(
    item: NahjEntry,
    track: AudioTrack,
    startParaIdx = 0
  ) {
    const rawText = track === "ar" ? item.textAr : item.textUr;
    const paras = rawText
      .split(/\n+/)
      .map((p) => cleanForTts(p))
      .filter(Boolean);
    if (paras.length === 0) return;

    const key = `${category}-${item.number}`;
    stopNahjAudio();
    const token = playbackRef.current.token + 1;
    playbackRef.current = {
      token,
      audio: null,
      timeline: [],
      key,
      track,
      url: "ai-male",
    };

    setActiveAudio({
      key,
      track,
      playing: true,
      loading: true,
      currentTime: 0,
      duration: 0,
      paraIdx: startParaIdx,
      error: null,
    });

    const startP = Math.min(Math.max(0, startParaIdx), paras.length - 1);
    for (let p = startP; p < paras.length; p++) {
      if (playbackRef.current.token !== token) return;
      const chunks = splitIntoTtsChunks(paras[p], 220);
      setActiveAudio((prev) =>
        prev && prev.key === key && prev.track === track
          ? { ...prev, paraIdx: p, playing: true }
          : prev
      );

      for (let c = 0; c < chunks.length; c++) {
        if (playbackRef.current.token !== token) return;
        const nextChunk =
          c + 1 < chunks.length
            ? { text: chunks[c + 1], lang: track }
            : p + 1 < paras.length
            ? { text: splitIntoTtsChunks(paras[p + 1], 220)[0] || "", lang: track }
            : undefined;

        await playMaleTtsSingleChunk(
          chunks[c],
          track,
          () => playbackSpeedRef.current,
          () => playbackRef.current.token !== token,
          (el) => {
            if (playbackRef.current.token === token) {
              playbackRef.current.audio = el;
              setActiveAudio((prev) =>
                prev && prev.key === key && prev.track === track
                  ? { ...prev, loading: !el }
                  : prev
              );
            }
          },
          nextChunk && nextChunk.text ? nextChunk : undefined
        );
      }
    }

    if (playbackRef.current.token === token) {
      stopNahjAudio();
    }
  }

  function startTrackAt(
    item: NahjEntry,
    track: AudioTrack,
    startParaIdx = 0
  ) {
    const url = getTrackUrl(item, track);
    if (!url) {
      startMaleAiNahj(item, track, startParaIdx);
      return;
    }

    const key = `${category}-${item.number}`;
    const rawText = track === "ar" ? item.textAr : item.textUr;
    const timeline = computeParagraphTimeline(rawText);
    const slice = timeline.find((t) => t.paraIdx === startParaIdx) ?? timeline[0];
    const seekRatio = startParaIdx > 0 && slice ? slice.start : 0;

    // If same track is already loaded, seek cleanly instead of refetching
    const existing = playbackRef.current;
    if (existing.audio && existing.key === key && existing.track === track) {
      if (Number.isFinite(existing.audio.duration) && existing.audio.duration > 0) {
        existing.audio.currentTime = Math.min(
          existing.audio.duration - 0.1,
          Math.max(0, seekRatio * existing.audio.duration)
        );
      }
      existing.audio.playbackRate = playbackSpeedRef.current;
      existing.audio
        .play()
        .then(() => {
          setActiveAudio((prev) =>
            prev
              ? {
                  ...prev,
                  playing: true,
                  loading: false,
                  paraIdx: startParaIdx,
                  error: null,
                }
              : null
          );
        })
        .catch(() => {
          setActiveAudio((prev) =>
            prev
              ? {
                  ...prev,
                  playing: false,
                  loading: false,
                  error: "آڈیو چلانے میں مسئلہ ہوا، دوبارہ کوشش کریں۔",
                }
              : null
          );
        });
      return;
    }

    stopNahjAudio();
    const token = playbackRef.current.token + 1;
    const immediateSrc = getImmediateAudioSrc(url);
    const audio = new Audio(immediateSrc);
    audio.preload = "auto";
    audio.playbackRate = playbackSpeedRef.current;

    playbackRef.current = {
      token,
      audio,
      timeline,
      key,
      track,
      url,
    };

    let pendingSeekRatio: number | null = seekRatio > 0 ? seekRatio : null;

    setActiveAudio({
      key,
      track,
      playing: false,
      loading: true,
      currentTime: 0,
      duration: 0,
      paraIdx: startParaIdx,
      error: null,
    });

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
      if (playbackRef.current.token !== token) return;
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        applyPendingSeek();
        setActiveAudio((prev) =>
          prev && prev.key === key && prev.track === track
            ? { ...prev, duration: audio.duration }
            : prev
        );
      }
    };

    audio.oncanplay = () => {
      if (playbackRef.current.token !== token) return;
      applyPendingSeek();
      setActiveAudio((prev) =>
        prev && prev.key === key && prev.track === track
          ? { ...prev, loading: false }
          : prev
      );
    };

    audio.onplaying = () => {
      if (playbackRef.current.token !== token) return;
      applyPendingSeek();
      setActiveAudio((prev) =>
        prev && prev.key === key && prev.track === track
          ? {
              ...prev,
              playing: true,
              loading: false,
              duration: Number.isFinite(audio.duration) ? audio.duration : prev.duration,
              error: null,
            }
          : prev
      );
      if (navigator.onLine) {
        warmAudioCache(url);
      }
    };

    audio.ontimeupdate = () => {
      if (playbackRef.current.token !== token) return;
      const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
      let matchedPara = startParaIdx;
      if (dur > 0 && timeline.length > 0) {
        const leadIn = Math.min(4.5, dur * 0.045);
        const effElapsed = Math.max(0, audio.currentTime - leadIn);
        const effDur = Math.max(1, dur - leadIn);
        const ratio = Math.min(0.9999, Math.pow(effElapsed / effDur, 1.06));
        const match =
          timeline.find((s) => ratio >= s.start && ratio < s.end) ??
          timeline[timeline.length - 1];
        if (match) matchedPara = match.paraIdx;
      }
      setActiveAudio((prev) =>
        prev && prev.key === key && prev.track === track
          ? {
              ...prev,
              currentTime: audio.currentTime,
              duration: dur || prev.duration,
              paraIdx: matchedPara,
            }
          : prev
      );
    };

    audio.onended = () => {
      if (playbackRef.current.token !== token) return;
      stopNahjAudio();
    };

    audio.onerror = () => {
      if (playbackRef.current.token !== token) return;
      setActiveAudio((prev) =>
        prev && prev.key === key && prev.track === track
          ? {
              ...prev,
              playing: false,
              loading: false,
              error: navigator.onLine
                ? "آڈیو لوڈ نہیں ہو سکا، دوبارہ کوشش کریں۔"
                : "یہ آڈیو آف لائن دستیاب نہیں ہے۔",
            }
          : prev
      );
    };

    audio
      .play()
      .then(() => {
        if (playbackRef.current.token !== token) return;
        applyPendingSeek();
        setActiveAudio((prev) =>
          prev && prev.key === key && prev.track === track
            ? { ...prev, playing: true, loading: false, error: null }
            : prev
        );
      })
      .catch(() => {
        if (playbackRef.current.token !== token) return;
        setActiveAudio((prev) =>
          prev && prev.key === key && prev.track === track
            ? {
                ...prev,
                playing: false,
                loading: false,
                error: "آڈیو شروع کرنے کے لیے دوبارہ ▶ دبائیں۔",
              }
            : prev
        );
      });
  }

  function handleToggleTrack(item: NahjEntry, track: AudioTrack) {
    const hasMp3 = Boolean(getTrackUrl(item, track));
    const hasText = Boolean(
      (track === "ar" ? item.textAr : item.textUr).trim()
    );
    if (!hasMp3 && !hasText) return;

    const key = `${category}-${item.number}`;
    const state = playbackRef.current;

    if (!hasMp3) {
      if (activeAudio && activeAudio.key === key && activeAudio.track === track) {
        if (activeAudio.playing) {
          const resumePara = activeAudio.paraIdx;
          stopNahjAudio();
          setActiveAudio({
            key,
            track,
            playing: false,
            loading: false,
            currentTime: 0,
            duration: 0,
            paraIdx: resumePara,
            error: null,
          });
        } else {
          startMaleAiNahj(item, track, activeAudio.paraIdx);
        }
        return;
      }
      startMaleAiNahj(item, track, 0);
      return;
    }

    if (activeAudio && activeAudio.key === key && activeAudio.track === track && state.audio) {
      if (activeAudio.playing) {
        state.audio.pause();
        setActiveAudio({ ...activeAudio, playing: false });
      } else {
        state.audio.playbackRate = playbackSpeedRef.current;
        state.audio
          .play()
          .then(() => {
            setActiveAudio({ ...activeAudio, playing: true, loading: false, error: null });
          })
          .catch(() => {
            startTrackAt(item, track, 0);
          });
      }
      return;
    }

    startTrackAt(item, track, 0);
  }

  function handleCycleSpeed() {
    const idx = SPEED_OPTIONS.indexOf(
      playbackSpeed as (typeof SPEED_OPTIONS)[number]
    );
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    setPlaybackSpeed(next);
  }

  function renderCardAudioBar(item: NahjEntry) {
    const hasArText = Boolean(item.textAr.trim());
    const hasUrText = Boolean(item.textUr.trim());
    const hasArMp3 = Boolean(item.audioAr);
    const hasUrMp3 = Boolean(item.audioUr);
    if (!hasArText && !hasUrText && !hasArMp3 && !hasUrMp3) return null;

    const key = `${category}-${item.number}`;
    const isThisItem = activeAudio?.key === key;
    const isArActive = isThisItem && activeAudio?.track === "ar";
    const isUrActive = isThisItem && activeAudio?.track === "ur";
    const isArPlaying = isArActive && Boolean(activeAudio?.playing);
    const isUrPlaying = isUrActive && Boolean(activeAudio?.playing);
    const isArLoading = isArActive && Boolean(activeAudio?.loading);
    const isUrLoading = isUrActive && Boolean(activeAudio?.loading);

    return (
      <div
        className="hikam-audio-bar"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        {(hasArMp3 || hasArText) && (
          <button
            type="button"
            className={`hikam-audio-btn${isArActive ? " active" : ""}`}
            onClick={(e) => {
              e.stopPropagation();
              handleToggleTrack(item, "ar");
            }}
            aria-label={`Play Arabic audio for ${currentTab.labelEn} ${item.number}`}
          >
            {isArLoading ? "⏳" : isArPlaying ? "⏸" : "▶"}{" "}
            {hasArMp3 ? "عربی آڈیو" : "عربی (مردانہ AI)"}
          </button>
        )}
        {(hasUrMp3 || hasUrText) && (
          <button
            type="button"
            className={`hikam-audio-btn${isUrActive ? " active" : ""}`}
            onClick={(e) => {
              e.stopPropagation();
              handleToggleTrack(item, "ur");
            }}
            aria-label={`Play Urdu audio for ${currentTab.labelEn} ${item.number}`}
          >
            {isUrLoading ? "⏳" : isUrPlaying ? "⏸" : "▶"}{" "}
            {hasUrMp3 ? "اردو ترجمہ آڈیو" : "اردو ترجمہ (مردانہ AI)"}
          </button>
        )}
        <button
          type="button"
          className="hikam-speed-btn"
          onClick={(e) => {
            e.stopPropagation();
            handleCycleSpeed();
          }}
          aria-label="Change audio playback speed"
          title="Audio Speed"
        >
          {playbackSpeed}x
        </button>
        {isThisItem && activeAudio && (
          <>
            <span className="nahj-audio-progress">
              {activeAudio.error
                ? activeAudio.error
                : activeAudio.loading
                ? "لوڈ ہو رہا ہے…"
                : activeAudio.duration > 0
                ? `${formatAudioTime(activeAudio.currentTime)} / ${formatAudioTime(activeAudio.duration)}`
                : playbackRef.current.url === "ai-male"
                ? `پیرا ${activeAudio.paraIdx + 1}`
                : formatAudioTime(activeAudio.currentTime)}
            </span>
            <button
              type="button"
              className="hikam-speed-btn"
              onClick={(e) => {
                e.stopPropagation();
                stopNahjAudio();
              }}
              aria-label="Stop audio"
              title="Stop"
            >
              ■
            </button>
          </>
        )}
      </div>
    );
  }

  function renderReaderSectionPlayer(item: NahjEntry, track: AudioTrack) {
    const url = getTrackUrl(item, track);
    const hasText = Boolean(
      (track === "ar" ? item.textAr : item.textUr).trim()
    );
    if (!url && !hasText) return null;

    const key = `${category}-${item.number}`;
    const isActive =
      activeAudio?.key === key && activeAudio.track === track;
    const isPlaying = isActive && Boolean(activeAudio?.playing);
    const isLoading = isActive && Boolean(activeAudio?.loading);
    const reciter = track === "ar" ? item.reciterAr : item.reciterUr;
    const sourceBadge = url
      ? reciter
        ? ` · ${reciter}`
        : ""
      : " · مردانہ AI آواز";
    const label =
      track === "ar"
        ? `عربی آڈیو${sourceBadge}`
        : `اردو ترجمہ آڈیو${sourceBadge}`;

    return (
      <div className="nahj-section-audio-row" dir="rtl">
        <button
          type="button"
          className={`hikam-audio-btn${isActive ? " active" : ""}`}
          onClick={() => handleToggleTrack(item, track)}
        >
          {isLoading ? "⏳ لوڈ ہو رہا ہے…" : isPlaying ? "⏸ روکیں" : `▶ ${label}`}
        </button>
        <button
          type="button"
          className="hikam-speed-btn"
          onClick={handleCycleSpeed}
          aria-label="Change playback speed"
        >
          {playbackSpeed}x
        </button>
        {isActive && activeAudio && (
          <>
            <span className="nahj-audio-progress">
              {activeAudio.error
                ? activeAudio.error
                : activeAudio.duration > 0
                ? `${formatAudioTime(activeAudio.currentTime)} / ${formatAudioTime(activeAudio.duration)}`
                : playbackRef.current.url === "ai-male"
                ? `پیرا ${activeAudio.paraIdx + 1}`
                : "تیار ہو رہا ہے…"}
            </span>
            <button
              type="button"
              className="hikam-speed-btn"
              onClick={stopNahjAudio}
              aria-label="Stop audio"
            >
              ■ بند کریں
            </button>
          </>
        )}
      </div>
    );
  }

  const activeItems = dataMap?.[category] ?? [];

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return activeItems;
    return activeItems.filter((item) => {
      return (
        item.number.toLowerCase().includes(q) ||
        item.titleAr.includes(q) ||
        item.titleEn.toLowerCase().includes(q) ||
        item.textAr.includes(q) ||
        item.textUr.includes(q) ||
        item.textEn.toLowerCase().includes(q)
      );
    });
  }, [activeItems, query]);

  const currentTab = CATEGORY_TABS.find((t) => t.value === category)!;

  const selectedKey = selectedItem
    ? `${category}-${selectedItem.number}`
    : "";
  const activeArPara =
    selectedItem &&
    activeAudio?.key === selectedKey &&
    activeAudio.track === "ar"
      ? activeAudio.paraIdx
      : -1;
  const activeUrPara =
    selectedItem &&
    activeAudio?.key === selectedKey &&
    activeAudio.track === "ur"
      ? activeAudio.paraIdx
      : -1;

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
            <h1 className="reader-header-title" dir="rtl">
              نهج البلاغة
            </h1>
            <p className="reader-header-meta">
              Nahj al-Balagha — Arabic, Urdu (Mufti Jafar Hussain) & English
            </p>
          </header>

          <div className="selector-row" role="group" aria-label="Translation Language">
            <button
              type="button"
              onClick={() => setLang("ur")}
              className={`selector-button${lang === "ur" ? " active" : ""}`}
            >
              اردو ترجمہ (Urdu)
            </button>
            <button
              type="button"
              onClick={() => setLang("en")}
              className={`selector-button${lang === "en" ? " active" : ""}`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLang("none")}
              className={`selector-button${lang === "none" ? " active" : ""}`}
            >
              Arabic Only
            </button>
          </div>

          {selectedItem ? (
            <section className="glass-panel nahj-reader-panel">
              {(() => {
                const curIdx = activeItems.findIndex(
                  (x) => x.number === selectedItem.number
                );
                const prevEntry = curIdx > 0 ? activeItems[curIdx - 1] : null;
                const nextEntry =
                  curIdx >= 0 && curIdx < activeItems.length - 1
                    ? activeItems[curIdx + 1]
                    : null;
                return (
                  <div className="nahj-reader-top">
                    <button
                      type="button"
                      className="surah-nav-btn"
                      onClick={() => {
                        setSelectedItem(null);
                        requestAnimationFrame(() =>
                          window.scrollTo(0, listScrollRef.current)
                        );
                      }}
                    >
                      ← Back to {currentTab.labelEn}
                    </button>
                    <div className="nahj-section-audio-row">
                      {prevEntry && (
                        <button
                          type="button"
                          className="surah-nav-btn"
                          onClick={() => {
                            stopNahjAudio();
                            setSelectedItem(prevEntry);
                            window.scrollTo(0, 0);
                          }}
                        >
                          ‹ پچھلا (#{prevEntry.number})
                        </button>
                      )}
                      <span className="setting-value-badge">
                        #{selectedItem.number}
                      </span>
                      {nextEntry && (
                        <button
                          type="button"
                          className="surah-nav-btn"
                          onClick={() => {
                            stopNahjAudio();
                            setSelectedItem(nextEntry);
                            window.scrollTo(0, 0);
                          }}
                        >
                          اگلا (#{nextEntry.number}) ›
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}

              <div className="nahj-explain-bar" dir="rtl">
                نہج البلاغہ ({currentTab.labelUr} #{selectedItem.number}) — مکمل عربی متن مع مستند اردو ترجمہ و شرح (مفتی جعفر حسینؒ)
              </div>

              {selectedItem.titleAr && (
                <h2 className="nahj-reader-title" dir="rtl" lang="ar">
                  {selectedItem.titleAr}
                </h2>
              )}
              {selectedItem.titleEn && (
                <p className="masail-chapter-sub">{selectedItem.titleEn}</p>
              )}

              {renderReaderSectionPlayer(selectedItem, "ar")}

              {lang === "none" && (
                <div className="nahj-only-trans-audio">
                  {renderReaderSectionPlayer(selectedItem, "ur")}
                </div>
              )}

              <div className="nahj-reader-body" dir="rtl" lang="ar">
                {selectedItem.textAr
                  .split(/\n+/)
                  .filter(Boolean)
                  .map((para, idx) => (
                    <p
                      key={idx}
                      ref={(el) => {
                        arParaRefs.current[idx] = el;
                      }}
                      className={`nahj-reader-para clickable-para${
                        activeArPara === idx ? " active" : ""
                      }`}
                      onClick={() => startTrackAt(selectedItem, "ar", idx)}
                      title="اس پیراگراف سے عربی آڈیو سننے کے لیے کلک کریں"
                    >
                      {para}
                    </p>
                  ))}
              </div>

              {lang === "ur" && selectedItem.textUr && (
                <div className="nahj-translation-box rtl" dir="rtl" lang="ur">
                  <div className="nahj-trans-header-row">
                    <div className="nahj-translation-label">اردو ترجمہ</div>
                    {renderReaderSectionPlayer(selectedItem, "ur")}
                  </div>
                  {selectedItem.textUr
                    .split(/\n+/)
                    .filter(Boolean)
                    .map((para, idx) => (
                      <p
                        key={idx}
                        ref={(el) => {
                          transParaRefs.current[idx] = el;
                        }}
                        className={`verse-translation rtl clickable-para${
                          activeUrPara === idx ? " active" : ""
                        }`}
                        onClick={() => startTrackAt(selectedItem, "ur", idx)}
                        title="اس پیراگراف سے اردو ترجمہ آڈیو سننے کے لیے کلک کریں"
                      >
                        {para}
                      </p>
                    ))}
                </div>
              )}

              {lang === "en" && selectedItem.textEn && (
                <div className="nahj-translation-box" lang="en">
                  <div className="nahj-trans-header-row">
                    <div className="nahj-translation-label">English Translation</div>
                    {renderReaderSectionPlayer(selectedItem, "ur")}
                  </div>
                  {selectedItem.textEn
                    .split(/\n+/)
                    .filter(Boolean)
                    .map((para, idx) => (
                      <p key={idx} className="verse-translation">
                        {para}
                      </p>
                    ))}
                </div>
              )}
            </section>
          ) : (
            <>
              <div className="surah-search-wrap">
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={`Search ${currentTab.labelEn} by number, Arabic, Urdu or English...`}
                  className="surah-search-input"
                  aria-label="Search Nahj al-Balagha"
                />
              </div>

              <div className="selector-row" role="group" aria-label="Nahj Sections">
                {CATEGORY_TABS.map((tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => {
                      if (category !== tab.value) {
                        stopNahjAudio();
                        setCategory(tab.value);
                        setSelectedItem(null);
                      }
                    }}
                    className={`selector-button${
                      category === tab.value ? " active" : ""
                    }`}
                  >
                    {tab.labelEn} · {tab.labelUr}
                  </button>
                ))}
              </div>

              {loading && <p className="status-text">Loading Nahj al-Balagha…</p>}
              {error && <p className="status-text">{error}</p>}

              {!loading && !error && (
                <div className="nahj-list">
                  {filteredItems.map((item) => {
                    const arPreview =
                      item.textAr.length > 300
                        ? `${item.textAr.slice(0, 300)}…`
                        : item.textAr;
                    const urPreview =
                      item.textUr.length > 300
                        ? `${item.textUr.slice(0, 300)}…`
                        : item.textUr;
                    const enPreview =
                      item.textEn.length > 300
                        ? `${item.textEn.slice(0, 300)}…`
                        : item.textEn;

                    const openItem = () => {
                      listScrollRef.current = window.scrollY;
                      setSelectedItem(item);
                      window.scrollTo(0, 0);
                    };

                    return (
                      <div
                        key={`${category}-${item.number}`}
                        role="button"
                        tabIndex={0}
                        className="nahj-item-btn"
                        onClick={openItem}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            openItem();
                          }
                        }}
                      >
                        <div className="nahj-item-head">
                          <span className="setting-value-badge">
                            #{item.number}
                          </span>
                          <span className="nahj-item-ur-label" dir="rtl">
                            {currentTab.labelUr} {item.number}
                          </span>
                        </div>
                        {item.titleAr && (
                          <p className="nahj-item-title" dir="rtl" lang="ar">
                            {item.titleAr}
                          </p>
                        )}
                        <p className="nahj-item-preview" dir="rtl" lang="ar">
                          {arPreview}
                        </p>
                        {lang === "ur" && urPreview && (
                          <p className="nahj-item-ur-preview" dir="rtl" lang="ur">
                            {urPreview}
                          </p>
                        )}
                        {lang === "en" && enPreview && (
                          <p className="nahj-item-en-preview" lang="en">
                            {enPreview}
                          </p>
                        )}
                        {renderCardAudioBar(item)}
                      </div>
                    );
                  })}
                  {filteredItems.length === 0 && (
                    <p className="status-text">
                      No matching {currentTab.labelEn} found.
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}

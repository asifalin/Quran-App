import { useEffect, useMemo, useRef, useState } from "react";
import pagesBg from "@/assets/images/pages.png";
import { useAppSettings } from "@/context/AppSettingsContext";
import { useScrollMemory, useSmartBack } from "@/utils/scrollRestore";
import { speakSegmentText, stopSpeech } from "@/utils/speechPlayer";

type NahjCategory = "khutab" | "kutub" | "hikam";
type NahjLang = "ur" | "en" | "none";
type AudioTrack = "ar" | "trans";

type NahjEntry = {
  number: string;
  titleEn: string;
  titleAr: string;
  textAr: string;
  textUr: string;
  textEn: string;
};

type AudioChunk = {
  paraIdx: number;
  text: string;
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

function buildParagraphChunks(rawText: string, maxLen = 160): AudioChunk[] {
  const paras = rawText
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const result: AudioChunk[] = [];
  paras.forEach((para, paraIdx) => {
    for (const chunk of splitTtsChunks(para, maxLen)) {
      result.push({ paraIdx, text: chunk });
    }
  });
  return result;
}

function buildTtsUrl(tl: "ar" | "ur" | "en", text: string): string {
  return `/api/tts?tl=${tl}&q=${encodeURIComponent(text)}`;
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
    chunkIdx: number;
    totalChunks: number;
    paraIdx: number;
  } | null>(null);

  const listScrollRef = useRef(0);
  const playbackSpeedRef = useRef<number>(1);
  const playbackRef = useRef<{
    token: number;
    audio: HTMLAudioElement | null;
    chunks: AudioChunk[];
    tl: "ar" | "ur" | "en";
    chunkIdx: number;
    key: string;
    track: AudioTrack;
    usingSpeech: boolean;
  }>({
    token: 0,
    audio: null,
    chunks: [],
    tl: "ar",
    chunkIdx: 0,
    key: "",
    track: "ar",
    usingSpeech: false,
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
    if (playbackRef.current.audio) {
      playbackRef.current.audio.onended = null;
      playbackRef.current.audio.onerror = null;
      playbackRef.current.audio.onplaying = null;
      playbackRef.current.audio.pause();
      playbackRef.current.audio.src = "";
      playbackRef.current.audio = null;
    }
    playbackRef.current.chunks = [];
    playbackRef.current.chunkIdx = 0;
    playbackRef.current.key = "";
    playbackRef.current.usingSpeech = false;
    stopSpeech();
    setActiveAudio(null);
  }

  useEffect(() => {
    return () => {
      stopNahjAudio();
    };
  }, []);

  useEffect(() => {
    if (playbackRef.current.track === "trans" && activeAudio) {
      stopNahjAudio();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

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

  function playChunkAt(pos: number, token: number) {
    const state = playbackRef.current;
    if (state.token !== token) return;
    if (pos >= state.chunks.length) {
      stopNahjAudio();
      return;
    }

    state.chunkIdx = pos;
    state.usingSpeech = false;
    const chunk = state.chunks[pos];

    setActiveAudio({
      key: state.key,
      track: state.track,
      playing: true,
      chunkIdx: pos,
      totalChunks: state.chunks.length,
      paraIdx: chunk.paraIdx,
    });

    const audio = new Audio(buildTtsUrl(state.tl, chunk.text));
    audio.playbackRate = playbackSpeedRef.current;
    state.audio = audio;

    audio.onplaying = () => {
      if (playbackRef.current.token !== token) return;
      for (const offset of [1, 2]) {
        const nextChunk = state.chunks[pos + offset];
        if (nextChunk) {
          fetch(buildTtsUrl(state.tl, nextChunk.text)).catch(() => {});
        }
      }
    };

    audio.onended = () => {
      if (playbackRef.current.token !== token) return;
      playChunkAt(pos + 1, token);
    };

    const fallbackToSpeech = () => {
      if (playbackRef.current.token !== token) return;
      state.audio = null;
      state.usingSpeech = true;
      speakSegmentText(
        chunk.text,
        state.tl,
        playbackSpeedRef.current,
        () => playbackRef.current.token !== token
      ).then(() => {
        if (playbackRef.current.token !== token) return;
        playChunkAt(pos + 1, token);
      });
    };

    audio.onerror = fallbackToSpeech;
    audio.play().catch(fallbackToSpeech);
  }

  function startTrackAt(
    item: NahjEntry,
    track: AudioTrack,
    startParaIdx = 0
  ) {
    const key = `${category}-${item.number}`;
    stopNahjAudio();

    let tl: "ar" | "ur" | "en" = "ar";
    let rawText = item.textAr;

    if (track === "trans") {
      if (lang === "en" && item.textEn) {
        tl = "en";
        rawText = item.textEn;
      } else if (item.textUr) {
        tl = "ur";
        rawText = item.textUr;
      } else {
        tl = "en";
        rawText = item.textEn;
      }
    }

    const chunks = buildParagraphChunks(rawText, 160);
    if (chunks.length === 0) return;

    const startChunkIdx =
      startParaIdx > 0
        ? Math.max(
            0,
            chunks.findIndex((c) => c.paraIdx >= startParaIdx)
          )
        : 0;

    const nextToken = playbackRef.current.token + 1;
    playbackRef.current = {
      token: nextToken,
      audio: null,
      chunks,
      tl,
      chunkIdx: startChunkIdx,
      key,
      track,
      usingSpeech: false,
    };

    playChunkAt(startChunkIdx, nextToken);
  }

  function handleToggleTrack(item: NahjEntry, track: AudioTrack) {
    const key = `${category}-${item.number}`;
    const state = playbackRef.current;

    if (activeAudio && activeAudio.key === key && activeAudio.track === track) {
      if (activeAudio.playing) {
        if (state.audio) {
          state.audio.pause();
        }
        if (state.usingSpeech) {
          state.token += 1;
          stopSpeech();
        }
        setActiveAudio({ ...activeAudio, playing: false });
      } else {
        if (state.audio && !state.usingSpeech) {
          state.audio.playbackRate = playbackSpeedRef.current;
          state.audio
            .play()
            .then(() => {
              setActiveAudio({ ...activeAudio, playing: true });
            })
            .catch(() => {
              const nextToken = state.token + 1;
              state.token = nextToken;
              playChunkAt(state.chunkIdx, nextToken);
            });
        } else {
          const nextToken = state.token + 1;
          state.token = nextToken;
          playChunkAt(state.chunkIdx, nextToken);
        }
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
    const key = `${category}-${item.number}`;
    const isThisItem = activeAudio?.key === key;
    const isArActive = isThisItem && activeAudio?.track === "ar";
    const isTransActive = isThisItem && activeAudio?.track === "trans";
    const isArPlaying = isArActive && Boolean(activeAudio?.playing);
    const isTransPlaying = isTransActive && Boolean(activeAudio?.playing);
    const transLabel =
      lang === "en" && item.textEn ? "English MP3" : "اردو ترجمہ آڈیو";
    const hasTrans = Boolean(
      (lang === "en" && item.textEn) || item.textUr || item.textEn
    );

    return (
      <div
        className="hikam-audio-bar"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        {item.textAr && (
          <button
            type="button"
            className={`hikam-audio-btn${isArActive ? " active" : ""}`}
            onClick={(e) => {
              e.stopPropagation();
              handleToggleTrack(item, "ar");
            }}
            aria-label={`Play Arabic MP3 for ${currentTab.labelEn} ${item.number}`}
          >
            {isArPlaying ? "⏸" : "▶"} عربی آڈیو
          </button>
        )}
        {hasTrans && (
          <button
            type="button"
            className={`hikam-audio-btn${isTransActive ? " active" : ""}`}
            onClick={(e) => {
              e.stopPropagation();
              handleToggleTrack(item, "trans");
            }}
            aria-label={`Play translation MP3 for ${currentTab.labelEn} ${item.number}`}
          >
            {isTransPlaying ? "⏸" : "▶"} {transLabel}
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
              {activeAudio.chunkIdx + 1}/{activeAudio.totalChunks}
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
    const key = `${category}-${item.number}`;
    const isActive =
      activeAudio?.key === key && activeAudio.track === track;
    const isPlaying = isActive && Boolean(activeAudio?.playing);
    const label =
      track === "ar"
        ? "عربی آڈیو (MP3)"
        : lang === "en" && item.textEn
        ? "Listen English (MP3)"
        : "اردو ترجمہ سنیں (MP3)";

    return (
      <div className="nahj-section-audio-row" dir="rtl">
        <button
          type="button"
          className={`hikam-audio-btn${isActive ? " active" : ""}`}
          onClick={() => handleToggleTrack(item, track)}
        >
          {isPlaying ? "⏸ روکیں" : `▶ ${label}`}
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
              حصہ {activeAudio.chunkIdx + 1} / {activeAudio.totalChunks}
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
  const activeTransPara =
    selectedItem &&
    activeAudio?.key === selectedKey &&
    activeAudio.track === "trans"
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
                <span className="setting-value-badge">
                  #{selectedItem.number}
                </span>
              </div>

              {selectedItem.titleAr && (
                <h2 className="nahj-reader-title" dir="rtl" lang="ar">
                  {selectedItem.titleAr}
                </h2>
              )}
              {selectedItem.titleEn && (
                <p className="masail-chapter-sub">{selectedItem.titleEn}</p>
              )}

              {selectedItem.textAr && renderReaderSectionPlayer(selectedItem, "ar")}

              {lang === "none" && selectedItem.textUr && (
                <div className="nahj-only-trans-audio">
                  {renderReaderSectionPlayer(selectedItem, "trans")}
                </div>
              )}

              <div className="nahj-reader-body" dir="rtl" lang="ar">
                {selectedItem.textAr
                  .split(/\n+/)
                  .filter(Boolean)
                  .map((para, idx) => (
                    <p
                      key={idx}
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
                    {renderReaderSectionPlayer(selectedItem, "trans")}
                  </div>
                  {selectedItem.textUr
                    .split(/\n+/)
                    .filter(Boolean)
                    .map((para, idx) => (
                      <p
                        key={idx}
                        className={`verse-translation rtl clickable-para${
                          activeTransPara === idx ? " active" : ""
                        }`}
                        onClick={() => startTrackAt(selectedItem, "trans", idx)}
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
                    {renderReaderSectionPlayer(selectedItem, "trans")}
                  </div>
                  {selectedItem.textEn
                    .split(/\n+/)
                    .filter(Boolean)
                    .map((para, idx) => (
                      <p
                        key={idx}
                        className={`verse-translation clickable-para${
                          activeTransPara === idx ? " active" : ""
                        }`}
                        onClick={() => startTrackAt(selectedItem, "trans", idx)}
                        title="Click to play English audio from this paragraph"
                      >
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
                      item.textAr.length > 150
                        ? `${item.textAr.slice(0, 150)}…`
                        : item.textAr;
                    const urPreview =
                      item.textUr.length > 150
                        ? `${item.textUr.slice(0, 150)}…`
                        : item.textUr;
                    const enPreview =
                      item.textEn.length > 150
                        ? `${item.textEn.slice(0, 150)}…`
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

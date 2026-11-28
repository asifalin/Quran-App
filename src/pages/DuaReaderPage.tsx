import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import pagesBg from "@/assets/images/pages.png";
import { useAppSettings } from "@/context/AppSettingsContext";
import {
  countCachedAudioUrls,
  downloadAudioListOffline,
  fetchAndCacheAudioObjectUrl,
} from "@/utils/offlineCache";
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

const BASE_RAW =
  "https://raw.githubusercontent.com/saeedjassani/ShiaCompanion/master/assets";
const AUDIO_BASE = "https://pub-ee9041af06e644c2932c50c137c28aef.r2.dev/";
const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2] as const;

function hasArabic(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

function parseDuaData(
  rawData: string,
  urduSegments: Record<string, string>
): DuaSegment[] {
  const lines = rawData
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const segments: DuaSegment[] = [];
  let pendingNote: string | undefined;
  let current: DuaSegment | null = null;
  let segIndex = 0;

  for (const line of lines) {
    if (hasArabic(line)) {
      if (current) {
        segments.push(current);
      }
      current = {
        index: segIndex,
        note: pendingNote,
        arabic: line,
        urdu: urduSegments[String(segIndex)],
      };
      pendingNote = undefined;
      segIndex += 1;
    } else if (current) {
      if (!current.transliteration && !current.english) {
        current.transliteration = line;
      } else if (!current.english) {
        current.english = line;
      } else {
        pendingNote = pendingNote ? `${pendingNote} ${line}` : line;
      }
    } else {
      pendingNote = pendingNote ? `${pendingNote} ${line}` : line;
    }
  }

  if (current) {
    segments.push(current);
  }

  return segments;
}

export function DuaReaderPage() {
  const [searchParams] = useSearchParams();
  const id = searchParams.get("id") || "E31";
  const fromCat = searchParams.get("from");
  const { settings, isDuaFavorite, toggleFavoriteDua } = useAppSettings();

  const [title, setTitle] = useState("Loading…");
  const [merits, setMerits] = useState<string | null>(null);
  const [segments, setSegments] = useState<DuaSegment[]>([]);
  const [urduTitle, setUrduTitle] = useState<string | null>(null);
  const [urduParagraphs, setUrduParagraphs] = useState<string[]>([]);
  const [tracks, setTracks] = useState<DuaAudioTrack[]>([]);
  const [selectedTrackIdx, setSelectedTrackIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [lang, setLang] = useState<"en" | "ur" | "none">(
    settings.defaultTranslation
  );
  const [showTranslit, setShowTranslit] = useState<boolean>(
    settings.showTransliteration
  );

  // Audio state (supports both cached MP3 tracks and Arabic+Translation segment voice)
  const [audioMode, setAudioMode] = useState<"mp3" | "voice">("mp3");
  const [isPlaying, setIsPlaying] = useState(false);
  const [isAudioLoading, setIsAudioLoading] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [activeSegmentIdx, setActiveSegmentIdx] = useState<number | null>(null);

  const [cachedTracksCount, setCachedTracksCount] = useState(0);
  const [downloadingAudio, setDownloadingAudio] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);
  const playTokenRef = useRef(0);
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

  useEffect(() => {
    stopAllAudio();
    if (tracks.length === 0 || lang !== "none") {
      setAudioMode("voice");
    } else {
      setAudioMode("mp3");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, tracks.length]);

  function revokeActiveObjectUrl() {
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
      activeObjectUrlRef.current = null;
    }
  }

  function stopAllAudio() {
    playTokenRef.current += 1;
    stopSpeech();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.oncanplay = null;
      audioRef.current.src = "";
      audioRef.current = null;
    }
    revokeActiveObjectUrl();
    setIsPlaying(false);
    setIsAudioLoading(false);
    setActiveSegmentIdx(null);
  }

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError(null);
    setAudioError(null);
    setSelectedTrackIdx(0);
    setDownloadingAudio(false);
    setUrduTitle(null);
    setUrduParagraphs([]);
    stopAllAudio();

    async function loadDua() {
      try {
        const localRes = await fetch(
          `/data/duas/${encodeURIComponent(id)}.json`
        ).catch(() => null);
        if (localRes && localRes.ok) {
          const localJson = (await localRes.json()) as {
            title?: string;
            merits?: string | null;
            data?: string;
            urduSegments?: Record<string, string>;
            urduTitle?: string;
            urduParagraphs?: string[];
            tracks?: DuaAudioTrack[];
          };
          if (!mounted) return;
          const loadedTracks = Array.isArray(localJson.tracks)
            ? localJson.tracks
            : [];
          setTitle(localJson.title || id);
          setMerits(
            typeof localJson.merits === "string" ? localJson.merits : null
          );
          setSegments(
            parseDuaData(localJson.data || "", localJson.urduSegments || {})
          );
          setUrduTitle(
            typeof localJson.urduTitle === "string" ? localJson.urduTitle : null
          );
          setUrduParagraphs(
            Array.isArray(localJson.urduParagraphs)
              ? localJson.urduParagraphs
              : []
          );
          setTracks(loadedTracks);
          setAudioMode(
            loadedTracks.length > 0 && langRef.current === "none"
              ? "mp3"
              : "voice"
          );
          setLoading(false);
          return;
        }

        const [dataRes, urRes, audRes] = await Promise.all([
          fetch(`${BASE_RAW}/zikr/${encodeURIComponent(id)}`),
          fetch(`${BASE_RAW}/zikr_i18n/ur/${encodeURIComponent(id)}.json`).catch(
            () => null
          ),
          fetch(`${BASE_RAW}/zikr_audio.json`).catch(() => null),
        ]);

        if (!dataRes.ok) {
          throw new Error(
            navigator.onLine
              ? "Could not load this Dua / Ziyarat"
              : "Offline — this extra Dua was not cached yet."
          );
        }

        const dataJson = await dataRes.json();
        let urduSegments: Record<string, string> = {};
        if (urRes && urRes.ok) {
          try {
            const urJson = await urRes.json();
            if (urJson?.segments && typeof urJson.segments === "object") {
              urduSegments = urJson.segments;
            }
          } catch {
            // ignore missing Urdu JSON
          }
        }

        let audioTracks: DuaAudioTrack[] = [];
        if (audRes && audRes.ok) {
          try {
            const audJson = await audRes.json();
            const rawList = audJson[id];
            if (Array.isArray(rawList)) {
              audioTracks = rawList
                .filter((e: { file?: string }) => Boolean(e?.file))
                .map((e: { file: string; label?: string; reciter?: string }) => ({
                  url: `${AUDIO_BASE}${e.file
                    .split("/")
                    .map(encodeURIComponent)
                    .join("/")}`,
                  label: e.label || dataJson.title || "Recitation",
                  reciter: e.reciter,
                }));
            }
          } catch {
            // ignore audio index parse errors
          }
        }

        if (!mounted) return;
        setTitle(dataJson.title || id);
        setMerits(typeof dataJson.merits === "string" ? dataJson.merits : null);
        setSegments(parseDuaData(dataJson.data || "", urduSegments));
        setTracks(audioTracks);
        setAudioMode(
          audioTracks.length > 0 && langRef.current === "none" ? "mp3" : "voice"
        );
        setLoading(false);
      } catch (e: unknown) {
        if (!mounted) return;
        setError(e instanceof Error ? e.message : "Failed to load Dua");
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
        "Could not save audio offline. Check your connection and try again."
      );
    } finally {
      setDownloadingAudio(false);
    }
  }

  async function playMp3Track(trackIndex: number) {
    const track = tracks[trackIndex];
    if (!track) return;

    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        setAudioError(null);
        audioRef.current
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => {
            setIsPlaying(false);
            setAudioError("Audio playback failed. Tap Play Audio to retry.");
          });
      }
      return;
    }

    const token = ++playTokenRef.current;
    stopSpeech();
    revokeActiveObjectUrl();
    setAudioError(null);
    setIsAudioLoading(true);

    const resolved = await fetchAndCacheAudioObjectUrl(track.url);
    if (playTokenRef.current !== token) {
      if (resolved.revoke) URL.revokeObjectURL(resolved.src);
      return;
    }

    if (resolved.revoke) {
      activeObjectUrlRef.current = resolved.src;
      countCachedAudioUrls(trackUrls).then(setCachedTracksCount);
    }

    const audio = new Audio(resolved.src);
    audio.preload = "auto";
    audio.playbackRate = speedRef.current;
    audioRef.current = audio;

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
      setAudioError(
        navigator.onLine
          ? "Could not load MP3 track. Try Arabic Voice mode."
          : "This MP3 is not saved offline yet. Tap Save Audio Offline while online, or tap any Arabic line."
      );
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
        setAudioError(
          navigator.onLine
            ? "Playback failed. Tap Play Audio again."
            : "MP3 not cached offline yet. Use Save Audio Offline while online."
        );
      });
  }

  async function playVoiceFromSegment(
    startIndex: number,
    arabicOnlyForTap = false
  ) {
    if (!isSpeechSupported()) {
      setAudioError("Voice recitation is not supported in this browser.");
      return;
    }
    if (segments.length === 0) return;

    stopAllAudio();
    const token = ++playTokenRef.current;
    const isCancelled = () => playTokenRef.current !== token;

    setAudioMode("voice");
    setAudioError(null);
    setIsPlaying(true);

    for (let i = startIndex; i < segments.length; i++) {
      if (isCancelled()) break;
      const seg = segments[i];
      setActiveSegmentIdx(i);

      await speakSegmentText(seg.arabic, "ar", speedRef.current, isCancelled);
      if (isCancelled()) break;

      if (!arabicOnlyForTap) {
        const curLang = langRef.current;
        if (curLang === "en" && seg.english) {
          await speakSegmentText(
            seg.english,
            "en",
            speedRef.current,
            isCancelled
          );
        } else if (curLang === "ur" && seg.urdu) {
          await speakSegmentText(seg.urdu, "ur", speedRef.current, isCancelled);
        }
      }
    }

    if (
      !isCancelled() &&
      !arabicOnlyForTap &&
      langRef.current === "ur" &&
      urduParagraphs.length > 0 &&
      segments.filter((s) => Boolean(s.urdu)).length <= 1
    ) {
      for (const para of urduParagraphs) {
        if (isCancelled()) break;
        await speakSegmentText(para, "ur", speedRef.current, isCancelled);
      }
    }

    if (!isCancelled()) {
      setIsPlaying(false);
      setActiveSegmentIdx(null);
    }
  }

  function handleToggleMainPlay() {
    if (audioMode === "mp3" && tracks.length > 0) {
      playMp3Track(selectedTrackIdx);
      return;
    }

    if (isPlaying) {
      stopAllAudio();
    } else {
      playVoiceFromSegment(activeSegmentIdx ?? 0, false);
    }
  }

  function handleSegmentPlayClick(idx: number, arabicOnlyForTap = false) {
    if (isPlaying && activeSegmentIdx === idx && audioMode === "voice") {
      stopAllAudio();
    } else {
      playVoiceFromSegment(idx, arabicOnlyForTap);
    }
  }

  function handleSelectTrack(idx: number) {
    stopAllAudio();
    setAudioMode("mp3");
    setSelectedTrackIdx(idx);
  }

  const urduSegCount = segments.filter((s) => Boolean(s.urdu)).length;
  const hasFullUrduPanel =
    urduParagraphs.length > 0 && urduSegCount <= 1;
  const hasUrdu = urduSegCount > 0 || urduParagraphs.length > 0;
  const duaSaved = isDuaFavorite(id);
  const backPath = fromCat ? `/duas?cat=${encodeURIComponent(fromCat)}` : "/duas";

  return (
    <div className="reader-container">
      <img src={pagesBg} alt="" className="reader-bg-image" />
      <main className="reader-content">
        <div className="reader-page">
          <header className="reader-header-fixed">
            <Link to={backPath} className="reader-back-link">
              ← Back
            </Link>
            <button
              type="button"
              className={`header-fav-btn${duaSaved ? " active" : ""}`}
              onClick={() => toggleFavoriteDua({ id, title })}
              aria-label={
                duaSaved ? "Remove from Favorites" : "Save to Favorites"
              }
            >
              {duaSaved ? "♥ Saved" : "♡ Favorite"}
            </button>
            <h1 className="reader-header-title dua-reader-title">{title}</h1>
            <p className="reader-header-meta">
              {lang === "none"
                ? "Arabic Recitation"
                : lang === "ur"
                ? "Arabic + Urdu Translation"
                : "Arabic + English Translation"}
            </p>
          </header>

          {loading && <p className="status-text">Loading Dua…</p>}
          {error && <p className="status-text">{error}</p>}

          {!loading && !error && (
            <>
              <div className="selector-row" role="group" aria-label="Language">
                <button
                  type="button"
                  onClick={() => setLang("none")}
                  className={`selector-button${lang === "none" ? " active" : ""}`}
                >
                  Arabic Only
                </button>
                <button
                  type="button"
                  onClick={() => setLang("en")}
                  className={`selector-button${lang === "en" ? " active" : ""}`}
                >
                  English
                </button>
                {hasUrdu && (
                  <button
                    type="button"
                    onClick={() => setLang("ur")}
                    className={`selector-button${lang === "ur" ? " active" : ""}`}
                  >
                    Urdu
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowTranslit((v) => !v)}
                  className={`selector-button${showTranslit ? " active" : ""}`}
                >
                  Transliteration
                </button>
              </div>

              <div className="audio-bar">
                <div className="audio-controls-row">
                  {audioMode === "voice" && (
                    <button
                      type="button"
                      className="audio-step-btn"
                      aria-label="Previous Line"
                      disabled={activeSegmentIdx === null || activeSegmentIdx <= 0}
                      onClick={() =>
                        activeSegmentIdx !== null &&
                        playVoiceFromSegment(activeSegmentIdx - 1)
                      }
                    >
                      ⏮
                    </button>
                  )}

                  <button
                    type="button"
                    className="audio-button"
                    onClick={handleToggleMainPlay}
                  >
                    {isAudioLoading
                      ? "Loading Audio…"
                      : isPlaying
                      ? "Pause Audio"
                      : audioMode === "voice" && lang !== "none"
                      ? "Play Arabic + Translation"
                      : "Play Audio"}
                  </button>

                  {audioMode === "voice" && (
                    <button
                      type="button"
                      className="audio-step-btn"
                      aria-label="Next Line"
                      disabled={
                        activeSegmentIdx === null ||
                        activeSegmentIdx >= segments.length - 1
                      }
                      onClick={() =>
                        activeSegmentIdx !== null &&
                        playVoiceFromSegment(activeSegmentIdx + 1)
                      }
                    >
                      ⏭
                    </button>
                  )}

                  {(isPlaying || activeSegmentIdx !== null || audioRef.current) && (
                    <button
                      type="button"
                      className="audio-step-btn"
                      aria-label="Stop Audio"
                      onClick={stopAllAudio}
                    >
                      ⏹
                    </button>
                  )}

                  {tracks.length > 0 && (
                    <button
                      type="button"
                      className={`surah-nav-btn${
                        cachedTracksCount >= trackUrls.length ? " active-pill" : ""
                      }`}
                      disabled={
                        downloadingAudio || cachedTracksCount >= trackUrls.length
                      }
                      onClick={handleSaveTracksOffline}
                    >
                      {downloadingAudio
                        ? "Saving Audio…"
                        : cachedTracksCount >= trackUrls.length
                        ? "Audio Saved Offline ✓"
                        : "Save Audio Offline"}
                    </button>
                  )}
                </div>

                {tracks.length > 0 && (
                  <div className="audio-speed-row" role="group" aria-label="Audio Mode">
                    <button
                      type="button"
                      onClick={() => {
                        stopAllAudio();
                        setAudioMode("mp3");
                      }}
                      className={`surah-nav-btn${
                        audioMode === "mp3" ? " active-pill" : ""
                      }`}
                    >
                      Reciter MP3
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopAllAudio();
                        setAudioMode("voice");
                      }}
                      className={`surah-nav-btn${
                        audioMode === "voice" ? " active-pill" : ""
                      }`}
                    >
                      {lang !== "none"
                        ? "Arabic + Translation Voice"
                        : "Arabic Voice"}
                    </button>
                  </div>
                )}

                <div className="audio-speed-row" role="group" aria-label="Playback Speed">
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

                {audioMode === "mp3" && tracks.length > 1 && (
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

                <p className="audio-status-meta">
                  {audioMode === "mp3" && tracks[selectedTrackIdx]
                    ? tracks[selectedTrackIdx].reciter
                      ? `Reciter: ${tracks[selectedTrackIdx].reciter}`
                      : tracks[selectedTrackIdx].label
                    : lang === "ur"
                    ? "Arabic + Urdu — Tap any Arabic text to recite"
                    : lang === "en"
                    ? "Arabic + English — Tap any Arabic text to recite"
                    : "Arabic Voice — Tap any Arabic text or ▶ to recite"}
                </p>

                {audioError && <p className="audio-error-text">{audioError}</p>}
              </div>

              {merits && (
                <div className="merits-card">
                  <p className="merits-text">{merits}</p>
                </div>
              )}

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
                        ?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                  >
                    اردو ترجمہ پڑھیں ↓
                  </button>
                </div>
              )}

              {segments.map((seg) => {
                const isActive =
                  audioMode === "voice" && activeSegmentIdx === seg.index;
                return (
                  <article
                    key={seg.index}
                    ref={(el) => {
                      segmentRefs.current[seg.index] = el;
                    }}
                    className={`verse-card${isActive ? " active" : ""}`}
                  >
                    {seg.note && <p className="dua-note-badge">{seg.note}</p>}
                    <div className="verse-arabic-row">
                      <span
                        className="verse-arabic-text clickable-arabic"
                        dir="rtl"
                        lang="ar"
                        role="button"
                        tabIndex={0}
                        onClick={() => handleSegmentPlayClick(seg.index, true)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleSegmentPlayClick(seg.index, true);
                          }
                        }}
                        title="Tap Arabic text to play Arabic audio"
                      >
                        {seg.arabic}
                      </span>
                      <div className="verse-actions">
                        <button
                          type="button"
                          className={`verse-play-btn${
                            isActive && isPlaying ? " playing" : ""
                          }`}
                          onClick={() => handleSegmentPlayClick(seg.index, false)}
                          aria-label={
                            isActive && isPlaying ? "Stop line" : "Play line"
                          }
                          title={
                            isActive && isPlaying
                              ? "Stop"
                              : lang !== "none"
                              ? "Play Arabic + Translation"
                              : "Play Arabic"
                          }
                        >
                          {isActive && isPlaying ? "⏹" : "▶"}
                        </button>
                      </div>
                    </div>
                    {showTranslit && seg.transliteration && (
                      <p className="dua-translit">{seg.transliteration}</p>
                    )}
                    {lang === "en" && seg.english && (
                      <p className="verse-translation">{seg.english}</p>
                    )}
                    {lang === "ur" && seg.urdu && (
                      <p className="verse-translation rtl" dir="rtl" lang="ur">
                        {seg.urdu}
                      </p>
                    )}
                  </article>
                );
              })}

              {lang === "ur" && hasFullUrduPanel && (
                <section
                  id="full-urdu-translation"
                  className="glass-panel nahj-translation-box rtl"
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
                    <p key={idx} className="verse-translation rtl">
                      {para}
                    </p>
                  ))}
                </section>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}

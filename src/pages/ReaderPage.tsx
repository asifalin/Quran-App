import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import pagesBg from "@/assets/images/pages.png";
import { useAppSettings } from "@/context/AppSettingsContext";
import { getReciterById, resolveAyahAudioUrl } from "@/data/reciters";
import {
  countCachedAudioUrls,
  downloadAudioListOffline,
  getImmediateAudioSrc,
  warmAudioCache,
} from "@/utils/offlineCache";
import { useSmartBack } from "@/utils/scrollRestore";
import { speakSegmentText, stopSpeech } from "@/utils/speechPlayer";

const surahMemoryCache = new Map<number, SurahData>();

type Ayah = {
  number: number;
  text: string;
  enTranslation?: string;
  urTranslation?: string;
  audioUrl?: string;
  isBismillah?: boolean;
};

const TRANSLATION_OPTIONS = [
  { value: "none", label: "Arabic Only" },
  { value: "en", label: "English" },
  { value: "ur", label: "Urdu" },
] as const;

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2] as const;

type SurahData = {
  number: number;
  name: string;
  englishName: string;
  revelationType: string;
  bismillahPre: boolean;
  ayahCount: number;
  ayahs: Ayah[];
};

const BISMILLAH_ARABIC = "بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ";
const BISMILLAH_EN =
  "In the name of Allah, the Entirely Merciful, the Especially Merciful.";
const BISMILLAH_UR =
  "شروع اللہ کے نام سے جو بڑا مہربان نہایت رحم والا ہے۔";
const BISMILLAH_AUDIO_URL = "https://verses.quran.com/Alafasy/mp3/001001.mp3";

function cleanTranslationText(raw?: string): string | undefined {
  if (!raw) return undefined;
  return raw
    .replace(/<sup[^>]*>.*?<\/sup>/gi, "")
    .replace(/<[^>]+>/g, "")
    .trim();
}

function buildAudioUrl(rawUrl?: string): string | undefined {
  if (!rawUrl) return undefined;
  if (rawUrl.startsWith("http://") || rawUrl.startsWith("https://")) {
    return rawUrl;
  }
  return `https://verses.quran.com/${rawUrl.replace(/^\/+/, "")}`;
}

function capitalize(str: string): string {
  if (!str) return str;
  return str.charAt(0).toUpperCase() + str.slice(1);
}

export function ReaderPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const {
    settings,
    isSurahFavorite,
    toggleFavoriteSurah,
    isAyahFavorite,
    toggleFavoriteAyah,
  } = useAppSettings();

  const idParam = searchParams.get("id") ?? "1";
  const id = Math.min(114, Math.max(1, Number(idParam) || 1));
  const paraParam = searchParams.get("para");
  const shouldAutoPlay = searchParams.get("autoplay") === "1";

  const handleBack = useSmartBack("/quran");
  const [surah, setSurah] = useState<SurahData | null>(
    () => surahMemoryCache.get(id) ?? null
  );
  const [loading, setLoading] = useState(() => !surahMemoryCache.has(id));
  const [error, setError] = useState<string | null>(null);
  const [translation, setTranslation] = useState<"none" | "en" | "ur">(
    settings.defaultTranslation
  );
  const [verseByVerse, setVerseByVerse] = useState(false);

  const [autoPlayNextSurah, setAutoPlayNextSurah] = useState<boolean>(true);
  const [readTranslation, setReadTranslation] = useState<boolean>(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isAudioLoading, setIsAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [activeTrackIndex, setActiveTrackIndex] = useState<number | null>(null);
  const [audioExpanded, setAudioExpanded] = useState(false);

  const [cachedAudioCount, setCachedAudioCount] = useState(0);
  const [downloadingAudio, setDownloadingAudio] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playTokenRef = useRef(0);

  const ayahRefs = useRef<Record<number, HTMLElement | null>>({});
  const autoPlayNextRef = useRef(autoPlayNextSurah);
  autoPlayNextRef.current = autoPlayNextSurah;
  const speedRef = useRef(playbackSpeed);
  speedRef.current = playbackSpeed;
  const translationRef = useRef(translation);
  translationRef.current = translation;
  const readTranslationRef = useRef(readTranslation);
  readTranslationRef.current = readTranslation;
  const surahRef = useRef(surah);
  surahRef.current = surah;

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  function stopAudio(preservePosition = false) {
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
    setIsPlaying(false);
    setIsAudioLoading(false);
    if (!preservePosition) {
      setActiveTrackIndex(null);
    }
  }

  useEffect(() => {
    let mounted = true;
    const cachedSurah = surahMemoryCache.get(id);
    setError(null);
    setAudioError(null);
    setDownloadProgress(null);
    setDownloadingAudio(false);
    stopAudio();

    if (cachedSurah) {
      setSurah(cachedSurah);
      setLoading(false);
      return () => {
        mounted = false;
        stopAudio(true);
      };
    }

    setSurah(null);
    setLoading(true);

    async function loadSurah() {
      try {
        const localRes = await fetch(`/data/surahs/${id}.json`).catch(() => null);
        if (localRes && localRes.ok) {
          const localData = (await localRes.json()) as SurahData;
          if (!mounted) return;
          if (localData && Array.isArray(localData.ayahs)) {
            surahMemoryCache.set(id, localData);
            setSurah(localData);
            setLoading(false);
            return;
          }
        }

        const [chapterRes, versesRes] = await Promise.all([
          fetch(`https://api.quran.com/api/v4/chapters/${id}`),
          fetch(
            `https://api.quran.com/api/v4/verses/by_chapter/${id}?words=false&per_page=300&fields=text_uthmani&audio=7&translations=20,54`
          ),
        ]);

        if (!chapterRes.ok || !versesRes.ok) {
          throw new Error(
            "Failed to load surah. Connect to internet once to sync."
          );
        }

        const [chapterJson, versesJson] = await Promise.all([
          chapterRes.json(),
          versesRes.json(),
        ]);

        if (!mounted) return;

        const chapter = chapterJson.chapter;
        const verses = versesJson.verses;
        if (!chapter || !Array.isArray(verses)) {
          setError("Failed to load surah");
          setLoading(false);
          return;
        }

        const bismillahPre = Boolean(chapter.bismillah_pre);

        const chapterAyahs: Ayah[] = verses.map(
          (v: {
            verse_number: number;
            text_uthmani: string;
            audio?: { url?: string };
            translations?: Array<{ resource_id: number; text: string }>;
          }) => {
            const enObj = v.translations?.find((t) => t.resource_id === 20);
            const urObj = v.translations?.find((t) => t.resource_id === 54);
            return {
              number: bismillahPre ? v.verse_number + 1 : v.verse_number,
              text: (v.text_uthmani ?? "").trim(),
              enTranslation: cleanTranslationText(enObj?.text),
              urTranslation: cleanTranslationText(urObj?.text),
              audioUrl: buildAudioUrl(v.audio?.url),
            };
          }
        );

        const displayAyahs: Ayah[] = bismillahPre
          ? [
              {
                number: 1,
                text: BISMILLAH_ARABIC,
                enTranslation: BISMILLAH_EN,
                urTranslation: BISMILLAH_UR,
                audioUrl: BISMILLAH_AUDIO_URL,
                isBismillah: true,
              },
              ...chapterAyahs,
            ]
          : chapterAyahs;

        const loadedSurah: SurahData = {
          number: chapter.id,
          name: chapter.name_arabic,
          englishName: chapter.name_simple,
          revelationType: capitalize(chapter.revelation_place ?? ""),
          bismillahPre,
          ayahCount: displayAyahs.length,
          ayahs: displayAyahs,
        };
        surahMemoryCache.set(id, loadedSurah);
        setSurah(loadedSurah);
        setLoading(false);
      } catch (e: unknown) {
        if (!mounted) return;
        const message = e instanceof Error ? e.message : "Failed to fetch";
        setError(message);
        setLoading(false);
      }
    }

    loadSurah();

    return () => {
      mounted = false;
      stopAudio(true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (activeTrackIndex === null) return;
    const el = ayahRefs.current[activeTrackIndex];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [activeTrackIndex]);

  const activeReciter = useMemo(
    () => getReciterById(settings.selectedReciter),
    [settings.selectedReciter]
  );

  const audioUrls = useMemo(() => {
    if (!surah) return [];
    return surah.ayahs
      .map((a, idx) =>
        resolveAyahAudioUrl(
          a.audioUrl,
          activeReciter.id,
          surah.number,
          surah.bismillahPre ? idx : idx + 1,
          a.isBismillah
        )
      )
      .filter((u): u is string => Boolean(u));
  }, [surah, activeReciter.id]);

  useEffect(() => {
    stopAudio(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeReciter.id]);

  useEffect(() => {
    let mounted = true;
    if (audioUrls.length === 0) {
      setCachedAudioCount(0);
      return;
    }
    countCachedAudioUrls(audioUrls).then((count) => {
      if (mounted) setCachedAudioCount(count);
    });
    return () => {
      mounted = false;
    };
  }, [audioUrls]);

  async function handleDownloadSurahAudio() {
    if (downloadingAudio || audioUrls.length === 0) return;
    setDownloadingAudio(true);
    setAudioError(null);
    setDownloadProgress({ done: 0, total: audioUrls.length });
    try {
      const done = await downloadAudioListOffline(audioUrls, (d, t) => {
        setDownloadProgress({ done: d, total: t });
        setCachedAudioCount(d);
      });
      setCachedAudioCount(done);
    } catch {
      setAudioError(
        "Could not download audio offline. Connect to internet and try again."
      );
    } finally {
      setDownloadingAudio(false);
    }
  }

  function playTrackAt(index: number, urls: string[], isAuto = false) {
    if (index < 0) {
      stopAudio();
      return;
    }

    if (index >= urls.length) {
      stopAudio();
      if (autoPlayNextRef.current && id < 114) {
        navigate(`/reader?id=${id + 1}&autoplay=1`);
      }
      return;
    }

    const token = ++playTokenRef.current;

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.oncanplay = null;
      audioRef.current.onplaying = null;
    }

    setAudioError(null);
    setIsAudioLoading(true);
    setActiveTrackIndex(index);

    const immediateSrc = getImmediateAudioSrc(urls[index]);

    const startAudioElement = (srcUrl: string, allowProxyFallback: boolean) => {
      const audio = new Audio(srcUrl);
      audio.preload = "auto";
      audio.playbackRate = speedRef.current;
      audioRef.current = audio;

      audio.onplaying = () => {
        if (audioRef.current !== audio || playTokenRef.current !== token) return;
        setIsPlaying(true);
        setIsAudioLoading(false);
        if (navigator.onLine) {
          warmAudioCache(urls[index]);
          if (index + 1 < urls.length) {
            warmAudioCache(urls[index + 1]);
          }
        }
      };

      audio.oncanplay = () => {
        if (audioRef.current === audio && playTokenRef.current === token) {
          setIsAudioLoading(false);
        }
      };

      audio.onended = async () => {
        if (audioRef.current !== audio || playTokenRef.current !== token) return;
        const curTrans = translationRef.current;
        const curAyah = surahRef.current?.ayahs[index];
        if (readTranslationRef.current && curTrans !== "none" && curAyah) {
          const transText =
            curTrans === "en" ? curAyah.enTranslation : curAyah.urTranslation;
          if (transText) {
            await speakSegmentText(
              transText,
              curTrans,
              speedRef.current,
              () => playTokenRef.current !== token
            );
          }
        }
        if (playTokenRef.current === token) {
          playTrackAt(index + 1, urls, false);
        }
      };

      audio.onerror = () => {
        if (audioRef.current !== audio || playTokenRef.current !== token) return;
        if (allowProxyFallback && navigator.onLine) {
          const proxyUrl = `/api/audio-proxy?url=${encodeURIComponent(urls[index])}`;
          startAudioElement(proxyUrl, false);
          return;
        }
        setIsAudioLoading(false);
        setIsPlaying(false);
        setAudioError(
          navigator.onLine
            ? "Could not play audio. Check your connection and try again."
            : "This Ayah audio is not saved offline yet. Connect once & tap Save Audio Offline."
        );
      };

      audio
        .play()
        .then(() => {
          if (audioRef.current === audio && playTokenRef.current === token) {
            setIsPlaying(true);
            setIsAudioLoading(false);
          }
        })
        .catch(() => {
          if (audioRef.current !== audio || playTokenRef.current !== token) return;
          if (allowProxyFallback && navigator.onLine) {
            const proxyUrl = `/api/audio-proxy?url=${encodeURIComponent(urls[index])}`;
            startAudioElement(proxyUrl, false);
            return;
          }
          setIsPlaying(false);
          setIsAudioLoading(false);
          if (isAuto) {
            setActiveTrackIndex(null);
            audioRef.current = null;
          } else {
            setAudioError(
              navigator.onLine
                ? "Playback was blocked or failed. Tap Play to retry."
                : "Offline audio not cached for this Ayah yet."
            );
          }
        });
    };

    startAudioElement(
      immediateSrc,
      !immediateSrc.startsWith("/api/audio-proxy") &&
        !immediateSrc.startsWith("blob:")
    );
  }

  // Auto-play Surah audio when opened with autoplay=1
  useEffect(() => {
    if (!loading && surah && shouldAutoPlay && audioUrls.length > 0) {
      playTrackAt(0, audioUrls, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, surah?.number, shouldAutoPlay]);

  function handleToggleMainAudio() {
    if (audioUrls.length === 0) return;

    if (!audioRef.current) {
      playTrackAt(activeTrackIndex ?? 0, audioUrls, false);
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
          setAudioError("Playback failed. Tap Play to retry.");
        });
    }
  }

  function handleAyahAudioClick(idx: number) {
    if (audioUrls.length === 0) return;

    if (activeTrackIndex === idx && audioRef.current) {
      handleToggleMainAudio();
    } else {
      playTrackAt(idx, audioUrls, false);
    }
  }

  function cycleSpeed() {
    const curIdx = SPEED_OPTIONS.indexOf(
      playbackSpeed as (typeof SPEED_OPTIONS)[number]
    );
    const next = SPEED_OPTIONS[(curIdx + 1) % SPEED_OPTIONS.length];
    setPlaybackSpeed(next);
  }

  const activeAyah =
    surah && activeTrackIndex !== null ? surah.ayahs[activeTrackIndex] : null;
  const surahSaved = isSurahFavorite(id);

  return (
    <div className="reader-container">
      <img src={pagesBg} alt="" className="reader-bg-image" />
      <main className="reader-content">
        <div className="reader-page">
          {loading && <p className="status-text">Loading Surah…</p>}
          {error && <p className="status-text">{error}</p>}
          {surah && (
            <>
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
                  className={`header-fav-btn${surahSaved ? " active" : ""}`}
                  onClick={() => toggleFavoriteSurah(id)}
                  aria-label={
                    surahSaved
                      ? "Remove Surah from Favorites"
                      : "Save Surah to Favorites"
                  }
                >
                  {surahSaved ? "♥ Saved" : "♡ Favorite"}
                </button>
                <h1 className="reader-header-title" dir="rtl">
                  {surah.name}
                </h1>
                <p className="reader-header-meta">
                  {paraParam ? `Para ${paraParam} · ` : ""}
                  {surah.englishName} · {surah.revelationType} ·{" "}
                  {surah.ayahCount} Ayahs
                </p>
                <div className="reader-surah-nav">
                  <button
                    type="button"
                    className="surah-nav-btn"
                    disabled={id <= 1}
                    onClick={() => navigate(`/reader?id=${id - 1}`)}
                  >
                    ‹ Prev Surah
                  </button>
                  <button
                    type="button"
                    className="surah-nav-btn"
                    disabled={id >= 114}
                    onClick={() => navigate(`/reader?id=${id + 1}`)}
                  >
                    Next Surah ›
                  </button>
                </div>
              </header>

              <div className="selector-row" role="group" aria-label="Translation">
                {TRANSLATION_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setTranslation(option.value)}
                    className={`selector-button${
                      translation === option.value ? " active" : ""
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>

              {audioUrls.length > 0 ? (
                <div className="audio-bar-compact">
                  <div className="audio-compact-main">
                    <button
                      type="button"
                      className="audio-step-btn"
                      aria-label="Previous Ayah"
                      disabled={activeTrackIndex === null || activeTrackIndex <= 0}
                      onClick={() =>
                        activeTrackIndex !== null &&
                        playTrackAt(activeTrackIndex - 1, audioUrls, false)
                      }
                    >
                      ⏮
                    </button>

                    <button
                      type="button"
                      className="audio-play-pill"
                      onClick={handleToggleMainAudio}
                    >
                      <span className="audio-play-arrow" aria-hidden="true">
                        {isAudioLoading ? "⏳" : isPlaying ? "⏸" : "▶"}
                      </span>
                      <span>
                        {isAudioLoading
                          ? "Loading…"
                          : isPlaying
                          ? "Pause"
                          : activeTrackIndex !== null
                          ? "Resume"
                          : "Play"}
                      </span>
                    </button>

                    <button
                      type="button"
                      className="audio-step-btn"
                      aria-label="Next Ayah"
                      disabled={
                        activeTrackIndex === null ||
                        activeTrackIndex >= audioUrls.length - 1
                      }
                      onClick={() =>
                        activeTrackIndex !== null &&
                        playTrackAt(activeTrackIndex + 1, audioUrls, false)
                      }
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
                      title="More audio controls"
                    >
                      ▾
                    </button>
                  </div>

                  <p className="audio-compact-meta">
                    {activeAyah
                      ? `Ayah ${activeAyah.number}/${surah.ayahCount} · ${activeReciter.urduName}`
                      : `${activeReciter.urduName} · ${surah.ayahCount} Ayahs`}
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
                        <button
                          type="button"
                          className={`surah-nav-btn${
                            autoPlayNextSurah ? " active-pill" : ""
                          }`}
                          onClick={() => setAutoPlayNextSurah((v) => !v)}
                        >
                          Next Surah: {autoPlayNextSurah ? "Auto" : "Off"}
                        </button>
                        {translation !== "none" && (
                          <>
                            <button
                              type="button"
                              className={`surah-nav-btn${
                                readTranslation ? " active-pill" : ""
                              }`}
                              onClick={() => setReadTranslation((v) => !v)}
                            >
                              Read Trans: {readTranslation ? "On" : "Off"}
                            </button>
                            <button
                              type="button"
                              className={`surah-nav-btn${
                                verseByVerse ? " active-pill" : ""
                              }`}
                              onClick={() => setVerseByVerse((v) => !v)}
                            >
                              {verseByVerse ? "ملا کر پڑھیں" : "آیت بہ آیت"}
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          className={`surah-nav-btn${
                            cachedAudioCount >= audioUrls.length
                              ? " active-pill"
                              : ""
                          }`}
                          disabled={
                            downloadingAudio ||
                            cachedAudioCount >= audioUrls.length
                          }
                          onClick={handleDownloadSurahAudio}
                        >
                          {downloadingAudio && downloadProgress
                            ? `Saving ${downloadProgress.done}/${downloadProgress.total}…`
                            : cachedAudioCount >= audioUrls.length
                            ? "Saved Offline ✓"
                            : "Save Audio Offline"}
                        </button>
                        <Link to="/settings" className="surah-nav-btn">
                          Change Qari
                        </Link>
                      </div>
                    </div>
                  )}

                  {audioError && <p className="audio-error-text">{audioError}</p>}
                </div>
              ) : (
                <p className="status-text">
                  Audio not available for this surah.
                </p>
              )}

              {(() => {
                const hasTopBismillah =
                  (surah.bismillahPre || surah.number === 1) &&
                  surah.ayahs.length > 0;
                const topBismillah = hasTopBismillah ? surah.ayahs[0] : null;
                const bodyOffset = hasTopBismillah ? 1 : 0;
                const bodyAyahs = hasTopBismillah
                  ? surah.ayahs.slice(1)
                  : surah.ayahs;

                const bismillahTranslation = topBismillah
                  ? translation === "en"
                    ? topBismillah.enTranslation
                    : translation === "ur"
                    ? topBismillah.urTranslation
                    : undefined
                  : undefined;
                const isBismillahActive = activeTrackIndex === 0;
                const isBismillahFav = topBismillah
                  ? isAyahFavorite(id, topBismillah.number)
                  : false;

                return (
                  <>
                    {topBismillah && (
                      <article
                        ref={(el) => {
                          ayahRefs.current[0] = el;
                        }}
                        className={`bismillah-card${
                          isBismillahActive ? " active" : ""
                        }`}
                      >
                        <p
                          className="bismillah-arabic"
                          dir="rtl"
                          lang="ar"
                          role="button"
                          tabIndex={0}
                          onClick={() => handleAyahAudioClick(0)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleAyahAudioClick(0);
                            }
                          }}
                          title={`Tap to ${
                            isBismillahActive && isPlaying ? "pause" : "play"
                          } Bismillah`}
                        >
                          {topBismillah.text}
                        </p>
                        {bismillahTranslation && (
                          <p
                            className={`bismillah-translation${
                              translation === "ur" ? " rtl" : ""
                            }`}
                          >
                            {bismillahTranslation}
                          </p>
                        )}
                        <div className="bismillah-actions">
                          <span
                            className="verse-number-badge"
                            title={`Ayah ${topBismillah.number}`}
                          >
                            {topBismillah.number}
                          </span>
                          {topBismillah.audioUrl && (
                            <button
                              type="button"
                              className={`verse-play-btn${
                                isBismillahActive && isPlaying ? " playing" : ""
                              }`}
                              onClick={() => handleAyahAudioClick(0)}
                              aria-label={
                                isBismillahActive && isPlaying
                                  ? `Pause Ayah ${topBismillah.number}`
                                  : `Play Ayah ${topBismillah.number}`
                              }
                            >
                              {isBismillahActive && isPlaying ? "⏸" : "▶"}
                            </button>
                          )}
                          <button
                            type="button"
                            className={`verse-fav-btn${
                              isBismillahFav ? " active" : ""
                            }`}
                            onClick={() =>
                              toggleFavoriteAyah({
                                surahId: id,
                                surahName: surah.englishName,
                                ayahNumber: topBismillah.number,
                                text: topBismillah.text,
                              })
                            }
                            aria-label={
                              isBismillahFav
                                ? `Remove Ayah ${topBismillah.number} from Favorites`
                                : `Bookmark Ayah ${topBismillah.number}`
                            }
                          >
                            {isBismillahFav ? "♥" : "♡"}
                          </button>
                        </div>
                      </article>
                    )}

                    {translation === "none" || !verseByVerse ? (
                      <>
                        <div className="mushaf-flow" dir="rtl" lang="ar">
                          {bodyAyahs.map((a, i) => {
                            const idx = i + bodyOffset;
                            const isActive = activeTrackIndex === idx;
                            const favAyah = isAyahFavorite(id, a.number);
                            return (
                              <span
                                key={a.number}
                                ref={(el) => {
                                  ayahRefs.current[idx] = el;
                                }}
                                className={`mushaf-ayah-inline${
                                  isActive ? " active" : ""
                                }`}
                              >
                                <span
                                  className="mushaf-ayah-text"
                                  role="button"
                                  tabIndex={0}
                                  onClick={() => handleAyahAudioClick(idx)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                      e.preventDefault();
                                      handleAyahAudioClick(idx);
                                    }
                                  }}
                                  title={`Tap to ${
                                    isActive && isPlaying ? "pause" : "play"
                                  } Ayah ${a.number}`}
                                >
                                  {a.text}
                                </span>{" "}
                                <button
                                  type="button"
                                  className={`mushaf-ayah-num${
                                    favAyah ? " bookmarked" : ""
                                  }`}
                                  onClick={() =>
                                    toggleFavoriteAyah({
                                      surahId: id,
                                      surahName: surah.englishName,
                                      ayahNumber: a.number,
                                      text: a.text,
                                    })
                                  }
                                  aria-label={
                                    favAyah
                                      ? `Remove Ayah ${a.number} bookmark`
                                      : `Bookmark Ayah ${a.number}`
                                  }
                                  title={`Ayah ${a.number} — tap to ${
                                    favAyah ? "unbookmark" : "bookmark"
                                  }`}
                                >
                                  {a.number}
                                </button>{" "}
                              </span>
                            );
                          })}
                        </div>

                        {translation !== "none" && (
                          <div
                            className={`mushaf-translation-flow${
                              translation === "ur" ? " rtl" : ""
                            }`}
                            dir={translation === "ur" ? "rtl" : "ltr"}
                            lang={translation}
                          >
                            {bodyAyahs.map((a, i) => {
                              const idx = i + bodyOffset;
                              const isActive = activeTrackIndex === idx;
                              const tText =
                                translation === "en"
                                  ? a.enTranslation
                                  : a.urTranslation;
                              if (!tText) return null;
                              return (
                                <span
                                  key={a.number}
                                  className={`mushaf-trans-inline${
                                    isActive ? " active" : ""
                                  }`}
                                  onClick={() => handleAyahAudioClick(idx)}
                                >
                                  <span className="mushaf-trans-num">
                                    ({a.number})
                                  </span>{" "}
                                  {tText}{" "}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </>
                    ) : (
                      bodyAyahs.map((a, i) => {
                        const idx = i + bodyOffset;
                        const isActive = activeTrackIndex === idx;
                        const favAyah = isAyahFavorite(id, a.number);
                        const translationText =
                          translation === "en"
                            ? a.enTranslation
                            : a.urTranslation;
                        return (
                          <article
                            key={a.number}
                            ref={(el) => {
                              ayahRefs.current[idx] = el;
                            }}
                            className={`verse-card${isActive ? " active" : ""}`}
                          >
                            <div className="verse-arabic-row">
                              <span
                                className="verse-arabic-text clickable-arabic"
                                dir="rtl"
                                lang="ar"
                                role="button"
                                tabIndex={0}
                                onClick={() => handleAyahAudioClick(idx)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    handleAyahAudioClick(idx);
                                  }
                                }}
                                title={`Tap to ${
                                  isActive && isPlaying ? "pause" : "play"
                                } Ayah ${a.number}`}
                              >
                                {a.text}
                              </span>
                              <div className="verse-actions">
                                <span
                                  className="verse-number-badge"
                                  title={`Ayah ${a.number}`}
                                >
                                  {a.number}
                                </span>
                                {a.audioUrl && (
                                  <button
                                    type="button"
                                    className={`verse-play-btn${
                                      isActive && isPlaying ? " playing" : ""
                                    }`}
                                    onClick={() => handleAyahAudioClick(idx)}
                                    aria-label={
                                      isActive && isPlaying
                                        ? `Pause Ayah ${a.number}`
                                        : `Play Ayah ${a.number}`
                                    }
                                    title={
                                      isActive && isPlaying
                                        ? `Pause Ayah ${a.number}`
                                        : `Play Ayah ${a.number}`
                                    }
                                  >
                                    {isActive && isPlaying ? "⏸" : "▶"}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className={`verse-fav-btn${
                                    favAyah ? " active" : ""
                                  }`}
                                  onClick={() =>
                                    toggleFavoriteAyah({
                                      surahId: id,
                                      surahName: surah.englishName,
                                      ayahNumber: a.number,
                                      text: a.text,
                                    })
                                  }
                                  aria-label={
                                    favAyah
                                      ? `Remove Ayah ${a.number} from Favorites`
                                      : `Bookmark Ayah ${a.number}`
                                  }
                                  title={
                                    favAyah ? "Remove bookmark" : "Bookmark Ayah"
                                  }
                                >
                                  {favAyah ? "♥" : "♡"}
                                </button>
                              </div>
                            </div>
                            {translationText ? (
                              <p
                                className={`verse-translation${
                                  translation === "ur" ? " rtl" : ""
                                }`}
                              >
                                {translationText}
                              </p>
                            ) : null}
                          </article>
                        );
                      })
                    )}
                  </>
                );
              })()}
            </>
          )}
        </div>
      </main>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import pagesBg from "@/assets/images/pages.png";
import { useAppSettings } from "@/context/AppSettingsContext";
import { getReciterById, resolveAyahAudioUrl } from "@/data/reciters";
import {
  countCachedAudioUrls,
  downloadAudioListOffline,
  fetchAndCacheAudioObjectUrl,
} from "@/utils/offlineCache";
import { speakSegmentText, stopSpeech } from "@/utils/speechPlayer";

type Ayah = {
  number: number;
  text: string;
  enTranslation?: string;
  urTranslation?: string;
  audioUrl?: string;
  isBismillah?: boolean;
};

const TRANSLATION_OPTIONS = [
  { value: "none", label: "No Translation" },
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

  const [surah, setSurah] = useState<SurahData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [translation, setTranslation] = useState<"none" | "en" | "ur">(
    settings.defaultTranslation
  );

  const [autoPlayNextSurah, setAutoPlayNextSurah] = useState<boolean>(true);
  const [readTranslation, setReadTranslation] = useState<boolean>(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isAudioLoading, setIsAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [activeTrackIndex, setActiveTrackIndex] = useState<number | null>(null);

  const [cachedAudioCount, setCachedAudioCount] = useState(0);
  const [downloadingAudio, setDownloadingAudio] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);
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

  function revokeActiveObjectUrl() {
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
      activeObjectUrlRef.current = null;
    }
  }

  function stopAudio() {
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
    setActiveTrackIndex(null);
  }

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError(null);
    setAudioError(null);
    setDownloadProgress(null);
    setDownloadingAudio(false);
    stopAudio();

    async function loadSurah() {
      try {
        // 1. Offline-first: load bundled Surah JSON (precached by PWA)
        const localRes = await fetch(`/data/surahs/${id}.json`).catch(() => null);
        if (localRes && localRes.ok) {
          const localData = (await localRes.json()) as SurahData;
          if (!mounted) return;
          if (localData && Array.isArray(localData.ayahs)) {
            setSurah(localData);
            setLoading(false);
            return;
          }
        }

        // 2. Fallback to live Quran.com v4 API
        const [chapterRes, versesRes] = await Promise.all([
          fetch(`https://api.quran.com/api/v4/chapters/${id}`),
          fetch(
            `https://api.quran.com/api/v4/verses/by_chapter/${id}?words=false&per_page=300&fields=text_uthmani&audio=7&translations=20,54`
          ),
        ]);

        if (!chapterRes.ok || !versesRes.ok) {
          throw new Error("Failed to load surah. Connect to internet once to sync.");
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

        setSurah({
          number: chapter.id,
          name: chapter.name_arabic,
          englishName: chapter.name_simple,
          revelationType: capitalize(chapter.revelation_place ?? ""),
          bismillahPre,
          ayahCount: displayAyahs.length,
          ayahs: displayAyahs,
        });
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
    };
  }, [id]);

  useEffect(() => {
    return () => {
      stopAudio();
    };
  }, []);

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
    stopAudio();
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
      setAudioError("Could not download audio offline. Connect to internet and try again.");
    } finally {
      setDownloadingAudio(false);
    }
  }

  async function playTrackAt(index: number, urls: string[], isAuto = false) {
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
    }
    revokeActiveObjectUrl();

    setAudioError(null);
    setIsAudioLoading(true);
    setActiveTrackIndex(index);

    const resolved = await fetchAndCacheAudioObjectUrl(urls[index]);
    if (playTokenRef.current !== token) {
      if (resolved.revoke) URL.revokeObjectURL(resolved.src);
      return;
    }

    if (resolved.revoke) {
      activeObjectUrlRef.current = resolved.src;
      countCachedAudioUrls(urls).then(setCachedAudioCount);
    }

    const audio = new Audio(resolved.src);
    audio.preload = "auto";
    audio.playbackRate = speedRef.current;
    audioRef.current = audio;

    // Warm next 3 tracks in cache while online
    if (navigator.onLine) {
      for (let ahead = 1; ahead <= 3; ahead++) {
        if (index + ahead < urls.length) {
          fetchAndCacheAudioObjectUrl(urls[index + ahead]).then((next) => {
            if (next.revoke) URL.revokeObjectURL(next.src);
          });
        }
      }
    }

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
        playTrackAt(index + 1, urls);
      }
    };

    audio.onerror = () => {
      if (audioRef.current !== audio || playTokenRef.current !== token) return;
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
        setIsPlaying(false);
        setIsAudioLoading(false);
        if (isAuto) {
          setActiveTrackIndex(null);
          audioRef.current = null;
        } else {
          setAudioError(
            navigator.onLine
              ? "Playback was blocked or failed. Tap Play Audio to retry."
              : "Offline audio not cached for this Ayah yet."
          );
        }
      });
  }

  // Auto-play Surah audio when opened with autoplay=1 (or advancing Surah-to-Surah)
  useEffect(() => {
    if (!loading && surah && shouldAutoPlay && audioUrls.length > 0) {
      playTrackAt(0, audioUrls, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, surah?.number, shouldAutoPlay]);

  function handleToggleMainAudio() {
    if (audioUrls.length === 0) return;

    if (!audioRef.current || activeTrackIndex === null) {
      playTrackAt(0, audioUrls);
      return;
    }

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
          setAudioError("Playback failed. Tap Play Audio to retry.");
        });
    }
  }

  function handleAyahAudioClick(idx: number) {
    if (audioUrls.length === 0) return;

    if (activeTrackIndex === idx && audioRef.current) {
      handleToggleMainAudio();
    } else {
      playTrackAt(idx, audioUrls);
    }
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
                <Link to="/quran" className="reader-back-link">
                  ← Surahs
                </Link>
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
                <div className="audio-bar">
                  <div className="audio-controls-row">
                    <button
                      type="button"
                      className="audio-step-btn"
                      aria-label="Previous Ayah"
                      disabled={activeTrackIndex === null || activeTrackIndex <= 0}
                      onClick={() =>
                        activeTrackIndex !== null &&
                        playTrackAt(activeTrackIndex - 1, audioUrls)
                      }
                    >
                      ⏮
                    </button>
                    <button
                      type="button"
                      className="audio-button"
                      onClick={handleToggleMainAudio}
                    >
                      {isAudioLoading
                        ? "Loading Audio…"
                        : isPlaying
                        ? "Pause Audio"
                        : activeTrackIndex !== null
                        ? "Resume Audio"
                        : "Play Audio"}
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
                        playTrackAt(activeTrackIndex + 1, audioUrls)
                      }
                    >
                      ⏭
                    </button>
                    {activeTrackIndex !== null && (
                      <button
                        type="button"
                        className="audio-step-btn"
                        aria-label="Stop Audio"
                        onClick={stopAudio}
                      >
                        ⏹
                      </button>
                    )}
                    <button
                      type="button"
                      className={`surah-nav-btn${
                        autoPlayNextSurah ? " active-pill" : ""
                      }`}
                      onClick={() => setAutoPlayNextSurah((v) => !v)}
                    >
                      Auto-Play Next Surah: {autoPlayNextSurah ? "On" : "Off"}
                    </button>
                    {translation !== "none" && (
                      <button
                        type="button"
                        className={`surah-nav-btn${
                          readTranslation ? " active-pill" : ""
                        }`}
                        onClick={() => setReadTranslation((v) => !v)}
                      >
                        Read Translation: {readTranslation ? "On" : "Off"}
                      </button>
                    )}
                    <button
                      type="button"
                      className={`surah-nav-btn${
                        cachedAudioCount >= audioUrls.length ? " active-pill" : ""
                      }`}
                      disabled={downloadingAudio || cachedAudioCount >= audioUrls.length}
                      onClick={handleDownloadSurahAudio}
                    >
                      {downloadingAudio && downloadProgress
                        ? `Saving ${downloadProgress.done}/${downloadProgress.total}…`
                        : cachedAudioCount >= audioUrls.length
                        ? "Audio Saved Offline ✓"
                        : cachedAudioCount > 0
                        ? `Save Audio Offline (${cachedAudioCount}/${audioUrls.length})`
                        : "Save Audio Offline"}
                    </button>
                    <Link to="/settings" className="surah-nav-btn">
                      Change Qari
                    </Link>
                  </div>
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
                  <p className="audio-status-meta">
                    {activeAyah
                      ? `Reciting Ayah ${activeAyah.number} of ${surah.ayahCount} · ${activeReciter.name} (${activeReciter.urduName})`
                      : `${activeReciter.name} (${activeReciter.urduName}) · ${surah.ayahCount} Ayahs ready`}
                  </p>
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
                          } Ayah ${topBismillah.number}`}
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

                    {translation === "none" ? (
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

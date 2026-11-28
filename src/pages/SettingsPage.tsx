import { useEffect, useMemo, useRef, useState } from "react";
import pagesBg from "@/assets/images/pages.png";
import { PWAInstallButton } from "@/components/PWAInstallButton";
import {
  type ArabicFontOption,
  useAppSettings,
} from "@/context/AppSettingsContext";
import {
  formatReciterLabel,
  getReciterById,
  QURAN_RECITERS,
} from "@/data/reciters";
import {
  getImmediateAudioSrc,
  getOfflineTextSyncCount,
  prefetchAllOfflineTextData,
  warmAudioCache,
} from "@/utils/offlineCache";

const ARABIC_FONTS: Array<{ value: ArabicFontOption; label: string }> = [
  { value: "Scheherazade New", label: "Scheherazade New (Clear Uthmani)" },
  { value: "Amiri", label: "Amiri (Classic Naskh)" },
  { value: "AlMushaf", label: "Al-Mushaf Quran" },
  { value: "AlMajeed", label: "Al-Majeed Quranic" },
  { value: "Noto Naskh Arabic", label: "Noto Naskh Arabic" },
];

export function SettingsPage() {
  const { settings, updateSettings, resetDisplaySettings } = useAppSettings();

  const [pendingReciter, setPendingReciter] = useState<string>(
    settings.selectedReciter
  );
  const [qariFilter, setQariFilter] = useState("");
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [savedQariNotice, setSavedQariNotice] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewTokenRef = useRef(0);

  const [offlineCount, setOfflineCount] = useState<number>(0);
  const [syncingOffline, setSyncingOffline] = useState(false);
  const [syncProgress, setSyncProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);

  useEffect(() => {
    setPendingReciter(settings.selectedReciter);
  }, [settings.selectedReciter]);

  const activePreviewReciter = useMemo(
    () => getReciterById(pendingReciter),
    [pendingReciter]
  );

  const savedReciter = useMemo(
    () => getReciterById(settings.selectedReciter),
    [settings.selectedReciter]
  );

  const filteredReciters = useMemo(() => {
    const q = qariFilter.trim().toLowerCase();
    if (!q) return QURAN_RECITERS;
    return QURAN_RECITERS.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.urduName.includes(qariFilter.trim()) ||
        (r.style && r.style.toLowerCase().includes(q)) ||
        r.id.toLowerCase().includes(q)
    );
  }, [qariFilter]);

  function stopPreviewAudio() {
    previewTokenRef.current += 1;
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.onended = null;
      previewAudioRef.current.onerror = null;
      previewAudioRef.current.onplaying = null;
      previewAudioRef.current.src = "";
      previewAudioRef.current = null;
    }
    setPreviewPlaying(false);
    setPreviewLoading(false);
  }

  useEffect(() => {
    return () => {
      stopPreviewAudio();
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    getOfflineTextSyncCount().then((c) => {
      if (mounted) setOfflineCount(c);
    });
    return () => {
      mounted = false;
    };
  }, []);

  function playBismillahForReciter(reciterId: string) {
    stopPreviewAudio();
    const token = ++previewTokenRef.current;
    setPreviewError(null);
    setPreviewLoading(true);

    const reciter = getReciterById(reciterId);
    const sampleUrl = `${reciter.baseUrl}001001.mp3`;
    const immediateSrc = getImmediateAudioSrc(sampleUrl);

    const startAudio = (srcUrl: string, allowProxyFallback: boolean) => {
      const audio = new Audio(srcUrl);
      audio.preload = "auto";
      previewAudioRef.current = audio;

      audio.onplaying = () => {
        if (previewTokenRef.current === token) {
          setPreviewLoading(false);
          setPreviewPlaying(true);
          warmAudioCache(sampleUrl);
        }
      };

      audio.onended = () => {
        if (previewTokenRef.current === token) {
          stopPreviewAudio();
        }
      };

      audio.onerror = () => {
        if (previewTokenRef.current !== token) return;
        if (allowProxyFallback && !srcUrl.startsWith("/api/audio-proxy")) {
          startAudio(`/api/audio-proxy?url=${encodeURIComponent(sampleUrl)}`, false);
          return;
        }
        stopPreviewAudio();
        setPreviewError("Could not load Bismillah audio. Check connection.");
      };

      audio
        .play()
        .then(() => {
          if (previewTokenRef.current === token) {
            setPreviewLoading(false);
            setPreviewPlaying(true);
          }
        })
        .catch(() => {
          if (previewTokenRef.current !== token) return;
          if (allowProxyFallback && !srcUrl.startsWith("/api/audio-proxy")) {
            startAudio(`/api/audio-proxy?url=${encodeURIComponent(sampleUrl)}`, false);
            return;
          }
          stopPreviewAudio();
          setPreviewError("Tap بسم اللہ سنیں to hear this Qari.");
        });
    };

    startAudio(immediateSrc, true);
  }

  function handleSelectQari(nextId: string) {
    setPendingReciter(nextId);
    setSavedQariNotice(null);
    void playBismillahForReciter(nextId);
  }

  function handleSaveReciter() {
    updateSettings({ selectedReciter: pendingReciter });
    setSavedQariNotice(
      `✓ ${activePreviewReciter.urduName} محفوظ ہو گئے — اب تمام سورتیں انہی کی آواز میں تلاوت ہوں گی`
    );
    void playBismillahForReciter(pendingReciter);
  }

  const isDirtyReciter = pendingReciter !== settings.selectedReciter;

  async function handleSyncOfflineAll() {
    if (syncingOffline) return;
    setSyncingOffline(true);
    setSyncProgress({ done: 0, total: 350 });
    try {
      await prefetchAllOfflineTextData((done, total) => {
        setSyncProgress({ done, total });
      });
      const c = await getOfflineTextSyncCount();
      setOfflineCount(c);
    } finally {
      setSyncingOffline(false);
    }
  }

  return (
    <div className="home-container">
      <img src={pagesBg} alt="" className="home-bg-image" />
      <main className="home-safe-area">
        <header className="top-header">
          <div className="top-header-badge">
            <span className="top-header-badge-text">Settings</span>
          </div>
          <h1 className="top-header-title" dir="rtl">
            الإعدادات
          </h1>
          <p className="top-header-subtitle">
            Select Quran Qari (listen Bismillah preview &amp; save), fonts &amp; Offline Library
          </p>
          <div className="top-header-actions">
            <PWAInstallButton />
          </div>
        </header>

        <section className="glass-panel settings-group">
          <div className="setting-row-head">
            <h2 className="section-heading">
              Quran Reciter (قاری منتخب کریں)
            </h2>
            <span className="setting-value-badge">
              {filteredReciters.length} / {QURAN_RECITERS.length} Qaris
            </span>
          </div>

          <input
            type="search"
            value={qariFilter}
            onChange={(e) => setQariFilter(e.target.value)}
            placeholder="Filter Qari by name (e.g. Abdul Basit, Minshawi, Parhizgar, قاری)..."
            className="surah-search-input"
            aria-label="Filter Quran Reciters"
          />

          <select
            aria-label="Select Quran Reciter"
            value={pendingReciter}
            onChange={(e) => handleSelectQari(e.target.value)}
            className="glass-select setting-full-select"
          >
            {filteredReciters.length === 0 ? (
              <option value={pendingReciter}>
                No Qari matched — {formatReciterLabel(activePreviewReciter)}
              </option>
            ) : (
              <>
                {!filteredReciters.some((r) => r.id === pendingReciter) && (
                  <option value={pendingReciter}>
                    {formatReciterLabel(activePreviewReciter)}
                  </option>
                )}
                {filteredReciters.map((r) => (
                  <option key={r.id} value={r.id}>
                    {formatReciterLabel(r)}
                  </option>
                ))}
              </>
            )}
          </select>

          <div className="qari-bismillah-preview">
            <p className="bismillah-arabic setting-bismillah-text" dir="rtl" lang="ar">
              بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ
            </p>
            <p className="qari-active-name" dir="rtl">
              {activePreviewReciter.urduName}
              {activePreviewReciter.style
                ? ` (${activePreviewReciter.style})`
                : ""}
              {" — "}
              {activePreviewReciter.name}
            </p>
            <div className="qari-preview-actions">
              <button
                type="button"
                onClick={() => {
                  if (previewPlaying) {
                    stopPreviewAudio();
                  } else {
                    void playBismillahForReciter(pendingReciter);
                  }
                }}
                disabled={previewLoading}
                className={`surah-nav-btn${previewPlaying ? " active-pill" : ""}`}
              >
                {previewLoading
                  ? "Loading Bismillah…"
                  : previewPlaying
                  ? "⏹ بسم اللہ روکیں"
                  : "▶ بسم اللہ سنیں"}
              </button>
              <button
                type="button"
                onClick={handleSaveReciter}
                className="audio-button"
              >
                {isDirtyReciter
                  ? "✓ قاری محفوظ کریں (Save Qari)"
                  : "✓ محفوظ شدہ قاری (Saved)"}
              </button>
            </div>
            <p className="status-text" style={{ margin: 0, textAlign: "center" }} dir="rtl">
              تمام سورتوں کے لیے منتخب قاری: {savedReciter.urduName} ({savedReciter.name})
            </p>
            {savedQariNotice && (
              <p className="qari-saved-notice" dir="rtl">
                {savedQariNotice}
              </p>
            )}
          </div>
          {previewError && <p className="audio-error-text">{previewError}</p>}
        </section>

        <section className="glass-panel settings-group">
          <div className="setting-row-head">
            <h2 className="section-heading">Arabic Font Size</h2>
            <span className="setting-value-badge">
              {settings.arabicFontSize}px
            </span>
          </div>
          <div className="slider-controls">
            <button
              type="button"
              className="surah-nav-btn"
              onClick={() =>
                updateSettings({
                  arabicFontSize: Math.max(22, settings.arabicFontSize - 2),
                })
              }
            >
              A-
            </button>
            <input
              type="range"
              min={22}
              max={48}
              step={1}
              value={settings.arabicFontSize}
              onChange={(e) =>
                updateSettings({ arabicFontSize: Number(e.target.value) })
              }
              className="setting-slider"
              aria-label="Arabic Font Size"
            />
            <button
              type="button"
              className="surah-nav-btn"
              onClick={() =>
                updateSettings({
                  arabicFontSize: Math.min(48, settings.arabicFontSize + 2),
                })
              }
            >
              A+
            </button>
          </div>
          <p className="verse-arabic-text setting-preview-arabic" dir="rtl">
            بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ
          </p>
        </section>

        <section className="glass-panel settings-group">
          <div className="setting-row-head">
            <h2 className="section-heading">Translation Font Size</h2>
            <span className="setting-value-badge">
              {settings.translationFontSize}px
            </span>
          </div>
          <div className="slider-controls">
            <button
              type="button"
              className="surah-nav-btn"
              onClick={() =>
                updateSettings({
                  translationFontSize: Math.max(
                    14,
                    settings.translationFontSize - 1
                  ),
                })
              }
            >
              A-
            </button>
            <input
              type="range"
              min={14}
              max={28}
              step={1}
              value={settings.translationFontSize}
              onChange={(e) =>
                updateSettings({
                  translationFontSize: Number(e.target.value),
                })
              }
              className="setting-slider"
              aria-label="Translation Font Size"
            />
            <button
              type="button"
              className="surah-nav-btn"
              onClick={() =>
                updateSettings({
                  translationFontSize: Math.min(
                    28,
                    settings.translationFontSize + 1
                  ),
                })
              }
            >
              A+
            </button>
          </div>
          <p className="verse-translation setting-preview-trans">
            In the name of Allah, the Entirely Merciful, the Especially Merciful.
          </p>
          <p className="verse-translation rtl setting-preview-trans" dir="rtl">
            شروع اللہ کے نام سے جو بڑا مہربان نہایت رحم والا ہے۔
          </p>
        </section>

        <section className="glass-panel settings-group">
          <div className="setting-row-head">
            <h2 className="section-heading">Arabic Script Font</h2>
          </div>
          <select
            aria-label="Arabic Font Family"
            value={settings.arabicFontFamily}
            onChange={(e) =>
              updateSettings({
                arabicFontFamily: e.target.value as ArabicFontOption,
              })
            }
            className="glass-select setting-full-select"
          >
            {ARABIC_FONTS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>

          <div className="setting-row-head" style={{ marginTop: 14 }}>
            <h2 className="section-heading">Default Translation</h2>
          </div>
          <div className="selector-row">
            {(
              [
                { value: "none", label: "No Translation" },
                { value: "en", label: "English" },
                { value: "ur", label: "Urdu" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() =>
                  updateSettings({ defaultTranslation: opt.value })
                }
                className={`selector-button${
                  settings.defaultTranslation === opt.value ? " active" : ""
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="setting-row-head" style={{ marginTop: 10 }}>
            <h2 className="section-heading">Dua Transliteration</h2>
            <button
              type="button"
              onClick={() =>
                updateSettings({
                  showTransliteration: !settings.showTransliteration,
                })
              }
              className={`surah-nav-btn${
                settings.showTransliteration ? " active-pill" : ""
              }`}
            >
              {settings.showTransliteration ? "Shown" : "Hidden"}
            </button>
          </div>

          <div style={{ marginTop: 14 }}>
            <button
              type="button"
              onClick={resetDisplaySettings}
              className="surah-nav-btn"
            >
              Reset Font &amp; Display Settings
            </button>
          </div>
        </section>

        <section className="glass-panel settings-group">
          <div className="setting-row-head">
            <h2 className="section-heading">Offline Quran &amp; Duas Pack</h2>
            <span className="setting-value-badge">
              {offlineCount}/114 Surahs
            </span>
          </div>
          <p className="status-text" style={{ marginTop: 0 }}>
            All 114 Surahs (Arabic, Urdu &amp; English), 30 Paras, Mafatih al-Jinan,
            Wazaif, Sahifa Sajjadiya, Tehzeeb ul Islam, Risalat al-Huquq, Ahadith,
            all 28 Munajat, Nahj al-Balagha &amp; Tauzih ul Masail work offline.
            Tap below to sync everything on this device.
          </p>
          <div>
            <button
              type="button"
              onClick={handleSyncOfflineAll}
              disabled={syncingOffline}
              className="audio-button"
            >
              {syncingOffline && syncProgress
                ? `Syncing Offline Data (${syncProgress.done}/${syncProgress.total})…`
                : offlineCount >= 114
                ? "Offline Library Ready ✓ (Re-Sync)"
                : "Download Complete Offline Library"}
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}

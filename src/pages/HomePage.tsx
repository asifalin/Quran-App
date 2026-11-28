import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { SurahCard } from "@/components/SurahCard";
import { useAppSettings } from "@/context/AppSettingsContext";
import { SURAH_LIST } from "@/data/surah-list";
import pagesBg from "@/assets/images/pages.png";
import { useScrollMemory, useSmartBack } from "@/utils/scrollRestore";

type BrowseMode = "surahs" | "paras";

type JuzEntry = {
  juzNumber: number;
  surahIds: number[];
  versesCount: number;
};

const PARA_ARABIC_NAMES = [
  "الم",
  "سيقول",
  "تلك الرسل",
  "لن تنالوا",
  "والمحصنات",
  "لا يحب الله",
  "وإذا سمعوا",
  "ولو أننا",
  "قال الملأ",
  "واعلموا",
  "يعتذرون",
  "وما من دابة",
  "وما أبرئ",
  "ربما",
  "سبحان الذي",
  "قال ألم",
  "اقترب للناس",
  "قد أفلح",
  "وقال الذين",
  "أمن خلق",
  "اتل ما أوحي",
  "ومن يقنت",
  "وما لي",
  "فمن أظلم",
  "إليه يرد",
  "حم",
  "قال فما خطبكم",
  "قد سمع الله",
  "تبارك الذي",
  "عمّ",
];

export function HomePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isSurahFavorite, toggleFavoriteSurah } = useAppSettings();
  const [query, setQuery] = useState("");
  const tabParam = searchParams.get("tab");
  const mode: BrowseMode = tabParam === "paras" ? "paras" : "surahs";
  const [juzList, setJuzList] = useState<JuzEntry[]>([]);
  const [loadingJuz, setLoadingJuz] = useState(false);
  const handleBack = useSmartBack("/");
  useScrollMemory(`quran-${mode}`, mode === "surahs" || !loadingJuz);

  useEffect(() => {
    if (mode !== "paras" || juzList.length > 0) return;
    let mounted = true;
    setLoadingJuz(true);

    async function loadJuzs() {
      try {
        const localRes = await fetch("/data/juzs.json").catch(() => null);
        if (localRes && localRes.ok) {
          const localList = (await localRes.json()) as JuzEntry[];
          if (mounted && Array.isArray(localList) && localList.length > 0) {
            setJuzList(localList);
            setLoadingJuz(false);
            return;
          }
        }

        const r = await fetch("https://api.quran.com/api/v4/juzs");
        const json = await r.json();
        if (!mounted || !Array.isArray(json.juzs)) return;
        const byNum = new Map<number, JuzEntry>();
        for (const j of json.juzs) {
          const num = Number(j.juz_number);
          if (!num || byNum.has(num)) continue;
          const surahIds = Object.keys(j.verse_mapping || {})
            .map(Number)
            .filter((n) => !Number.isNaN(n))
            .sort((a, b) => a - b);
          byNum.set(num, {
            juzNumber: num,
            surahIds,
            versesCount: Number(j.verses_count) || 0,
          });
        }
        setJuzList(
          Array.from(byNum.values()).sort((a, b) => a.juzNumber - b.juzNumber)
        );
      } catch {
        // ignore network errors
      } finally {
        if (mounted) setLoadingJuz(false);
      }
    }

    loadJuzs();

    return () => {
      mounted = false;
    };
  }, [mode, juzList.length]);

  function openReader(id: number, extraQuery = "") {
    navigate(`/reader?id=${id}${extraQuery}`);
  }

  const filteredSurahs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SURAH_LIST.filter((s) => {
      if (!q) return true;
      return (
        s.english.toLowerCase().includes(q) ||
        s.arabic.includes(q) ||
        String(s.id) === q
      );
    });
  }, [query]);

  const filteredParas = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return juzList;
    return juzList.filter((j) => {
      const arName = PARA_ARABIC_NAMES[j.juzNumber - 1] ?? "";
      return (
        String(j.juzNumber) === q ||
        `para ${j.juzNumber}`.includes(q) ||
        `juz ${j.juzNumber}`.includes(q) ||
        arName.includes(q)
      );
    });
  }, [juzList, query]);

  return (
    <div className="home-container">
      <img src={pagesBg} alt="" className="home-bg-image" />
      <main className="home-safe-area">
        <header className="top-header reader-header-fixed">
          <button
            type="button"
            className="reader-back-link"
            onClick={handleBack}
          >
            ← Back
          </button>
          <div className="top-header-badge">
            <span className="top-header-badge-text">
              {mode === "paras"
                ? "نورِ ہدایت · 30 Paras"
                : "نورِ ہدایت · 114 Surahs"}
            </span>
          </div>
          <h1 className="top-header-title" dir="rtl">
            القرآن الكريم
          </h1>
          <p className="top-header-subtitle" dir="rtl">
            نورِ ہدایت — مکمل آف لائن قرآن، اردو اور انگریزی ترجمہ
          </p>
        </header>

        <div className="surah-search-wrap">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              mode === "paras"
                ? "Search Para / Juz (e.g. 1, 30)..."
                : "Search Surah by name or number (e.g. Yasin, 36)..."
            }
            className="surah-search-input"
            aria-label="Search Surahs or Paras"
          />
        </div>

        {mode === "paras" ? (
          <section className="surah-grid" aria-label="30 Paras List">
            {loadingJuz && <p className="status-text">Loading 30 Paras…</p>}
            {filteredParas.map((juz) => {
              const firstId = juz.surahIds[0] ?? 1;
              const lastId = juz.surahIds[juz.surahIds.length - 1] ?? firstId;
              const firstName =
                SURAH_LIST.find((s) => s.id === firstId)?.english ?? "";
              const lastName =
                SURAH_LIST.find((s) => s.id === lastId)?.english ?? "";
              const rangeLabel =
                firstId === lastId
                  ? `Para ${juz.juzNumber} · ${firstName}`
                  : `Para ${juz.juzNumber} · ${firstName} – ${lastName}`;
              return (
                <SurahCard
                  key={juz.juzNumber}
                  arabic={
                    PARA_ARABIC_NAMES[juz.juzNumber - 1] ??
                    `الجزء ${juz.juzNumber}`
                  }
                  english={rangeLabel}
                  onPress={() => openReader(firstId, `&para=${juz.juzNumber}`)}
                />
              );
            })}
          </section>
        ) : (
          <section className="surah-grid" aria-label="Surah List">
            {filteredSurahs.map((surah) => (
              <SurahCard
                key={surah.id}
                arabic={surah.arabic}
                english={`${surah.id}. ${surah.english}`}
                isFavorite={isSurahFavorite(surah.id)}
                onToggleFavorite={() => toggleFavoriteSurah(surah.id)}
                onPress={() => openReader(surah.id)}
              />
            ))}
          </section>
        )}
      </main>
    </div>
  );
}

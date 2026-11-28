import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import pagesBg from "@/assets/images/pages.png";
import { useScrollMemory, useSmartBack } from "@/utils/scrollRestore";

type MarjaId = "khamenei" | "sistani";
type MasailLang = "ur" | "en";

type MasailChapter = {
  id: string;
  titleUr: string;
  titleEn: string;
  ur: string[];
  en: string[];
};

const MARJA_META: Record<
  MarjaId,
  {
    nameEn: string;
    nameUr: string;
    subtitle: string;
    file: string;
  }
> = {
  khamenei: {
    nameEn: "Ayatollah Khamenei (Rahbar)",
    nameUr: "آیت اللہ العظمیٰ سید علی خامنہ ای (رہبرِ معظم)",
    subtitle: "Practical Laws & Istifta'at — Office of the Supreme Leader",
    file: "/data/masail/khamenei.json",
  },
  sistani: {
    nameEn: "Ayatollah Sistani",
    nameUr: "آیت اللہ العظمیٰ سید علی حسینی سیستانی",
    subtitle: "Tauzih ul Masail & Islamic Laws",
    file: "/data/masail/sistani.json",
  },
};

export function MasailPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialMarja: MarjaId =
    searchParams.get("marja") === "sistani" ? "sistani" : "khamenei";

  const [marja, setMarja] = useState<MarjaId>(initialMarja);
  const [lang, setLang] = useState<MasailLang>("ur");
  const [query, setQuery] = useState("");
  const [chaptersByMarja, setChaptersByMarja] = useState<
    Partial<Record<MarjaId, MasailChapter[]>>
  >({});
  const [selectedChapter, setSelectedChapter] = useState<MasailChapter | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const listScrollRef = useRef(0);
  const handleBack = useSmartBack("/");
  useScrollMemory(`masail-${marja}`, !loading);

  useEffect(() => {
    const paramMarja = searchParams.get("marja");
    if (paramMarja === "sistani" || paramMarja === "khamenei") {
      setMarja(paramMarja);
      setSelectedChapter(null);
    }
  }, [searchParams]);

  useEffect(() => {
    let mounted = true;
    const cached = chaptersByMarja[marja];
    if (cached) {
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    fetch(MARJA_META[marja].file)
      .then((res) => {
        if (!res.ok) throw new Error("Could not load Tauzih ul Masail offline data.");
        return res.json() as Promise<MasailChapter[]>;
      })
      .then((data) => {
        if (!mounted) return;
        const nonEmpty = data.filter(
          (ch) => (ch.ur && ch.ur.length > 0) || (ch.en && ch.en.length > 0)
        );
        setChaptersByMarja((prev) => ({ ...prev, [marja]: nonEmpty }));
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!mounted) return;
        setError(err instanceof Error ? err.message : "Failed to load rulings.");
        setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [marja, chaptersByMarja]);

  function handleSelectMarja(next: MarjaId) {
    setMarja(next);
    setSelectedChapter(null);
    setSearchParams({ marja: next });
  }

  const activeChapters = chaptersByMarja[marja] ?? [];

  const filteredChapters = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return activeChapters;
    return activeChapters.filter((ch) => {
      const titleMatch =
        ch.titleUr.includes(q) || ch.titleEn.toLowerCase().includes(q);
      if (titleMatch) return true;
      const bodyList = lang === "ur" ? ch.ur : ch.en;
      return bodyList.some((p) => p.toLowerCase().includes(q));
    });
  }, [activeChapters, query, lang]);

  const activeParagraphs = useMemo(() => {
    if (!selectedChapter) return [];
    const primary = lang === "ur" ? selectedChapter.ur : selectedChapter.en;
    const fallback = lang === "ur" ? selectedChapter.en : selectedChapter.ur;
    const list = primary.length > 0 ? primary : fallback;
    const q = query.trim().toLowerCase();
    if (!q) return list;
    const matched = list.filter((p) => p.toLowerCase().includes(q));
    return matched.length > 0 ? matched : list;
  }, [selectedChapter, lang, query]);

  const meta = MARJA_META[marja];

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
              توضیح المسائل
            </h1>
            <p className="reader-header-meta">{meta.nameEn}</p>
            <p className="masail-header-ur" dir="rtl">
              {meta.nameUr}
            </p>
          </header>

          <div className="selector-row" role="group" aria-label="Select Marja">
            <button
              type="button"
              onClick={() => handleSelectMarja("khamenei")}
              className={`selector-button${
                marja === "khamenei" ? " active" : ""
              }`}
            >
              Ayatollah Khamenei (رہبرِ معظم)
            </button>
            <button
              type="button"
              onClick={() => handleSelectMarja("sistani")}
              className={`selector-button${
                marja === "sistani" ? " active" : ""
              }`}
            >
              Ayatollah Sistani (آیت اللہ سیستانی)
            </button>
          </div>

          <div className="selector-row" role="group" aria-label="Language">
            <button
              type="button"
              onClick={() => setLang("ur")}
              className={`selector-button${lang === "ur" ? " active" : ""}`}
            >
              اردو (Urdu)
            </button>
            <button
              type="button"
              onClick={() => setLang("en")}
              className={`selector-button${lang === "en" ? " active" : ""}`}
            >
              English
            </button>
          </div>

          <div className="surah-search-wrap">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search topic or masala (e.g. Wudu, Namaz, Roza, Khums, Taqlid)..."
              className="surah-search-input"
              aria-label="Search Tauzih ul Masail"
            />
          </div>

          {selectedChapter ? (
            <section className="glass-panel nahj-reader-panel">
              <div className="nahj-reader-top">
                <button
                  type="button"
                  className="surah-nav-btn"
                  onClick={() => {
                    setSelectedChapter(null);
                    requestAnimationFrame(() =>
                      window.scrollTo(0, listScrollRef.current)
                    );
                  }}
                >
                  ← تمام ابواب
                </button>
                <span className="setting-value-badge">
                  {activeParagraphs.length} Paragraphs
                </span>
              </div>

              <h2 className="masail-chapter-heading" dir="rtl">
                {selectedChapter.titleUr}
              </h2>
              <p className="masail-chapter-sub">{selectedChapter.titleEn}</p>

              {selectedChapter[lang].length === 0 && (
                <p className="status-text">
                  {lang === "en"
                    ? "Showing Urdu rulings for this chapter:"
                    : "Showing English rulings for this chapter:"}
                </p>
              )}

              <div
                className={`masail-body${
                  (selectedChapter[lang].length > 0 ? lang : lang === "ur" ? "en" : "ur") ===
                  "ur"
                    ? " rtl"
                    : ""
                }`}
              >
                {activeParagraphs.map((para, idx) => (
                  <p key={idx} className="masail-para">
                    {para}
                  </p>
                ))}
              </div>
            </section>
          ) : (
            <>
              {loading && <p className="status-text">Loading Tauzih ul Masail…</p>}
              {error && <p className="status-text">{error}</p>}

              {!loading && !error && (
                <div className="portal-list masail-chapters-list">
                  {filteredChapters.map((ch, idx) => {
                    const count =
                      (lang === "ur" ? ch.ur.length : ch.en.length) ||
                      ch.ur.length ||
                      ch.en.length;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        className="portal-row"
                        onClick={() => {
                          listScrollRef.current = window.scrollY;
                          setSelectedChapter(ch);
                          window.scrollTo(0, 0);
                        }}
                      >
                        <div className="portal-row-left">
                          <span className="portal-row-num">{idx + 1}</span>
                          <div className="portal-row-en-stack">
                            <span className="portal-row-en">{ch.titleEn}</span>
                            <span className="portal-row-sub">
                              {count} rulings · {meta.nameEn}
                            </span>
                          </div>
                        </div>
                        <div className="portal-row-right">
                          <span className="portal-row-ur" dir="rtl">
                            {ch.titleUr}
                          </span>
                          <span className="portal-row-arrow" aria-hidden="true">
                            ‹
                          </span>
                        </div>
                      </button>
                    );
                  })}
                  {filteredChapters.length === 0 && (
                    <p className="status-text masail-empty">
                      No matching chapters found.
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

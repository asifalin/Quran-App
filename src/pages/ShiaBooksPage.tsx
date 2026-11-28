import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import pagesBg from "@/assets/images/pages.png";

type BookId = "mafatih" | "wazaif" | "tehzeeb" | "risalat-al-huquq" | "ahadith";

type ZikrIndexEntry = { id: string; title: string };

type TehzeebData = {
  titleUr: string;
  titleEn: string;
  authorUr: string;
  authorEn: string;
  chapters: Array<{
    id: string;
    titleUr: string;
    titleEn: string;
    ur: string[];
  }>;
};

type RisalaData = {
  titleUr: string;
  titleEn: string;
  authorUr: string;
  authorEn: string;
  entries: Array<{ number: number; ar: string; ur: string }>;
};

type AhadithData = {
  titleUr: string;
  titleEn: string;
  authorUr: string;
  authorEn: string;
  bilingual: Array<{
    num: number;
    speakerAr: string;
    speakerUr: string;
    ar: string;
    ur: string;
    sourceUr: string;
    sourceAr: string;
  }>;
  englishCollection: Array<{ num: number; en: string }>;
};

const BOOK_TABS: Array<{ id: BookId; labelUr: string; labelEn: string }> = [
  { id: "mafatih", labelUr: "مفاتیح الجنان", labelEn: "Mafatih al-Jinan" },
  { id: "wazaif", labelUr: "باقیاتِ صالحات و وظائف", labelEn: "Wazaif & Awrad" },
  { id: "tehzeeb", labelUr: "تہذیب الاسلام", labelEn: "Tehzeeb ul Islam" },
  { id: "risalat-al-huquq", labelUr: "رسالہ حقوقؑ", labelEn: "Risalat al-Huquq" },
  { id: "ahadith", labelUr: "احادیثِ معصومینؑ", labelEn: "Ahadith" },
];

type MafatihSection = {
  id: string;
  titleUr: string;
  titleEn: string;
  match: (id: string) => boolean;
};

const MAFATIH_SECTIONS: MafatihSection[] = [
  {
    id: "taqibaat",
    titleUr: "تعقیباتِ نماز و روزانہ کے اعمال",
    titleEn: "Taqibaat & Daily Prayers",
    match: (id) => /^D\d+$/i.test(id),
  },
  {
    id: "days",
    titleUr: "ہفتے کے ساتوں دنوں کے اعمال، دعائیں و زیارات",
    titleEn: "Days of the Week (Duas, Namaz & Ziyarat)",
    match: (id) => /^[JKLMNOPQ]\d+$/i.test(id),
  },
  {
    id: "namaz",
    titleUr: "مستحب نمازیں (نمازِ شب، جعفر طیار و معصومینؑ)",
    titleEn: "Recommended Namaz",
    match: (id) => /^F\d+$/i.test(id),
  },
  {
    id: "months",
    titleUr: "رجب، شعبان، رمضان، محرم و ذی الحجہ کے اعمال",
    titleEn: "Sacred Months (Rajab, Shaban, Ramadan, Muharram, Dhul-Hijjah)",
    match: (id) => /^(X|Y|Z|AA|AB|AC|AD|AE|AF|AG|AH|AI|AJ|AK|AL|AM|AN|AP|AQ)/i.test(id),
  },
  {
    id: "duas",
    titleUr: "مشہور دعائیں (کمیل، توسل، ندبہ، جوشن کبیر، سمات)",
    titleEn: "Famous Duas",
    match: (id) => /^E\d+$/i.test(id),
  },
  {
    id: "ziyarat",
    titleUr: "زیاراتِ معصومینؑ (عاشوراء، وارث، جامعہ کبیرہ و امین اللہ)",
    titleEn: "Ziyarat of Ahlulbayt (a.s.)",
    match: (id) => /^G\d+$/i.test(id),
  },
  {
    id: "munajat",
    titleUr: "مناجاتِ خمسہ عشر و مناجاتِ امیرالمؤمنینؑ",
    titleEn: "Munajat",
    match: (id) => /^H\d+$/i.test(id) || id === "Y4",
  },
  {
    id: "baqiyat",
    titleUr: "باقیاتِ صالحات و وظائف (استخارہ، عقیق، رزق و حفاظت)",
    titleEn: "Baqiyat al-Salihat & Wazaif",
    match: (id) => /^I\d+/i.test(id),
  },
];

// Single-load module-level caches
let zikrCache: ZikrIndexEntry[] | null = null;
let tehzeebCache: TehzeebData | null = null;
let risalaCache: RisalaData | null = null;
let ahadithCache: AhadithData | null = null;

export function ShiaBooksPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawBook = searchParams.get("book") as BookId | null;
  const activeBook: BookId =
    rawBook && BOOK_TABS.some((b) => b.id === rawBook) ? rawBook : "mafatih";

  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [zikrIndex, setZikrIndex] = useState<ZikrIndexEntry[]>(zikrCache ?? []);
  const [mafatihSec, setMafatihSec] = useState<string>("taqibaat");

  const [tehzeeb, setTehzeeb] = useState<TehzeebData | null>(tehzeebCache);
  const [selectedTehzeebIdx, setSelectedTehzeebIdx] = useState<number | null>(
    null
  );

  const [risala, setRisala] = useState<RisalaData | null>(risalaCache);
  const [ahadith, setAhadith] = useState<AhadithData | null>(ahadithCache);
  const [hadithMode, setHadithMode] = useState<"ur" | "en">("ur");

  useEffect(() => {
    let mounted = true;
    setError(null);

    async function loadBook() {
      if (activeBook === "mafatih" || activeBook === "wazaif") {
        if (zikrCache) {
          setZikrIndex(zikrCache);
          return;
        }
        setLoading(true);
        try {
          const res = await fetch("/data/zikr-index.json");
          if (!res.ok) throw new Error("Failed to load Mafatih index.");
          const data = (await res.json()) as ZikrIndexEntry[];
          zikrCache = data;
          if (mounted) setZikrIndex(data);
        } catch (e: unknown) {
          if (mounted)
            setError(e instanceof Error ? e.message : "Could not load book.");
        } finally {
          if (mounted) setLoading(false);
        }
      } else if (activeBook === "tehzeeb") {
        if (tehzeebCache) {
          setTehzeeb(tehzeebCache);
          return;
        }
        setLoading(true);
        try {
          const res = await fetch("/data/books/tehzeeb.json");
          if (!res.ok) throw new Error("Failed to load Tehzeeb ul Islam.");
          const data = (await res.json()) as TehzeebData;
          tehzeebCache = data;
          if (mounted) setTehzeeb(data);
        } catch (e: unknown) {
          if (mounted)
            setError(e instanceof Error ? e.message : "Could not load book.");
        } finally {
          if (mounted) setLoading(false);
        }
      } else if (activeBook === "risalat-al-huquq") {
        if (risalaCache) {
          setRisala(risalaCache);
          return;
        }
        setLoading(true);
        try {
          const res = await fetch("/data/books/risalat-al-huquq.json");
          if (!res.ok) throw new Error("Failed to load Risalat al-Huquq.");
          const data = (await res.json()) as RisalaData;
          risalaCache = data;
          if (mounted) setRisala(data);
        } catch (e: unknown) {
          if (mounted)
            setError(e instanceof Error ? e.message : "Could not load book.");
        } finally {
          if (mounted) setLoading(false);
        }
      } else if (activeBook === "ahadith") {
        if (ahadithCache) {
          setAhadith(ahadithCache);
          return;
        }
        setLoading(true);
        try {
          const res = await fetch("/data/books/ahadith.json");
          if (!res.ok) throw new Error("Failed to load Ahadith.");
          const data = (await res.json()) as AhadithData;
          ahadithCache = data;
          if (mounted) setAhadith(data);
        } catch (e: unknown) {
          if (mounted)
            setError(e instanceof Error ? e.message : "Could not load book.");
        } finally {
          if (mounted) setLoading(false);
        }
      }
    }

    loadBook();
    return () => {
      mounted = false;
    };
  }, [activeBook]);

  function selectBook(book: BookId) {
    setQuery("");
    setSelectedTehzeebIdx(null);
    setSearchParams({ book });
  }

  const mafatihItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const seen = new Set<string>();
    if (q) {
      return zikrIndex
        .filter((x) => {
          if (seen.has(x.id)) return false;
          if (x.title.toLowerCase().includes(q)) {
            seen.add(x.id);
            return true;
          }
          return false;
        })
        .slice(0, 80);
    }
    const sec = MAFATIH_SECTIONS.find((s) => s.id === mafatihSec) ?? MAFATIH_SECTIONS[0];
    return zikrIndex.filter((x) => {
      if (seen.has(x.id)) return false;
      if (sec.match(x.id)) {
        seen.add(x.id);
        return true;
      }
      return false;
    });
  }, [zikrIndex, mafatihSec, query]);

  const wazaifItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const seen = new Set<string>();
    return zikrIndex.filter((x) => {
      if (seen.has(x.id)) return false;
      const isWazifa =
        /^I\d+/i.test(x.id) ||
        /^D\d+$/i.test(x.id) ||
        x.title.toLowerCase().includes("rizq") ||
        x.title.toLowerCase().includes("sustenance") ||
        x.title.toLowerCase().includes("istikhara") ||
        x.title.toLowerCase().includes("hirz") ||
        x.title.toLowerCase().includes("protection") ||
        x.title.toLowerCase().includes("shifa") ||
        x.title.toLowerCase().includes("salawat");
      if (!isWazifa) return false;
      if (q && !x.title.toLowerCase().includes(q)) return false;
      seen.add(x.id);
      return true;
    });
  }, [zikrIndex, query]);

  const filteredRisala = useMemo(() => {
    const entries = risala?.entries ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.ar.includes(query.trim()) ||
        e.ur.includes(query.trim()) ||
        String(e.number) === q
    );
  }, [risala, query]);

  const filteredUrHadith = useMemo(() => {
    const list = ahadith?.bilingual ?? [];
    const q = query.trim();
    if (!q) return list;
    return list.filter(
      (h) =>
        h.ar.includes(q) ||
        h.ur.includes(q) ||
        h.speakerUr.includes(q) ||
        h.sourceUr.includes(q)
    );
  }, [ahadith, query]);

  const filteredEnHadith = useMemo(() => {
    const list = ahadith?.englishCollection ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return list.slice(0, 60);
    return list.filter((h) => h.en.toLowerCase().includes(q)).slice(0, 80);
  }, [ahadith, query]);

  const activeTabMeta = BOOK_TABS.find((t) => t.id === activeBook)!;

  return (
    <div className="reader-container">
      <img src={pagesBg} alt="" className="reader-bg-image" />
      <main className="reader-content">
        <div className="reader-page">
          <header className="reader-header-fixed">
            <Link to="/" className="reader-back-link">
              ← Home
            </Link>
            <div className="top-header-badge">
              <span className="top-header-badge-text">
                {activeTabMeta.labelEn}
              </span>
            </div>
            <h1 className="reader-header-title" dir="rtl">
              {activeTabMeta.labelUr}
            </h1>
            <p className="reader-header-meta">
              نورِ ہدایت — آف لائن اسلامی کتب و وظائف
            </p>
          </header>

          <div className="selector-row" role="group" aria-label="Select Book">
            {BOOK_TABS.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => selectBook(b.id)}
                className={`selector-button${activeBook === b.id ? " active" : ""}`}
              >
                {b.labelUr}
              </button>
            ))}
          </div>

          <div className="surah-search-wrap">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${activeTabMeta.labelEn} / تلاش کریں...`}
              className="surah-search-input"
              aria-label={`Search ${activeTabMeta.labelEn}`}
            />
          </div>

          {loading && <p className="status-text">Loading book…</p>}
          {error && <p className="status-text">{error}</p>}

          {!loading && !error && activeBook === "mafatih" && (
            <>
              <div className="selector-row" role="group" aria-label="Mafatih Chapters">
                {MAFATIH_SECTIONS.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => {
                      setMafatihSec(sec.id);
                      setQuery("");
                    }}
                    className={`surah-nav-btn${
                      mafatihSec === sec.id && !query ? " active-pill" : ""
                    }`}
                  >
                    {sec.titleUr}
                  </button>
                ))}
              </div>
              <div className="portal-list masail-chapters-list">
                {mafatihItems.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    className="portal-row"
                    onClick={() =>
                      navigate(
                        `/dua?id=${encodeURIComponent(item.id)}&from=all`
                      )
                    }
                  >
                    <div className="portal-row-left">
                      <span className="portal-row-num">{idx + 1}</span>
                      <span className="portal-row-en">{item.title}</span>
                    </div>
                    <span className="portal-row-arrow" aria-hidden="true">
                      ›
                    </span>
                  </button>
                ))}
                {mafatihItems.length === 0 && (
                  <p className="status-text masail-empty">
                    No matching chapters found in Mafatih al-Jinan.
                  </p>
                )}
              </div>
            </>
          )}

          {!loading && !error && activeBook === "wazaif" && (
            <div className="portal-list masail-chapters-list">
              {wazaifItems.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  className="portal-row"
                  onClick={() =>
                    navigate(`/dua?id=${encodeURIComponent(item.id)}&from=amaal`)
                  }
                >
                  <div className="portal-row-left">
                    <span className="portal-row-num">{idx + 1}</span>
                    <span className="portal-row-en">{item.title}</span>
                  </div>
                  <span className="portal-row-arrow" aria-hidden="true">
                    ›
                  </span>
                </button>
              ))}
              {wazaifItems.length === 0 && (
                <p className="status-text masail-empty">
                  No matching Wazaif found.
                </p>
              )}
            </div>
          )}

          {!loading && !error && activeBook === "tehzeeb" && tehzeeb && (
            <>
              {selectedTehzeebIdx !== null && tehzeeb.chapters[selectedTehzeebIdx] ? (
                <section className="glass-panel nahj-reader-panel">
                  <div className="nahj-reader-top">
                    <button
                      type="button"
                      className="surah-nav-btn"
                      onClick={() => setSelectedTehzeebIdx(null)}
                    >
                      ← تمام ابواب
                    </button>
                    <span className="setting-value-badge">
                      {tehzeeb.chapters[selectedTehzeebIdx].ur.length} پیراگراف
                    </span>
                  </div>
                  <h2 className="masail-chapter-heading" dir="rtl">
                    {tehzeeb.chapters[selectedTehzeebIdx].titleUr}
                  </h2>
                  <p className="masail-chapter-sub">
                    {tehzeeb.chapters[selectedTehzeebIdx].titleEn}
                  </p>
                  <div className="masail-body rtl" dir="rtl" lang="ur">
                    {tehzeeb.chapters[selectedTehzeebIdx].ur.map((p, i) => (
                      <p key={i} className="masail-para">
                        {p}
                      </p>
                    ))}
                  </div>
                </section>
              ) : (
                <div className="portal-list masail-chapters-list">
                  {tehzeeb.chapters
                    .map((ch, idx) => ({ ch, idx }))
                    .filter(({ ch }) => {
                      const q = query.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        ch.titleUr.includes(query.trim()) ||
                        ch.titleEn.toLowerCase().includes(q) ||
                        ch.ur.some((p) => p.includes(query.trim()))
                      );
                    })
                    .map(({ ch, idx }) => (
                      <button
                        key={ch.id}
                        type="button"
                        className="portal-row"
                        onClick={() => setSelectedTehzeebIdx(idx)}
                      >
                        <div className="portal-row-left">
                          <span className="portal-row-num">{idx + 1}</span>
                          <div className="portal-row-en-stack">
                            <span className="portal-row-en">{ch.titleEn}</span>
                            <span className="portal-row-sub">
                              {ch.ur.length} sections · Allama Majlisi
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
                    ))}
                </div>
              )}
            </>
          )}

          {!loading && !error && activeBook === "risalat-al-huquq" && risala && (
            <div className="nahj-list">
              <div className="glass-panel">
                <p className="masail-header-ur" dir="rtl" style={{ margin: 0 }}>
                  {risala.authorUr}
                </p>
              </div>
              {filteredRisala.map((entry) => (
                <article key={entry.number} className="glass-panel">
                  <div className="setting-row-head">
                    <span className="setting-value-badge">
                      حق #{entry.number}
                    </span>
                  </div>
                  {entry.ar && (
                    <p
                      className="nahj-reader-para"
                      dir="rtl"
                      lang="ar"
                      style={{ marginTop: 10, textAlign: "center" }}
                    >
                      {entry.ar}
                    </p>
                  )}
                  {entry.ur && (
                    <div className="nahj-translation-box rtl" dir="rtl" lang="ur">
                      <p className="verse-translation rtl">{entry.ur}</p>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}

          {!loading && !error && activeBook === "ahadith" && ahadith && (
            <>
              <div className="selector-row" role="group" aria-label="Hadith Language">
                <button
                  type="button"
                  onClick={() => setHadithMode("ur")}
                  className={`selector-button${hadithMode === "ur" ? " active" : ""}`}
                >
                  عربی و اردو احادیث ({ahadith.bilingual.length})
                </button>
                <button
                  type="button"
                  onClick={() => setHadithMode("en")}
                  className={`selector-button${hadithMode === "en" ? " active" : ""}`}
                >
                  English Collection ({ahadith.englishCollection.length})
                </button>
              </div>

              <div className="nahj-list">
                {hadithMode === "ur"
                  ? filteredUrHadith.map((h) => (
                      <article key={h.num} className="glass-panel">
                        <div className="nahj-item-head">
                          <span className="setting-value-badge">#{h.num}</span>
                          <span className="nahj-item-ur-label" dir="rtl">
                            {h.speakerUr}
                          </span>
                        </div>
                        <p
                          className="nahj-reader-para"
                          dir="rtl"
                          lang="ar"
                          style={{ marginTop: 10, textAlign: "center" }}
                        >
                          {h.ar}
                        </p>
                        <div className="nahj-translation-box rtl" dir="rtl" lang="ur">
                          <p className="verse-translation rtl">{h.ur}</p>
                          {h.sourceUr && (
                            <p className="status-text" style={{ opacity: 0.85 }}>
                              حوالہ: {h.sourceUr}
                            </p>
                          )}
                        </div>
                      </article>
                    ))
                  : filteredEnHadith.map((h) => (
                      <article key={h.num} className="glass-panel">
                        <span className="setting-value-badge">#{h.num}</span>
                        <p className="verse-translation" style={{ marginTop: 10 }}>
                          {h.en}
                        </p>
                      </article>
                    ))}
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}

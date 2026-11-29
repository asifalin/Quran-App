import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import pagesBg from "@/assets/images/pages.png";
import { getZikrUrduTitle } from "@/data/zikrUrduTitles";
import { useScrollMemory, useSmartBack } from "@/utils/scrollRestore";

type BookId =
  | "mafatih"
  | "baqiyat-explain"
  | "monthly-amaal"
  | "sahifa"
  | "wazaif"
  | "namaz"
  | "ziyarat-book"
  | "tehzeeb"
  | "gunahan-e-kabira"
  | "14-sitare"
  | "250-sala-insan"
  | "risalat-al-huquq"
  | "ahadith";

type ZikrIndexEntry = { id: string; title: string; urduTitle?: string };

type ChapterBookData = {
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
  {
    id: "baqiyat-explain",
    labelUr: "مفاتیح و باقیاتِ صالحات — اردو شرح",
    labelEn: "Mafatih & Baqiyat (Full Explanation)",
  },
  {
    id: "monthly-amaal",
    labelUr: "ماہانہ اعمال (۱۲ اسلامی مہینے)",
    labelEn: "Monthly Amaal (12 Months)",
  },
  { id: "sahifa", labelUr: "صحیفۂ سجادیہ", labelEn: "Sahifa Sajjadiya" },
  { id: "wazaif", labelUr: "باقیاتِ صالحات و وظائف", labelEn: "Wazaif & Awrad" },
  { id: "namaz", labelUr: "مستحب نمازیں (نماز)", labelEn: "Mustahab Namaz" },
  { id: "ziyarat-book", labelUr: "زیارت نامہ معصومینؑ", labelEn: "Ziyaratnama-e-Masumeen" },
  {
    id: "gunahan-e-kabira",
    labelUr: "گناہانِ کبیرہ",
    labelEn: "Gunahan-e-Kabira",
  },
  { id: "14-sitare", labelUr: "چودہ ستارے", labelEn: "14 Sitare" },
  {
    id: "250-sala-insan",
    labelUr: "ڈھائی سو سالہ انسان (250 سالہ انسان)",
    labelEn: "250 Sala Insan",
  },
  { id: "tehzeeb", labelUr: "تہذیب الاسلام", labelEn: "Tehzeeb ul Islam" },
  { id: "risalat-al-huquq", labelUr: "رسالہ حقوقؑ", labelEn: "Risalat al-Huquq" },
  {
    id: "ahadith",
    labelUr: "اصولِ کافی و احادیث",
    labelEn: "Usul al-Kafi & Ahadith",
  },
];

const UNIQUE_MAFATIH_IDS = ["A3", "AA10", "AA11", "AA12", "AC12"];

const WAZAIF_FILTERS = [
  { id: "all", labelUr: "تمام وظائف" },
  { id: "tasbih", labelUr: "تسبیح و اذکار" },
  { id: "istikhara", labelUr: "استخارہ و حاجات" },
  { id: "protection", labelUr: "احراز و حفاظت" },
  { id: "rizq", labelUr: "رزق و برکت" },
] as const;

const HADITH_SOURCES = [
  { id: "all", labelUr: "تمام کتب" },
  { id: "kafi", labelUr: "الکافی" },
  { id: "tuhaf", labelUr: "تحف العقول" },
  { id: "nahj", labelUr: "نہج البلاغہ" },
  { id: "other", labelUr: "بحار الانوار و دیگر" },
] as const;

function isExcludedBookEntry(id: string): boolean {
  if (id.includes("~")) return true;
  const m = /^A(\d+)$/i.exec(id);
  if (m) {
    const n = Number(m[1]);
    if (n >= 5 && n <= 118) return true;
  }
  return false;
}

// Single-load module-level caches
let zikrCache: ZikrIndexEntry[] | null = null;
let namazSectionCache: ZikrIndexEntry[] | null = null;
const chapterBooksCache: Partial<Record<BookId, ChapterBookData>> = {};
let risalaCache: RisalaData | null = null;
let ahadithCache: AhadithData | null = null;

function isChapterBookId(book: BookId): boolean {
  return (
    book === "tehzeeb" ||
    book === "gunahan-e-kabira" ||
    book === "14-sitare" ||
    book === "250-sala-insan" ||
    book === "monthly-amaal" ||
    book === "baqiyat-explain"
  );
}

export function ShiaBooksPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawBook = searchParams.get("book") as BookId | null;
  const activeBook: BookId =
    rawBook && BOOK_TABS.some((b) => b.id === rawBook) ? rawBook : "mafatih";
  const chParam = searchParams.get("ch");
  const initialChapterParam =
    chParam !== null && /^\d+$/.test(chParam) ? Number(chParam) : null;

  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [zikrIndex, setZikrIndex] = useState<ZikrIndexEntry[]>(zikrCache ?? []);
  const [namazEntries, setNamazEntries] = useState<ZikrIndexEntry[]>(
    namazSectionCache ?? []
  );
  const [wazaifFilter, setWazaifFilter] = useState<string>("all");
  const [explainData, setExplainData] = useState<ChapterBookData | null>(
    () => chapterBooksCache["baqiyat-explain"] ?? null
  );
  const [showExplainBox, setShowExplainBox] = useState(false);

  const [chapterBook, setChapterBook] = useState<ChapterBookData | null>(
    () => chapterBooksCache[activeBook] ?? null
  );
  const [selectedChapterIdx, setSelectedChapterIdx] = useState<number | null>(
    initialChapterParam
  );

  const [risala, setRisala] = useState<RisalaData | null>(risalaCache);
  const [ahadith, setAhadith] = useState<AhadithData | null>(ahadithCache);
  const [hadithMode, setHadithMode] = useState<"ur" | "en">("ur");
  const [hadithSource, setHadithSource] = useState<string>("all");
  const chapterScrollRef = useRef(0);
  const handleBack = useSmartBack("/");
  useScrollMemory(`books-${activeBook}`, !loading);

  const needsZikrIndex =
    activeBook === "mafatih" ||
    activeBook === "sahifa" ||
    activeBook === "wazaif" ||
    activeBook === "ziyarat-book";

  useEffect(() => {
    let mounted = true;
    setError(null);
    setSelectedChapterIdx(initialChapterParam);
    setShowExplainBox(false);

    async function loadBook() {
      if (activeBook === "mafatih" || activeBook === "wazaif") {
        const cachedExplain = chapterBooksCache["baqiyat-explain"];
        if (cachedExplain) {
          setExplainData(cachedExplain);
        } else {
          fetch("/data/books/baqiyat-explain.json")
            .then((r) => (r.ok ? r.json() : null))
            .then((d: ChapterBookData | null) => {
              if (d) {
                chapterBooksCache["baqiyat-explain"] = d;
                if (mounted) setExplainData(d);
              }
            })
            .catch(() => {});
        }
      }

      if (activeBook === "namaz") {
        if (namazSectionCache) {
          setNamazEntries(namazSectionCache);
          return;
        }
        setLoading(true);
        try {
          const res = await fetch("/data/sections/namaz.json");
          if (!res.ok) throw new Error("Failed to load Mustahab Namazen.");
          const data = (await res.json()) as ZikrIndexEntry[];
          namazSectionCache = data;
          if (mounted) setNamazEntries(data);
        } catch (e: unknown) {
          if (mounted)
            setError(e instanceof Error ? e.message : "Could not load book.");
        } finally {
          if (mounted) setLoading(false);
        }
      } else if (needsZikrIndex) {
        if (zikrCache) {
          setZikrIndex(zikrCache);
          return;
        }
        setLoading(true);
        try {
          const res = await fetch("/data/zikr-index.json");
          if (!res.ok) throw new Error("Failed to load book index.");
          const data = (await res.json()) as ZikrIndexEntry[];
          zikrCache = data;
          if (mounted) setZikrIndex(data);
        } catch (e: unknown) {
          if (mounted)
            setError(e instanceof Error ? e.message : "Could not load book.");
        } finally {
          if (mounted) setLoading(false);
        }
      } else if (isChapterBookId(activeBook)) {
        const cachedBook = chapterBooksCache[activeBook];
        if (cachedBook) {
          setChapterBook(cachedBook);
          return;
        }
        setChapterBook(null);
        setLoading(true);
        try {
          const res = await fetch(`/data/books/${activeBook}.json`);
          if (!res.ok) throw new Error("Failed to load book.");
          const data = (await res.json()) as ChapterBookData;
          chapterBooksCache[activeBook] = data;
          if (mounted) setChapterBook(data);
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
  }, [activeBook, needsZikrIndex, initialChapterParam]);

  const matchesEntry = (x: ZikrIndexEntry, qLower: string, qRaw: string) => {
    if (!qLower) return true;
    const ur = getZikrUrduTitle(x.id, x.title);
    return x.title.toLowerCase().includes(qLower) || ur.includes(qRaw);
  };

  const mafatihItems = useMemo(() => {
    const qRaw = query.trim();
    const q = qRaw.toLowerCase();
    const seen = new Set<string>();
    if (q) {
      return zikrIndex
        .filter((x) => {
          if (isExcludedBookEntry(x.id) || seen.has(x.id)) return false;
          if (matchesEntry(x, q, qRaw)) {
            seen.add(x.id);
            return true;
          }
          return false;
        })
        .slice(0, 80);
    }
    return zikrIndex.filter((x) => {
      if (isExcludedBookEntry(x.id) || seen.has(x.id)) return false;
      if (UNIQUE_MAFATIH_IDS.includes(x.id)) {
        seen.add(x.id);
        return true;
      }
      return false;
    });
  }, [zikrIndex, query]);

  const sahifaBookItems = useMemo(() => {
    const qRaw = query.trim();
    const q = qRaw.toLowerCase();
    const byNum = new Map<number, ZikrIndexEntry>();
    for (const x of zikrIndex) {
      if (/^AS\d+$/i.test(x.id)) {
        const n = Number(x.id.slice(2));
        if (n >= 1 && n <= 54 && !byNum.has(n)) {
          byNum.set(n, x);
        }
      }
    }
    return Array.from(byNum.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, item]) => item)
      .filter((x) => matchesEntry(x, q, qRaw));
  }, [zikrIndex, query]);

  const wazaifItems = useMemo(() => {
    const qRaw = query.trim();
    const q = qRaw.toLowerCase();
    const seen = new Set<string>();
    return zikrIndex.filter((x) => {
      if (isExcludedBookEntry(x.id) || seen.has(x.id)) return false;
      const t = x.title.toLowerCase();
      const isWazifa =
        /^I\d+/i.test(x.id) ||
        t.includes("rizq") ||
        t.includes("sustenance") ||
        t.includes("istikhara") ||
        t.includes("hirz") ||
        t.includes("protection") ||
        t.includes("shifa") ||
        t.includes("salawat");
      if (!isWazifa) return false;
      if (wazaifFilter === "tasbih") {
        if (
          x.id !== "I9" &&
          x.id !== "I11" &&
          x.id !== "I34" &&
          x.id !== "I98" &&
          x.id !== "I28" &&
          !t.includes("tasbeeh") &&
          !t.includes("tasbih") &&
          !t.includes("salawat") &&
          !t.includes("rosary")
        )
          return false;
      } else if (wazaifFilter === "istikhara") {
        if (!t.includes("istikhara") && !t.includes("need") && !t.includes("hajat"))
          return false;
      } else if (wazaifFilter === "protection") {
        if (
          !t.includes("hirz") &&
          !t.includes("protection") &&
          !t.includes("safety") &&
          !t.includes("evil")
        )
          return false;
      } else if (wazaifFilter === "rizq") {
        if (!t.includes("rizq") && !t.includes("sustenance") && !t.includes("debt"))
          return false;
      }
      if (!matchesEntry(x, q, qRaw)) return false;
      seen.add(x.id);
      return true;
    });
  }, [zikrIndex, wazaifFilter, query]);

  const namazBookItems = useMemo(() => {
    const qRaw = query.trim();
    const q = qRaw.toLowerCase();
    return namazEntries.filter((x) => {
      if (!q) return true;
      const ur = getZikrUrduTitle(x.id, x.title, x.urduTitle);
      return x.title.toLowerCase().includes(q) || ur.includes(qRaw);
    });
  }, [namazEntries, query]);

  const ziyaratBookItems = useMemo(() => {
    const qRaw = query.trim();
    const q = qRaw.toLowerCase();
    const seen = new Set<string>();
    return zikrIndex.filter((x) => {
      if (isExcludedBookEntry(x.id) || seen.has(x.id)) return false;
      const t = x.title.toLowerCase();
      const isZiyarat =
        t.includes("ziyarat") ||
        /^G\d+$/i.test(x.id) ||
        /^(AG|AE|AH|AL|AP|AQ)\d+$/i.test(x.id);
      if (!isZiyarat) return false;
      if (!matchesEntry(x, q, qRaw)) return false;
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
    return list.filter((h) => {
      if (hadithSource === "kafi" && !h.sourceUr.includes("الکافی")) return false;
      if (hadithSource === "tuhaf" && !h.sourceUr.includes("تحف")) return false;
      if (hadithSource === "nahj" && !h.sourceUr.includes("نہج")) return false;
      if (
        hadithSource === "other" &&
        (h.sourceUr.includes("الکافی") ||
          h.sourceUr.includes("تحف") ||
          h.sourceUr.includes("نہج"))
      ) {
        return false;
      }
      if (!q) return true;
      return (
        h.ar.includes(q) ||
        h.ur.includes(q) ||
        h.speakerUr.includes(q) ||
        h.sourceUr.includes(q)
      );
    });
  }, [ahadith, hadithSource, query]);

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
            <button
              type="button"
              className="reader-back-link"
              onClick={handleBack}
            >
              ← Back
            </button>
            <h1 className="reader-header-title" dir="rtl">
              {activeTabMeta.labelUr}
            </h1>
            <p className="reader-header-meta" dir="rtl">
              نورِ ہدایت — مکمل اردو و عربی مجموعہ
            </p>
          </header>

          <div className="surah-search-wrap">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`${activeTabMeta.labelUr} میں تلاش کریں...`}
              dir="rtl"
              className="surah-search-input"
              aria-label={`Search ${activeTabMeta.labelEn}`}
            />
          </div>

          {loading && <p className="status-text">لوڈ ہو رہا ہے…</p>}
          {error && <p className="status-text">{error}</p>}

          {!loading && !error && activeBook === "mafatih" && (
            <>
              {!query && explainData && (
                <div className="nahj-list" style={{ marginBottom: 14 }}>
                  {explainData.chapters
                    .filter((ch) => ch.id === "bq-1" || ch.id === "bq-4")
                    .map((ch) => (
                      <article key={ch.id} className="glass-panel">
                        <h2 className="masail-chapter-heading" dir="rtl" style={{ marginTop: 0 }}>
                          {ch.titleUr}
                        </h2>
                        <div className="masail-body rtl" dir="rtl" lang="ur">
                          {ch.ur.map((p, i) => (
                            <p key={i} className="masail-para">
                              {p}
                            </p>
                          ))}
                        </div>
                      </article>
                    ))}
                </div>
              )}

              <div className="portal-list masail-chapters-list">
                {mafatihItems.map((item, idx) => {
                  const urTitle = getZikrUrduTitle(item.id, item.title);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className="portal-row portal-row-rtl"
                      onClick={() =>
                        navigate(
                          `/dua?id=${encodeURIComponent(item.id)}&from=${encodeURIComponent("book:mafatih")}`
                        )
                      }
                    >
                      <div className="portal-row-left">
                        <span className="portal-row-num">{idx + 1}</span>
                        <span className="portal-row-ur-main" dir="rtl">
                          {urTitle}
                        </span>
                      </div>
                      <span className="portal-row-arrow" aria-hidden="true">
                        ‹
                      </span>
                    </button>
                  );
                })}
                {mafatihItems.length === 0 && (
                  <p className="status-text masail-empty" dir="rtl">
                    مفاتیح الجنان میں کوئی متعلقہ عنوان نہیں ملا۔
                  </p>
                )}
              </div>
            </>
          )}

          {!loading && !error && activeBook === "sahifa" && (
            <div className="portal-list masail-chapters-list">
              {sahifaBookItems.map((item, idx) => {
                const urTitle = getZikrUrduTitle(item.id, item.title);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="portal-row portal-row-rtl"
                    onClick={() =>
                      navigate(
                        `/dua?id=${encodeURIComponent(item.id)}&from=${encodeURIComponent("book:sahifa")}`
                      )
                    }
                  >
                    <div className="portal-row-left">
                      <span className="portal-row-num">{idx + 1}</span>
                      <span className="portal-row-ur-main" dir="rtl">
                        {urTitle}
                      </span>
                    </div>
                    <span className="portal-row-arrow" aria-hidden="true">
                      ‹
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {!loading && !error && activeBook === "wazaif" && (
            <>
              <div className="book-explain-banner" dir="rtl">
                <span>باقیاتِ صالحات — تسبیحِ فاطمہؑ، خاکِ شفاء، استخارہ و احراز کی شرح:</span>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {explainData?.chapters.find((c) => c.id === "bq-2") && (
                    <button
                      type="button"
                      className={`surah-nav-btn${showExplainBox ? " active-pill" : ""}`}
                      onClick={() => setShowExplainBox((v) => !v)}
                    >
                      {showExplainBox ? "شرح بند کریں ▴" : "مکمل اردو شرح پڑھیں ▾"}
                    </button>
                  )}
                  <button
                    type="button"
                    className="surah-nav-btn active-pill"
                    onClick={() => navigate("/tasbih")}
                  >
                    ڈیجیٹل تسبیح کاؤنٹر ›
                  </button>
                </div>
              </div>
              {showExplainBox &&
                explainData?.chapters
                  .filter((c) => c.id === "bq-2")
                  .map((ch) => (
                    <article
                      key={ch.id}
                      className="glass-panel"
                      style={{ marginBottom: 14 }}
                    >
                      <h2
                        className="masail-chapter-heading"
                        dir="rtl"
                        style={{ marginTop: 0 }}
                      >
                        {ch.titleUr}
                      </h2>
                      <div className="masail-body rtl" dir="rtl" lang="ur">
                        {ch.ur.map((p, i) => (
                          <p key={i} className="masail-para">
                            {p}
                          </p>
                        ))}
                      </div>
                    </article>
                  ))}
              <div className="selector-row" role="group" aria-label="Wazaif Categories">
                {WAZAIF_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setWazaifFilter(f.id)}
                    className={`surah-nav-btn${
                      wazaifFilter === f.id ? " active-pill" : ""
                    }`}
                  >
                    {f.labelUr}
                  </button>
                ))}
              </div>
              <div className="portal-list masail-chapters-list">
                {wazaifItems.map((item, idx) => {
                  const urTitle = getZikrUrduTitle(item.id, item.title);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className="portal-row portal-row-rtl"
                      onClick={() =>
                        navigate(
                          `/dua?id=${encodeURIComponent(item.id)}&from=${encodeURIComponent("book:wazaif")}`
                        )
                      }
                    >
                      <div className="portal-row-left">
                        <span className="portal-row-num">{idx + 1}</span>
                        <span className="portal-row-ur-main" dir="rtl">
                          {urTitle}
                        </span>
                      </div>
                      <span className="portal-row-arrow" aria-hidden="true">
                        ‹
                      </span>
                    </button>
                  );
                })}
                {wazaifItems.length === 0 && (
                  <p className="status-text masail-empty" dir="rtl">
                    کوئی وظیفہ نہیں ملا۔
                  </p>
                )}
              </div>
            </>
          )}

          {!loading && !error && activeBook === "namaz" && (
            <div className="portal-list masail-chapters-list">
              {namazBookItems.map((item, idx) => {
                const urTitle = getZikrUrduTitle(item.id, item.title);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="portal-row portal-row-rtl"
                    onClick={() =>
                      navigate(
                        `/dua?id=${encodeURIComponent(item.id)}&from=${encodeURIComponent("book:namaz")}`
                      )
                    }
                  >
                    <div className="portal-row-left">
                      <span className="portal-row-num">{idx + 1}</span>
                      <span className="portal-row-ur-main" dir="rtl">
                        {urTitle}
                      </span>
                    </div>
                    <span className="portal-row-arrow" aria-hidden="true">
                      ‹
                    </span>
                  </button>
                );
              })}
              {namazBookItems.length === 0 && (
                <p className="status-text masail-empty" dir="rtl">
                  کوئی نماز نہیں ملی۔
                </p>
              )}
            </div>
          )}

          {!loading && !error && activeBook === "ziyarat-book" && (
            <>
              <div className="portal-list masail-chapters-list">
              {ziyaratBookItems.map((item, idx) => {
                const urTitle = getZikrUrduTitle(item.id, item.title);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="portal-row portal-row-rtl"
                    onClick={() =>
                      navigate(
                        `/dua?id=${encodeURIComponent(item.id)}&from=${encodeURIComponent("book:ziyarat-book")}`
                      )
                    }
                  >
                    <div className="portal-row-left">
                      <span className="portal-row-num">{idx + 1}</span>
                      <span className="portal-row-ur-main" dir="rtl">
                        {urTitle}
                      </span>
                    </div>
                    <span className="portal-row-arrow" aria-hidden="true">
                      ‹
                    </span>
                  </button>
                );
              })}
                {ziyaratBookItems.length === 0 && (
                <p className="status-text masail-empty" dir="rtl">
                  کوئی زیارت نہیں ملی۔
                </p>
              )}
              </div>
            </>
          )}

          {!loading && !error && isChapterBookId(activeBook) && chapterBook && (
            <>
              {chapterBook.authorUr && (
                <div className="glass-panel" style={{ marginBottom: 14 }}>
                  <p className="masail-header-ur" dir="rtl" style={{ margin: 0 }}>
                    مصنف / مرتب: {chapterBook.authorUr}
                  </p>
                </div>
              )}
              {selectedChapterIdx !== null &&
              chapterBook.chapters[selectedChapterIdx] ? (
                <section className="glass-panel nahj-reader-panel">
                  <div className="nahj-reader-top">
                    <button
                      type="button"
                      className="surah-nav-btn"
                      onClick={() => {
                        setSelectedChapterIdx(null);
                        requestAnimationFrame(() =>
                          window.scrollTo(0, chapterScrollRef.current)
                        );
                      }}
                    >
                      ← تمام ابواب
                    </button>
                    <span className="setting-value-badge">
                      باب {selectedChapterIdx + 1} / {chapterBook.chapters.length} ·{" "}
                      {chapterBook.chapters[selectedChapterIdx].ur.length} پیراگراف
                    </span>
                  </div>
                  <h2 className="masail-chapter-heading" dir="rtl">
                    {chapterBook.chapters[selectedChapterIdx].titleUr}
                  </h2>
                  <div className="masail-body rtl" dir="rtl" lang="ur">
                    {chapterBook.chapters[selectedChapterIdx].ur.map((p, i) => (
                      <p key={i} className="masail-para">
                        {p}
                      </p>
                    ))}
                  </div>
                  <div className="masail-chapter-nav" dir="rtl">
                    <button
                      type="button"
                      className="surah-nav-btn"
                      disabled={selectedChapterIdx <= 0}
                      onClick={() => {
                        setSelectedChapterIdx((prev) =>
                          prev !== null && prev > 0 ? prev - 1 : prev
                        );
                        window.scrollTo(0, 0);
                      }}
                    >
                      ‹ پچھلا باب
                    </button>
                    <button
                      type="button"
                      className="surah-nav-btn"
                      disabled={
                        selectedChapterIdx >= chapterBook.chapters.length - 1
                      }
                      onClick={() => {
                        setSelectedChapterIdx((prev) =>
                          prev !== null && prev < chapterBook.chapters.length - 1
                            ? prev + 1
                            : prev
                        );
                        window.scrollTo(0, 0);
                      }}
                    >
                      اگلا باب ›
                    </button>
                  </div>
                </section>
              ) : (
                <div className="portal-list masail-chapters-list">
                  {chapterBook.chapters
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
                        className="portal-row portal-row-rtl"
                        onClick={() => {
                          chapterScrollRef.current = window.scrollY;
                          setSelectedChapterIdx(idx);
                          window.scrollTo(0, 0);
                        }}
                      >
                        <div className="portal-row-left">
                          <span className="portal-row-num">{idx + 1}</span>
                          <span className="portal-row-ur-main" dir="rtl">
                            {ch.titleUr}
                          </span>
                        </div>
                        <span className="portal-row-arrow" aria-hidden="true">
                          ‹
                        </span>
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

              {hadithMode === "ur" && (
                <div className="selector-row" role="group" aria-label="Hadith Book Source">
                  {HADITH_SOURCES.map((src) => (
                    <button
                      key={src.id}
                      type="button"
                      onClick={() => setHadithSource(src.id)}
                      className={`surah-nav-btn${
                        hadithSource === src.id ? " active-pill" : ""
                      }`}
                    >
                      {src.labelUr}
                    </button>
                  ))}
                </div>
              )}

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

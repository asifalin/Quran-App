import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import pagesBg from "@/assets/images/pages.png";
import { getZikrUrduTitle } from "@/data/zikrUrduTitles";
import { useScrollMemory, useSmartBack } from "@/utils/scrollRestore";

type BookId =
  | "mafatih"
  | "sahifa"
  | "wazaif"
  | "namaz"
  | "ziyarat-book"
  | "tehzeeb"
  | "risalat-al-huquq"
  | "ahadith";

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
  { id: "sahifa", labelUr: "صحیفۂ سجادیہ", labelEn: "Sahifa Sajjadiya" },
  { id: "wazaif", labelUr: "باقیاتِ صالحات و وظائف", labelEn: "Wazaif & Awrad" },
  { id: "namaz", labelUr: "کتابِ مستحب نمازیں", labelEn: "Mustahab Namaz" },
  { id: "ziyarat-book", labelUr: "زیارت نامہ", labelEn: "Ziyarat Book" },
  { id: "tehzeeb", labelUr: "تہذیب الاسلام", labelEn: "Tehzeeb ul Islam" },
  { id: "risalat-al-huquq", labelUr: "رسالہ حقوقؑ", labelEn: "Risalat al-Huquq" },
  {
    id: "ahadith",
    labelUr: "اصولِ کافی و احادیث",
    labelEn: "Usul al-Kafi & Ahadith",
  },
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
    id: "namaz",
    titleUr: "مستحب نمازیں (نمازِ شب، جعفر طیار و معصومینؑ)",
    titleEn: "Recommended Namaz",
    match: (id) => /^F\d+$/i.test(id),
  },
  {
    id: "months",
    titleUr: "رجب، شعبان، رمضان، محرم و ذی الحجہ کے اعمال",
    titleEn: "Sacred Months (Rajab, Shaban, Ramadan, Muharram, Dhul-Hijjah)",
    match: (id) =>
      /^(X|Y|Z|AA|AB|AC|AD|AE|AF|AG|AH|AI|AJ|AK|AL|AM|AN|AP|AQ)/i.test(id),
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

const WAZAIF_FILTERS = [
  { id: "all", labelUr: "تمام وظائف" },
  { id: "istikhara", labelUr: "استخارہ و حاجات" },
  { id: "protection", labelUr: "احراز و حفاظت" },
  { id: "rizq", labelUr: "رزق و برکت" },
  { id: "taqibaat", labelUr: "تعقیبات و صلوات" },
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
let tehzeebCache: TehzeebData | null = null;
let risalaCache: RisalaData | null = null;
let ahadithCache: AhadithData | null = null;

export function ShiaBooksPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawBook = searchParams.get("book") as BookId | null;
  const activeBook: BookId =
    rawBook && BOOK_TABS.some((b) => b.id === rawBook) ? rawBook : "mafatih";

  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [zikrIndex, setZikrIndex] = useState<ZikrIndexEntry[]>(zikrCache ?? []);
  const [mafatihSec, setMafatihSec] = useState<string>("taqibaat");
  const [wazaifFilter, setWazaifFilter] = useState<string>("all");

  const [tehzeeb, setTehzeeb] = useState<TehzeebData | null>(tehzeebCache);
  const [selectedTehzeebIdx, setSelectedTehzeebIdx] = useState<number | null>(
    null
  );

  const [risala, setRisala] = useState<RisalaData | null>(risalaCache);
  const [ahadith, setAhadith] = useState<AhadithData | null>(ahadithCache);
  const [hadithMode, setHadithMode] = useState<"ur" | "en">("ur");
  const [hadithSource, setHadithSource] = useState<string>("all");
  const tehzeebScrollRef = useRef(0);
  const handleBack = useSmartBack("/");
  useScrollMemory(`books-${activeBook}-${mafatihSec}`, !loading);

  const needsZikrIndex =
    activeBook === "mafatih" ||
    activeBook === "sahifa" ||
    activeBook === "wazaif" ||
    activeBook === "namaz" ||
    activeBook === "ziyarat-book";

  useEffect(() => {
    let mounted = true;
    setError(null);

    async function loadBook() {
      if (needsZikrIndex) {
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
  }, [activeBook, needsZikrIndex]);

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
    const sec =
      MAFATIH_SECTIONS.find((s) => s.id === mafatihSec) ?? MAFATIH_SECTIONS[0];
    return zikrIndex.filter((x) => {
      if (isExcludedBookEntry(x.id) || seen.has(x.id)) return false;
      if (sec.match(x.id)) {
        seen.add(x.id);
        return true;
      }
      return false;
    });
  }, [zikrIndex, mafatihSec, query]);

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
        /^D\d+$/i.test(x.id) ||
        t.includes("rizq") ||
        t.includes("sustenance") ||
        t.includes("istikhara") ||
        t.includes("hirz") ||
        t.includes("protection") ||
        t.includes("shifa") ||
        t.includes("salawat");
      if (!isWazifa) return false;
      if (wazaifFilter === "istikhara") {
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
      } else if (wazaifFilter === "taqibaat") {
        if (
          !/^D\d+$/i.test(x.id) &&
          !t.includes("taqibat") &&
          !t.includes("salawat")
        )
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
    const seen = new Set<string>();
    return zikrIndex.filter((x) => {
      if (isExcludedBookEntry(x.id) || seen.has(x.id)) return false;
      const t = x.title.toLowerCase();
      const isNamaz =
        /^F\d+$/i.test(x.id) ||
        t.includes("namaz") ||
        t.includes("salat") ||
        t.includes("prayer");
      if (!isNamaz) return false;
      if (!matchesEntry(x, q, qRaw)) return false;
      seen.add(x.id);
      return true;
    });
  }, [zikrIndex, query]);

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
          )}

          {!loading && !error && activeBook === "tehzeeb" && tehzeeb && (
            <>
              {selectedTehzeebIdx !== null &&
              tehzeeb.chapters[selectedTehzeebIdx] ? (
                <section className="glass-panel nahj-reader-panel">
                  <div className="nahj-reader-top">
                    <button
                      type="button"
                      className="surah-nav-btn"
                      onClick={() => {
                        setSelectedTehzeebIdx(null);
                        requestAnimationFrame(() =>
                          window.scrollTo(0, tehzeebScrollRef.current)
                        );
                      }}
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
                        className="portal-row portal-row-rtl"
                        onClick={() => {
                          tehzeebScrollRef.current = window.scrollY;
                          setSelectedTehzeebIdx(idx);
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

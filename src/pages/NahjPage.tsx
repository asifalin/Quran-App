import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import pagesBg from "@/assets/images/pages.png";
import { useAppSettings } from "@/context/AppSettingsContext";

type NahjCategory = "khutab" | "kutub" | "hikam";
type NahjLang = "ur" | "en" | "none";

type NahjEntry = {
  number: string;
  titleEn: string;
  titleAr: string;
  textAr: string;
  textUr: string;
  textEn: string;
};

const CATEGORY_TABS: Array<{
  value: NahjCategory;
  labelEn: string;
  labelUr: string;
}> = [
  { value: "khutab", labelEn: "Sermons (Khutbat)", labelUr: "خطبات" },
  { value: "kutub", labelEn: "Letters (Kutub)", labelUr: "خطوط" },
  { value: "hikam", labelEn: "Sayings (Hikam)", labelUr: "حکمتیں" },
];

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

  return (
    <div className="reader-container">
      <img src={pagesBg} alt="" className="reader-bg-image" />
      <main className="reader-content">
        <div className="reader-page">
          <header className="reader-header-fixed">
            <Link to="/" className="reader-back-link">
              ← Home
            </Link>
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
                  onClick={() => setSelectedItem(null)}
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

              <div className="nahj-reader-body" dir="rtl" lang="ar">
                {selectedItem.textAr
                  .split(/\n+/)
                  .filter(Boolean)
                  .map((para, idx) => (
                    <p key={idx} className="nahj-reader-para">
                      {para}
                    </p>
                  ))}
              </div>

              {lang === "ur" && selectedItem.textUr && (
                <div className="nahj-translation-box rtl" dir="rtl" lang="ur">
                  <div className="nahj-translation-label">اردو ترجمہ</div>
                  {selectedItem.textUr
                    .split(/\n+/)
                    .filter(Boolean)
                    .map((para, idx) => (
                      <p key={idx} className="verse-translation rtl">
                        {para}
                      </p>
                    ))}
                </div>
              )}

              {lang === "en" && selectedItem.textEn && (
                <div className="nahj-translation-box" lang="en">
                  <div className="nahj-translation-label">English Translation</div>
                  {selectedItem.textEn
                    .split(/\n+/)
                    .filter(Boolean)
                    .map((para, idx) => (
                      <p key={idx} className="verse-translation">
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
                      setCategory(tab.value);
                      setSelectedItem(null);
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

                    return (
                      <button
                        key={`${category}-${item.number}`}
                        type="button"
                        className="nahj-item-btn"
                        onClick={() => setSelectedItem(item)}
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
                      </button>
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

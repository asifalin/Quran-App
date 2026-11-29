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

const CHAPTER_URDU_OVERVIEW: Array<{
  match: string[];
  explain: string;
}> = [
  {
    match: ["تقلید", "taqlid"],
    explain:
      "مکمل وضاحت (تقلید و اجتہاد): ہر عاقل و بالغ مسلمان پر واجب ہے کہ اصولِ دین میں یقین و بصیرت حاصل کرے اور فروعی احکام (نماز، روزہ، طہارت، معاملات) میں یا خود مجتہد ہو، یا احتیاط پر عمل کرے یا جامع الشرائط اعلم مرجعِ تقلید کی پیروی کرے۔ تقلید دراصل دینی احکام میں ماہرِ شریعت کی رہنمائی پر عمل کرنے کا نام ہے۔",
  },
  {
    match: ["طہارت", "نجاسات", "مطهرات", "taharat", "najasat", "mutahhirat", "پاک"],
    explain:
      "مکمل وضاحت (احکامِ طہارت و نجاست): عبادات خصوصاً نماز اور طواف کی صحت کے لیے بدن اور لباس کا پاک ہونا ضروری ہے۔ شریعت میں عینِ نجاستیں (جیسے خون، پیشاب، پاخانہ، کتا، خنزیر، شراب وغیرہ) اور ان کو پاک کرنے والے ذرائع (مطلق پانی، زمین، آفتاب، استحالت، انتقال) تفصیل سے بیان کیے گئے ہیں۔ جب تک کسی چیز کے نجس ہونے کا یقین نہ ہو وہ پاک شمار ہوتی ہے۔",
  },
  {
    match: ["وضو", "wudu"],
    explain:
      "مکمل وضاحت (احکامِ وضو): نماز، طواف اور قرآنِ مجید کے حروف کو چھونے کے لیے باوضو ہونا واجب ہے۔ وضو میں چہرہ دھونا، دایاں بازو کہنی سے انگلیوں تک دھونا، بایاں بازو دھونا، سر کے اگلے حصے کا مسح اور دونوں پیروں کا مسح ترتیب اور موالات (لگاتار عمل) کے ساتھ انجام دیا جاتا ہے۔ وضو کے اعضا پر کوئی ایسی چیز (جیسے رنگ، گوند یا تیل کی تہہ) نہیں ہونی چاہیے جو پانی پہنچنے میں رکاوٹ بنے۔",
  },
  {
    match: ["غسل", "جنابت", "استحاضہ", "حیض", "میت", "ghusl", "istihaza"],
    explain:
      "مکمل وضاحت (احکامِ غسل): غسلِ جنابت، حیض، نفاس، استحاضہ، مسِ میت اور میت کے غسل کی شرائط، واجبات اور طریقہ کار اس باب میں بیان کیے گئے ہیں۔ غسل دو طریقوں سے کیا جا سکتا ہے: غسلِ ترتیبی (پہلے سر و گردن اور پھر پورا جسم، اور احتیاطِ مستحب کی بنا پر پہلے دایاں اور پھر بایاں حصہ) یا غسلِ ارتماسی (بیک وقت پورے جسم کو پانی میں ڈبونا)۔ غسلِ جنابت کے بعد نماز کے لیے الگ وضو کی ضرورت نہیں ہوتی۔",
  },
  {
    match: ["تیمم", "tayammum"],
    explain:
      "مکمل وضاحت (احکامِ تیمم): جب پانی دستیاب نہ ہو، یا پانی تک رسائی ممکن نہ ہو، یا پانی کا استعمال صحت کے لیے مضر ہو، یا وقت اتنا تنگ ہو کہ وضو/غسل کرنے سے نماز قضا ہو جائے تو وضو یا غسل کے بدلے پاک مٹی، ریت یا پتھر پر تیمم واجب ہو جاتا ہے۔",
  },
  {
    match: ["نماز", "namaz", "prayer", "salat", "شکیات"],
    explain:
      "مکمل وضاحت (احکامِ نماز): روزانہ کی پانچ واجب نمازیں، نمازِ جمعہ، آیات، مسافر کی قصر و اتمام نماز، قضا نمازیں اور نماز کے شکیات و مبطلات اس باب کا موضوع ہیں۔ نماز میں ۱۱ چیزیں واجب ہیں جن میں سے ۵ (نیت، تکبیرۃ الاحرام، قیام متصل بہ رکوع، رکوع اور دو سجدے) رکن کہلاتے ہیں؛ رکن کی کمی یا زیادتی سے نماز باطل ہو جاتی ہے جبکہ غیر رکن کی بھول چوک پر سجدۂ سہو یا قضا کا حکم لاگو ہوتا ہے۔",
  },
  {
    match: ["روزہ", "صوم", "fasting", "roza"],
    explain:
      "مکمل وضاحت (احکامِ روزہ): ماہِ رمضان کے واجب روزے، قضا و کفارہ، روزے کو توڑنے والی ۹ چیزیں (مبطلاتِ صوم)، مسافر و مریض کے احکام اور عیدِ فطر و رؤیتِ ہلال کے مسائل اس باب میں بیان ہیں۔ صبحِ صادق سے مغرب تک نیتِ قربت کے ساتھ کھانے پینے اور دیگر مبطلات سے پرہیز روزہ ہے۔",
  },
  {
    match: ["خمس", "زکو", "khums", "zakat"],
    explain:
      "مکمل وضاحت (احکامِ خمس و زکوٰۃ): سالانہ بچت (منافعِ کسب) جو سال کے اخراجات کے بعد باقی بچے اس پر ۲۰٪ خمس واجب ہوتا ہے جسے دو حصوں (سہمِ امامؑ اور سہمِ سادات) میں تقسیم کیا جاتا ہے۔ زکوٰۃ مخصوص اموال (سونا، چاندی، گندم، جو، کھجور، کشمش اور مویشی) اور زکوٰۃِ فطرہ پر عید کی رات عائد ہوتی ہے۔",
  },
  {
    match: ["حج", "عمرہ", "hajj", "umrah"],
    explain:
      "مکمل وضاحت (احکامِ حج و عمرہ): استطاعتِ مالی و جسمانی رکھنے والے ہر مکلف پر زندگی میں ایک بار حج واجب ہے۔ حج و عمرہ کے میقات، احرام، طواف، سعی بین صفا و مروہ، وقوفِ عرفات و مشعر اور منیٰ کے اعمال اس باب میں مفصل درج ہیں۔",
  },
  {
    match: ["معاملات", "خرید", "بیع", "قرض", "اجارہ", "تجارت", "transactions", "business"],
    explain:
      "مکمل وضاحت (احکامِ معاملات و تجارت): حلال و حرام کاروبار، خرید و فروخت، سود (ربا) کی حرمت، اجارہ، مضاربہ، شرکت، قرض، رہن اور بینکنگ و جدید مالی معاملات کے شرعی ضوابط یہاں بیان کیے گئے ہیں تاکہ کمائی حلال و طیب رہے۔",
  },
  {
    match: ["نکاح", "طلاق", "ازدواج", "marriage", "nikah", "talaq", "divorce"],
    explain:
      "مکمل وضاحت (احکامِ نکاح، طلاق و عائلی زندگی): عقدِ دائم و عقدِ موقت کے صیغے اور شرائط، محرمات، مہر، نفقہ، زوجین کے باہمی حقوق، عدت اور طلاق کے شرعی شرائط (دو عادل گواہوں کی موجودگی اور طہر کی حالت) کی مکمل تفصیل اس باب میں موجود ہے۔",
  },
  {
    match: ["موسیقی", "لباس", "حجاب", "طبی", "medical", "music", "hijab", "کھانے"],
    explain:
      "مکمل وضاحت (جدید شرعی مسائل و استفتائات): اس باب میں رہبرِ معظم / مرجعِ تقلید کے جدید دور کے عملی سوالات و جوابات شامل ہیں، جن میں لباس و حجاب، حلال و حرام غذائیں، موسیقی و فنون، طبی مسائل (آپریشن، خون و اعضا کا عطیہ، علاج) اور معاشرتی آداب کی واضح شرعی رہنمائی موجود ہے۔",
  },
];

function getChapterUrduOverview(ch: MasailChapter, marjaNameUr: string): string {
  const hay = `${ch.titleUr} ${ch.titleEn}`.toLowerCase();
  const matched = CHAPTER_URDU_OVERVIEW.find((item) =>
    item.match.some((kw) => hay.includes(kw.toLowerCase()))
  );
  if (matched) return matched.explain;
  return `مکمل وضاحت (${ch.titleUr}): یہ باب ${marjaNameUr} کے مستند فتاویٰ و توضیح المسائل پر مشتمل ہے جس میں اس موضوع سے متعلق تمام بنیادی شرائط، واجبات، مستحبات اور عملی مسائل تفصیل کے ساتھ بیان کیے گئے ہیں۔`;
}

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
  const selectedChapterIdx = selectedChapter
    ? activeChapters.findIndex((c) => c.id === selectedChapter.id)
    : -1;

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
                  {activeParagraphs.length} مسائل / پیراگراف
                </span>
              </div>

              <h2 className="masail-chapter-heading" dir="rtl">
                {selectedChapter.titleUr}
              </h2>
              <p className="masail-chapter-sub">{selectedChapter.titleEn}</p>

              <div className="masail-overview-box" dir="rtl" lang="ur">
                {getChapterUrduOverview(selectedChapter, meta.nameUr)}
              </div>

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
                {activeParagraphs.map((para, idx) => {
                  const trimmed = para.trim();
                  const isQuestion = /^س\s*\d*\s*[:：]/.test(trimmed);
                  const isAnswer = /^ج\s*[:：]/.test(trimmed);
                  const isMasala = /^مسئلہ/.test(trimmed);
                  return (
                    <div
                      key={idx}
                      className={`masail-ruling-card${
                        isQuestion ? " question" : isAnswer ? " answer" : isMasala ? " masala" : ""
                      }`}
                    >
                      <p className="masail-para">{para}</p>
                    </div>
                  );
                })}
              </div>

              <div className="masail-chapter-nav" dir="rtl">
                <button
                  type="button"
                  className="surah-nav-btn"
                  disabled={selectedChapterIdx <= 0}
                  onClick={() => {
                    if (selectedChapterIdx > 0) {
                      setSelectedChapter(activeChapters[selectedChapterIdx - 1]);
                      window.scrollTo(0, 0);
                    }
                  }}
                >
                  ‹ پچھلا باب
                </button>
                <button
                  type="button"
                  className="surah-nav-btn"
                  disabled={
                    selectedChapterIdx < 0 ||
                    selectedChapterIdx >= activeChapters.length - 1
                  }
                  onClick={() => {
                    if (
                      selectedChapterIdx >= 0 &&
                      selectedChapterIdx < activeChapters.length - 1
                    ) {
                      setSelectedChapter(activeChapters[selectedChapterIdx + 1]);
                      window.scrollTo(0, 0);
                    }
                  }}
                >
                  اگلا باب ›
                </button>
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

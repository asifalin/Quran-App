import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import pagesBg from "@/assets/images/pages.png";
import { PWAInstallButton } from "@/components/PWAInstallButton";
import { SURAH_LIST } from "@/data/surah-list";
import { useScrollMemory } from "@/utils/scrollRestore";

type PortalItem = {
  id: string;
  ur: string;
  en: string;
  sub: string;
  to: string;
};

type QuickIndexEntry = {
  id: string;
  title: string;
};

function isExcludedQuickZikr(id: string): boolean {
  if (id.includes("~")) return true;
  const m = /^A(\d+)$/i.exec(id);
  if (m) {
    const n = Number(m[1]);
    if (n >= 5 && n <= 118) return true;
  }
  return false;
}

const PORTAL_SECTIONS: Array<{
  headingEn: string;
  headingUr: string;
  items: PortalItem[];
}> = [
  {
    headingEn: "Holy Quran",
    headingUr: "القرآن الكريم",
    items: [
      {
        id: "quran-surahs",
        ur: "قرآن کریم — ۱۱۴ سورتیں",
        en: "Quran Kareem — 114 Surahs",
        sub: "Arabic Mushaf, Urdu & English translation + Audio",
        to: "/quran?tab=surahs",
      },
      {
        id: "quran-paras",
        ur: "قرآن کریم — ۳۰ پارے",
        en: "Quran Kareem — 30 Paras (Juz)",
        sub: "Browse & recite Para-wise with continuous playback",
        to: "/quran?tab=paras",
      },
    ],
  },
  {
    headingEn: "Duas, Ziyarat & Sahifa",
    headingUr: "ادعیہ، زیارات و اعمال",
    items: [
      {
        id: "duas",
        ur: "دعائیں",
        en: "Shia Duas",
        sub: "Kumayl, Tawassul, Faraj, Nudba, Jawshan Kabir, Ahad & more",
        to: "/duas?cat=dua",
      },
      {
        id: "ziyarat",
        ur: "زیارت نامہ چہاردہ معصومینؑ",
        en: "Ziyaratnama-e-Masumeen (a.s.)",
        sub: "Prophet (s.a.w.a.), Lady Fatimah (s.a.), 12 Imams (a.s.) & Karbala Martyrs",
        to: "/duas?cat=ziyarat",
      },
      {
        id: "taqibaat",
        ur: "تعقیباتِ نماز",
        en: "Taqibaat-e-Namaz",
        sub: "Post-prayer supplications after Fajr, Zuhr, Asr, Maghrib & Isha",
        to: "/duas?cat=taqibaat",
      },
      {
        id: "amaal",
        ur: "روزانہ کے اعمال، دعائیں و احادیث",
        en: "Daily Amaal, Duas & Hadith Books",
        sub: "Hadith al-Kisa, Daily Duas, Sahifa, Usul al-Kafi & Nahj al-Balagha",
        to: "/duas?cat=amaal",
      },
      {
        id: "months",
        ur: "ماہانہ اعمال — ۱۲ اسلامی مہینے",
        en: "Monthly Amaal (All 12 Islamic Months)",
        sub: "Muharram, Safar, Rajab, Shaban, Ramadan, Dhul-Hijjah & all 12 months",
        to: "/duas?cat=months",
      },
      {
        id: "namaz",
        ur: "مستحب نمازیں (نماز)",
        en: "Mustahab Namazen",
        sub: "Namaz-e-Shab, Jafar Tayyar, Ghufayla, Wahshat, Masumeen & Nafilah",
        to: "/duas?cat=namaz",
      },
      {
        id: "munajat",
        ur: "مناجات",
        en: "Munajat (Whispered Prayers)",
        sub: "15 Munajat-e-Khamsata Ashar, Munajat Shabaniyah & Imam Ali (a.s.)",
        to: "/duas?cat=munajat",
      },
      {
        id: "sahifa",
        ur: "صحیفۂ سجادیہ",
        en: "Sahifa Sajjadiya",
        sub: "54 Sacred Supplications of Imam Zayn al-Abidin (a.s.)",
        to: "/duas?cat=sahifa",
      },
    ],
  },
  {
    headingEn: "Shia Islamic Books, Wazaif & Tauzih ul Masail",
    headingUr: "شیعہ اسلامی کتب، وظائف اور توضیح المسائل",
    items: [
      {
        id: "nahj",
        ur: "نہج البلاغہ — خطبات، خطوط و حکمتیں",
        en: "Nahj al-Balagha",
        sub: "241 Sermons, 79 Letters & 479 Sayings of Imam Ali (a.s.) in Urdu & English",
        to: "/nahj",
      },
      {
        id: "mafatih",
        ur: "مفاتیح الجنان — شیخ عباس قمیؒ",
        en: "Mafatih al-Jinan",
        sub: "Introduction, Complete Urdu Explanation & Selected Treasures of Mafatih",
        to: "/books?book=mafatih",
      },
      {
        id: "wazaif",
        ur: "باقیاتِ صالحات — تسبیح و وظائف",
        en: "Baqiyat al-Salihat, Tasbih & Wazaif",
        sub: "Tasbih-e-Fatima, Turbah Tasbih, Istikhara, Hirz, Rizq & Protection",
        to: "/books?book=wazaif",
      },
      {
        id: "gunahan-e-kabira",
        ur: "گناہانِ کبیرہ — شہید آیت اللہ دستغیبؒ",
        en: "Gunahan-e-Kabira (Major Sins)",
        sub: "Complete guide to major sins, Quranic warnings & Tawbah in Urdu",
        to: "/books?book=gunahan-e-kabira",
      },
      {
        id: "14-sitare",
        ur: "چودہ ستارے — سیرتِ چہاردہ معصومینؑ",
        en: "14 Sitare (Biographies of 14 Masumeen)",
        sub: "Detailed Urdu lives & teachings of Prophet (s.a.w.a.) & 12 Imams (a.s.)",
        to: "/books?book=14-sitare",
      },
      {
        id: "250-sala-insan",
        ur: "ڈھائی سو سالہ انسان (250 سالہ انسان) — رہبرِ معظم",
        en: "250 Sala Insan (The 250-Year-Old Man)",
        sub: "Ayatullah Khamenei's historical study of Ahlulbayt's 250-year mission",
        to: "/books?book=250-sala-insan",
      },
      {
        id: "tehzeeb",
        ur: "تہذیب الاسلام (حلیۃ المتقین — علامہ مجلسیؒ)",
        en: "Tehzeeb ul Islam (Islamic Etiquettes)",
        sub: "14 Chapters of Sunnah, Etiquettes, Rings, Miswak & Daily Life in Urdu",
        to: "/books?book=tehzeeb",
      },
      {
        id: "risalat-al-huquq",
        ur: "رسالہ حقوقِ امام سجادؑ",
        en: "Risalat al-Huquq (Treatise on Rights)",
        sub: "50+ Sacred Rights in Arabic & Urdu by Imam Zayn al-Abidin (a.s.)",
        to: "/books?book=risalat-al-huquq",
      },
      {
        id: "ahadith",
        ur: "اصولِ کافی، تحف العقول و منتخب احادیث",
        en: "Usul al-Kafi, Tuhaf al-Uqul & Selected Ahadith",
        sub: "Sayings of Prophet (s.a.w.a.) & 12 Imams (a.s.) in Arabic, Urdu & English",
        to: "/books?book=ahadith",
      },
      {
        id: "masail-khamenei",
        ur: "توضیح المسائل — رہبرِ معظم (آیت اللہ خامنہ ای)",
        en: "Tauzih ul Masail — Ayatollah Khamenei (Rahbar)",
        sub: "Practical Laws & Istifta'at in Urdu & English",
        to: "/masail?marja=khamenei",
      },
      {
        id: "masail-sistani",
        ur: "توضیح المسائل — آیت اللہ العظمیٰ سید علی سیستانی",
        en: "Tauzih ul Masail — Ayatollah Sistani",
        sub: "Complete Islamic Laws in Urdu & English",
        to: "/masail?marja=sistani",
      },
    ],
  },
];

export function MainPortalPage() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [zikrIndex, setZikrIndex] = useState<QuickIndexEntry[]>([]);
  useScrollMemory("portal", true);

  useEffect(() => {
    let mounted = true;
    fetch("/data/zikr-index.json")
      .then((r) => (r.ok ? r.json() : []))
      .then((list: QuickIndexEntry[]) => {
        if (mounted && Array.isArray(list)) setZikrIndex(list);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const quickResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];

    const matches: Array<{
      key: string;
      label: string;
      tag: string;
      to: string;
    }> = [];

    for (const sec of PORTAL_SECTIONS) {
      for (const item of sec.items) {
        if (
          item.en.toLowerCase().includes(q) ||
          item.ur.includes(q) ||
          item.sub.toLowerCase().includes(q)
        ) {
          matches.push({
            key: `sec-${item.id}`,
            label: `${item.en} — ${item.ur}`,
            tag: "Section",
            to: item.to,
          });
        }
      }
    }

    for (const s of SURAH_LIST) {
      if (
        s.english.toLowerCase().includes(q) ||
        s.arabic.includes(q) ||
        String(s.id) === q
      ) {
        matches.push({
          key: `surah-${s.id}`,
          label: `${s.id}. ${s.english} (${s.arabic})`,
          tag: "Quran",
          to: `/reader?id=${s.id}`,
        });
      }
      if (matches.length >= 16) break;
    }

    const seenZikr = new Set<string>();
    for (const z of zikrIndex) {
      if (isExcludedQuickZikr(z.id) || seenZikr.has(z.id)) continue;
      if (z.title.toLowerCase().includes(q)) {
        seenZikr.add(z.id);
        matches.push({
          key: `zikr-${z.id}`,
          label: z.title,
          tag: z.id.startsWith("AS") ? "Sahifa" : "Dua/Ziyarat",
          to: `/dua?id=${encodeURIComponent(z.id)}`,
        });
      }
      if (matches.length >= 26) break;
    }

    return matches;
  }, [query, zikrIndex]);

  return (
    <div className="home-container">
      <img src={pagesBg} alt="" className="home-bg-image" />
      <main className="home-safe-area">
        <header className="top-header portal-header">
          <div className="top-header-badge">
            <span className="top-header-badge-text" dir="rtl">
              جامع اسلامی و قرآنی لائبریری
            </span>
          </div>
          <h1 className="top-header-title" dir="rtl">
            نورِ ہدایت
          </h1>
          <p className="top-header-subtitle" dir="rtl">
            قرآنِ کریم، ادعیہ، زیارات، مناجات، صحیفۂ سجادیہ، نہج البلاغہ اور توضیح المسائل
          </p>
          <div className="top-header-actions">
            <PWAInstallButton />
          </div>
        </header>

        <div className="surah-search-wrap">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search (e.g. Yasin, Ashura, Kumayl, Nahj, Sistani, Khamenei)..."
            className="surah-search-input"
            aria-label="Search entire Islamic library"
          />
        </div>

        {query.trim().length >= 2 && (
          <section className="portal-search-box" aria-label="Search Results">
            <div className="portal-search-head">
              <span>Quick Results ({quickResults.length})</span>
              <button
                type="button"
                className="surah-nav-btn"
                onClick={() => setQuery("")}
              >
                Clear
              </button>
            </div>
            {quickResults.length === 0 ? (
              <p className="status-text">
                No direct match. Open Nahj al-Balagha or Tauzih ul Masail below to search inside books.
              </p>
            ) : (
              <div className="portal-list">
                {quickResults.map((res) => (
                  <button
                    key={res.key}
                    type="button"
                    className="portal-row"
                    onClick={() => navigate(res.to)}
                  >
                    <div className="portal-row-left">
                      <span className="portal-tag">{res.tag}</span>
                      <span className="portal-row-en">{res.label}</span>
                    </div>
                    <span className="portal-row-arrow" aria-hidden="true">
                      ›
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        <div className="portal-sections-wrap">
          {PORTAL_SECTIONS.map((sec) => (
            <section key={sec.headingEn} className="portal-section-block">
              <div className="portal-section-header">
                <span className="portal-section-en">{sec.headingEn}</span>
                <span className="portal-section-ur" dir="rtl">
                  {sec.headingUr}
                </span>
              </div>
              <div className="portal-list">
                {sec.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="portal-row"
                    onClick={() => navigate(item.to)}
                  >
                    <div className="portal-row-left">
                      <div className="portal-row-en-stack">
                        <span className="portal-row-en">{item.en}</span>
                        <span className="portal-row-sub">{item.sub}</span>
                      </div>
                    </div>
                    <div className="portal-row-right">
                      <span className="portal-row-ur" dir="rtl">
                        {item.ur}
                      </span>
                      <span className="portal-row-arrow" aria-hidden="true">
                        ‹
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}

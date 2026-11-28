import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import pagesBg from "@/assets/images/pages.png";

type HijriDateParts = {
  day: number;
  month: number;
  year: number;
  monthName: string;
  monthArabic: string;
};

type ShiaEvent = {
  hijriMonth: number;
  hijriDay: number;
  title: string;
  type: "wiladat" | "shahadat" | "eid" | "amaal";
  duaId?: string;
};

const HIJRI_MONTHS_EN = [
  "Muharram",
  "Safar",
  "Rabi al-Awwal",
  "Rabi al-Thani",
  "Jumada al-Awwal",
  "Jumada al-Akhirah",
  "Rajab",
  "Shaban",
  "Ramadan",
  "Shawwal",
  "Dhul-Qadah",
  "Dhul-Hijjah",
];

const HIJRI_MONTHS_AR = [
  "محرم",
  "صفر",
  "ربيع الأول",
  "ربيع الثاني",
  "جمادى الأولى",
  "جمادى الآخرة",
  "رجب",
  "شعبان",
  "رمضان",
  "شوال",
  "ذو القعدة",
  "ذو الحجة",
];

const SHIA_EVENTS: ShiaEvent[] = [
  { hijriMonth: 1, hijriDay: 1, title: "Islamic New Year (1 Muharram)", type: "amaal" },
  { hijriMonth: 1, hijriDay: 9, title: "Tasu'a — Eve of Ashura", type: "shahadat", duaId: "G4" },
  { hijriMonth: 1, hijriDay: 10, title: "Day of Ashura — Shahadat Imam Husayn (a.s.)", type: "shahadat", duaId: "G4" },
  { hijriMonth: 1, hijriDay: 25, title: "Shahadat Imam Zayn al-Abidin (a.s.)", type: "shahadat" },
  { hijriMonth: 2, hijriDay: 20, title: "Chehlum / Arbaeen Imam Husayn (a.s.)", type: "shahadat", duaId: "G3" },
  { hijriMonth: 2, hijriDay: 28, title: "Wafat Prophet Muhammad (s.a.w.a.) & Shahadat Imam Hasan (a.s.)", type: "shahadat", duaId: "G50" },
  { hijriMonth: 2, hijriDay: 29, title: "Shahadat Imam Ali al-Reza (a.s.)", type: "shahadat", duaId: "AE3" },
  { hijriMonth: 3, hijriDay: 8, title: "Shahadat Imam Hasan al-Askari (a.s.)", type: "shahadat", duaId: "AL1" },
  { hijriMonth: 3, hijriDay: 9, title: "Eid-e-Zahra / Imamat of Imam al-Mahdi (a.t.f.s.)", type: "eid", duaId: "G1" },
  { hijriMonth: 3, hijriDay: 17, title: "Wiladat Prophet Muhammad (s.a.w.a.) & Imam Sadiq (a.s.)", type: "wiladat", duaId: "G50" },
  { hijriMonth: 4, hijriDay: 8, title: "Wiladat Imam Hasan al-Askari (a.s.)", type: "wiladat" },
  { hijriMonth: 5, hijriDay: 5, title: "Wiladat Sayyida Zainab (s.a.)", type: "wiladat", duaId: "G73" },
  { hijriMonth: 6, hijriDay: 3, title: "Shahadat Lady Fatimah al-Zahra (s.a.) (Ayyam-e-Fatimiyyah)", type: "shahadat", duaId: "G52" },
  { hijriMonth: 6, hijriDay: 20, title: "Wiladat Lady Fatimah al-Zahra (s.a.)", type: "wiladat", duaId: "G52" },
  { hijriMonth: 7, hijriDay: 1, title: "Wiladat Imam Muhammad al-Baqir (a.s.)", type: "wiladat" },
  { hijriMonth: 7, hijriDay: 3, title: "Shahadat Imam Ali al-Hadi (a.s.)", type: "shahadat" },
  { hijriMonth: 7, hijriDay: 10, title: "Wiladat Imam Muhammad al-Taqi al-Jawad (a.s.)", type: "wiladat" },
  { hijriMonth: 7, hijriDay: 13, title: "Wiladat Amir al-Mu'minin Imam Ali (a.s.) in Kaaba", type: "wiladat", duaId: "G2" },
  { hijriMonth: 7, hijriDay: 15, title: "Amaal of 15th Rajab & Wafat Sayyida Zainab (s.a.)", type: "amaal", duaId: "G73" },
  { hijriMonth: 7, hijriDay: 25, title: "Shahadat Imam Musa al-Kadhim (a.s.)", type: "shahadat", duaId: "AH9" },
  { hijriMonth: 7, hijriDay: 27, title: "Shab-e-Meraj / Eid-e-Mab'ath", type: "eid" },
  { hijriMonth: 8, hijriDay: 3, title: "Wiladat Imam Husayn (a.s.)", type: "wiladat", duaId: "AG14" },
  { hijriMonth: 8, hijriDay: 4, title: "Wiladat Hazrat Abbas Alamdar (a.s.)", type: "wiladat", duaId: "AG18" },
  { hijriMonth: 8, hijriDay: 5, title: "Wiladat Imam Zayn al-Abidin (a.s.)", type: "wiladat" },
  { hijriMonth: 8, hijriDay: 15, title: "Wiladat Imam al-Mahdi (a.t.f.s.) — Shab-e-Barat", type: "wiladat", duaId: "E19" },
  { hijriMonth: 9, hijriDay: 1, title: "Start of Holy Month of Ramadan", type: "amaal", duaId: "AA10" },
  { hijriMonth: 9, hijriDay: 10, title: "Wafat Sayyida Khadijah al-Kubra (s.a.)", type: "shahadat", duaId: "AQ5" },
  { hijriMonth: 9, hijriDay: 15, title: "Wiladat Imam Hasan al-Mujtaba (a.s.)", type: "wiladat", duaId: "G53" },
  { hijriMonth: 9, hijriDay: 19, title: "Night of Qadr & Striking of Imam Ali (a.s.)", type: "shahadat", duaId: "G14" },
  { hijriMonth: 9, hijriDay: 21, title: "Shahadat Amir al-Mu'minin Imam Ali (a.s.)", type: "shahadat", duaId: "G2" },
  { hijriMonth: 9, hijriDay: 23, title: "Grand Night of Qadr (Laylatul Qadr)", type: "amaal", duaId: "E29" },
  { hijriMonth: 10, hijriDay: 1, title: "Eid al-Fitr", type: "eid" },
  { hijriMonth: 10, hijriDay: 25, title: "Shahadat Imam Jafar al-Sadiq (a.s.)", type: "shahadat" },
  { hijriMonth: 11, hijriDay: 11, title: "Wiladat Imam Ali al-Reza (a.s.)", type: "wiladat", duaId: "AE3" },
  { hijriMonth: 11, hijriDay: 29, title: "Shahadat Imam Muhammad al-Taqi (a.s.)", type: "shahadat" },
  { hijriMonth: 12, hijriDay: 9, title: "Day of Arafah", type: "amaal", duaId: "AC12" },
  { hijriMonth: 12, hijriDay: 10, title: "Eid al-Adha", type: "eid" },
  { hijriMonth: 12, hijriDay: 18, title: "Eid al-Ghadir", type: "eid", duaId: "AC1" },
  { hijriMonth: 12, hijriDay: 24, title: "Eid al-Mubahala", type: "eid", duaId: "E14" },
];

function algorithmicHijri(date: Date): { day: number; month: number; year: number } {
  let day = date.getDate();
  let month = date.getMonth();
  let year = date.getFullYear();

  let m = month + 1;
  let y = year;
  if (m < 3) {
    y -= 1;
    m += 12;
  }
  const a = Math.floor(y / 100);
  let b = 2 - a + Math.floor(a / 4);
  if (y < 1583) b = 0;
  if (y === 1582) {
    if (m > 10) b = -10;
    if (m === 10) {
      b = 0;
      if (day > 4) b = -10;
    }
  }
  const jd =
    Math.floor(365.25 * (y + 4716)) +
    Math.floor(30.6001 * (m + 1)) +
    day +
    b -
    1524;

  const iyear = 10631 / 30;
  const epochastro = 1948084;
  const shift1 = 8.01 / 60;
  let z = jd - epochastro;
  const cyc = Math.floor(z / 10631);
  z = z - 10631 * cyc;
  const j = Math.floor((z - shift1) / iyear);
  const iy = 30 * cyc + j;
  z = z - Math.floor(j * iyear + shift1);
  let im = Math.floor((z + 28.5001) / 29.5);
  if (im === 13) im = 12;
  const id = Math.floor(z - Math.floor(29.5001 * im - 29));
  return { day: id, month: im, year: iy };
}

function getHijriParts(gregDate: Date, offsetDays: number): HijriDateParts {
  const adjusted = new Date(
    gregDate.getFullYear(),
    gregDate.getMonth(),
    gregDate.getDate() + offsetDays,
    12,
    0,
    0
  );

  try {
    const fmt = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
      day: "numeric",
      month: "numeric",
      year: "numeric",
    });
    const parts = fmt.formatToParts(adjusted);
    const day = Number(parts.find((p) => p.type === "day")?.value);
    const month = Number(parts.find((p) => p.type === "month")?.value);
    const yearStr = parts.find((p) => p.type === "year")?.value ?? "";
    const year = Number(yearStr.replace(/[^\d]/g, ""));
    if (day && month >= 1 && month <= 12 && year > 1300) {
      return {
        day,
        month,
        year,
        monthName: HIJRI_MONTHS_EN[month - 1],
        monthArabic: HIJRI_MONTHS_AR[month - 1],
      };
    }
  } catch {
    // Fallback below
  }

  const fb = algorithmicHijri(adjusted);
  const safeMonth = Math.min(12, Math.max(1, fb.month));
  return {
    day: fb.day,
    month: safeMonth,
    year: fb.year,
    monthName: HIJRI_MONTHS_EN[safeMonth - 1],
    monthArabic: HIJRI_MONTHS_AR[safeMonth - 1],
  };
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const OFFSET_STORAGE_KEY = "quran_kareem_hijri_offset_v1";

function loadOffset(): number {
  try {
    const val = Number(localStorage.getItem(OFFSET_STORAGE_KEY));
    if (!Number.isNaN(val) && val >= -2 && val <= 2) return val;
  } catch {
    // ignore
  }
  return 0;
}

export function CalendarPage() {
  const navigate = useNavigate();
  const today = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDay, setSelectedDay] = useState<number>(today.getDate());
  const [hijriOffset, setHijriOffset] = useState<number>(loadOffset);

  function updateOffset(next: number) {
    const clamped = Math.max(-2, Math.min(2, next));
    setHijriOffset(clamped);
    try {
      localStorage.setItem(OFFSET_STORAGE_KEY, String(clamped));
    } catch {
      // ignore
    }
  }

  const todayHijri = useMemo(
    () => getHijriParts(today, hijriOffset),
    [today, hijriOffset]
  );

  const selectedDate = useMemo(
    () => new Date(viewYear, viewMonth, selectedDay),
    [viewYear, viewMonth, selectedDay]
  );
  const selectedHijri = useMemo(
    () => getHijriParts(selectedDate, hijriOffset),
    [selectedDate, hijriOffset]
  );

  const calendarDays = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startWeekday = firstOfMonth.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const cells: Array<{
      gregDay: number;
      date: Date;
      hijri: HijriDateParts;
      events: ShiaEvent[];
      isToday: boolean;
    } | null> = [];

    for (let i = 0; i < startWeekday; i += 1) {
      cells.push(null);
    }

    for (let d = 1; d <= daysInMonth; d += 1) {
      const dt = new Date(viewYear, viewMonth, d);
      const hijri = getHijriParts(dt, hijriOffset);
      const events = SHIA_EVENTS.filter(
        (ev) => ev.hijriMonth === hijri.month && ev.hijriDay === hijri.day
      );
      const isToday =
        d === today.getDate() &&
        viewMonth === today.getMonth() &&
        viewYear === today.getFullYear();
      cells.push({ gregDay: d, date: dt, hijri, events, isToday });
    }

    return cells;
  }, [viewYear, viewMonth, hijriOffset, today]);

  const monthGregLabel = useMemo(
    () =>
      new Intl.DateTimeFormat("en-US", {
        month: "long",
        year: "numeric",
      }).format(new Date(viewYear, viewMonth, 1)),
    [viewYear, viewMonth]
  );

  const monthHijriSpan = useMemo(() => {
    const first = getHijriParts(new Date(viewYear, viewMonth, 1), hijriOffset);
    const last = getHijriParts(
      new Date(viewYear, viewMonth + 1, 0),
      hijriOffset
    );
    if (first.month === last.month && first.year === last.year) {
      return `${first.monthName} ${first.year} AH`;
    }
    if (first.year === last.year) {
      return `${first.monthName} – ${last.monthName} ${last.year} AH`;
    }
    return `${first.monthName} ${first.year} – ${last.monthName} ${last.year} AH`;
  }, [viewYear, viewMonth, hijriOffset]);

  const monthEvents = useMemo(
    () =>
      calendarDays.flatMap((cell) =>
        cell
          ? cell.events.map((ev) => ({
              ...ev,
              gregDay: cell.gregDay,
              hijri: cell.hijri,
            }))
          : []
      ),
    [calendarDays]
  );

  const selectedEvents = useMemo(
    () =>
      SHIA_EVENTS.filter(
        (ev) =>
          ev.hijriMonth === selectedHijri.month &&
          ev.hijriDay === selectedHijri.day
      ),
    [selectedHijri]
  );

  function goPrevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
    setSelectedDay(1);
  }

  function goNextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
    setSelectedDay(1);
  }

  function goToday() {
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setSelectedDay(today.getDate());
  }

  return (
    <div className="home-container">
      <img src={pagesBg} alt="" className="home-bg-image" />
      <main className="home-safe-area">
        <header className="top-header">
          <div className="top-header-badge">
            <span className="top-header-badge-text">Hijri & Gregorian</span>
          </div>
          <h1 className="top-header-title" dir="rtl">
            التقويم الهجري والميلادي
          </h1>
          <p className="top-header-subtitle">
            Islamic (Hijri) & English dates together in one place
          </p>
        </header>

        <section className="glass-panel dual-today-card" aria-label="Today's Dates">
          <div className="dual-date-box">
            <span className="dual-date-label">Islamic (Hijri) Date</span>
            <strong className="dual-date-main">
              {todayHijri.day} {todayHijri.monthName} {todayHijri.year} AH
            </strong>
            <span className="dual-date-arabic" dir="rtl">
              {todayHijri.day} {todayHijri.monthArabic} {todayHijri.year} هـ
            </span>
          </div>
          <div className="dual-date-divider" />
          <div className="dual-date-box">
            <span className="dual-date-label">Gregorian (English) Date</span>
            <strong className="dual-date-main">
              {new Intl.DateTimeFormat("en-US", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              }).format(today)}
            </strong>
          </div>
        </section>

        <section className="glass-panel calendar-panel" aria-label="Dual Monthly Calendar">
          <div className="calendar-nav-head">
            <button type="button" className="surah-nav-btn" onClick={goPrevMonth}>
              ‹ Prev
            </button>
            <div className="calendar-title-stack">
              <h2 className="calendar-greg-month">{monthGregLabel}</h2>
              <p className="calendar-hijri-month">{monthHijriSpan}</p>
            </div>
            <button type="button" className="surah-nav-btn" onClick={goNextMonth}>
              Next ›
            </button>
          </div>

          <div className="calendar-tools-row">
            <button type="button" className="surah-nav-btn" onClick={goToday}>
              Today
            </button>
            <div className="hijri-offset-group">
              <span className="audio-speed-label">Moon Adjust:</span>
              {([-1, 0, 1] as const).map((off) => (
                <button
                  key={off}
                  type="button"
                  onClick={() => updateOffset(off)}
                  className={`surah-nav-btn${
                    hijriOffset === off ? " active-pill" : ""
                  }`}
                >
                  {off === 0 ? "0d" : off > 0 ? `+${off}d` : `${off}d`}
                </button>
              ))}
            </div>
          </div>

          <div className="calendar-weekdays">
            {WEEKDAYS.map((w) => (
              <div key={w} className="calendar-weekday-cell">
                {w}
              </div>
            ))}
          </div>

          <div className="calendar-grid">
            {calendarDays.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="calendar-day-empty" />;
              }
              const isSelected = cell.gregDay === selectedDay;
              const hasEvent = cell.events.length > 0;
              return (
                <button
                  key={cell.gregDay}
                  type="button"
                  onClick={() => setSelectedDay(cell.gregDay)}
                  className={`calendar-day-cell${cell.isToday ? " today" : ""}${
                    isSelected ? " selected" : ""
                  }${hasEvent ? " has-event" : ""}`}
                >
                  <span className="cal-greg-num">{cell.gregDay}</span>
                  <span className="cal-hijri-num">
                    {cell.hijri.day}
                    {cell.hijri.day === 1 || cell.gregDay === 1
                      ? ` ${cell.hijri.monthName.split(" ")[0]}`
                      : ""}
                  </span>
                  {hasEvent && <span className="cal-event-dot" />}
                </button>
              );
            })}
          </div>

          <div className="calendar-selected-bar">
            <p className="calendar-selected-text">
              <strong>
                {new Intl.DateTimeFormat("en-US", {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                }).format(selectedDate)}
              </strong>{" "}
              ·{" "}
              <span className="cal-selected-hijri">
                {selectedHijri.day} {selectedHijri.monthName} {selectedHijri.year} AH
              </span>
            </p>
            {selectedEvents.map((ev) => (
              <div key={ev.title} className="cal-event-pill-row">
                <span className={`cal-event-badge ${ev.type}`}>{ev.title}</span>
                {ev.duaId && (
                  <button
                    type="button"
                    className="surah-nav-btn active-pill"
                    onClick={() => navigate(`/dua?id=${ev.duaId}`)}
                  >
                    Open Dua / Ziyarat ›
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="glass-panel settings-group" aria-label="Islamic Occasions This Month">
          <h2 className="section-heading">
            Islamic Dates & Occasions ({monthGregLabel})
          </h2>
          {monthEvents.length === 0 ? (
            <p className="status-text" style={{ margin: 0 }}>
              No major commemorations listed for this month. Use Prev / Next to browse other months.
            </p>
          ) : (
            <div className="fav-list">
              {monthEvents.map((ev) => (
                <div
                  key={`${ev.hijriMonth}-${ev.hijriDay}-${ev.title}`}
                  className="fav-item-row"
                >
                  <div className="fav-item-open">
                    <span className="fav-item-en">
                      {ev.gregDay} {monthGregLabel.split(" ")[0]} ·{" "}
                      {ev.hijri.day} {ev.hijri.monthName} {ev.hijri.year} AH
                    </span>
                    <span className="dua-card-subtitle">{ev.title}</span>
                  </div>
                  {ev.duaId && (
                    <button
                      type="button"
                      className="surah-nav-btn active-pill"
                      onClick={() => navigate(`/dua?id=${ev.duaId}`)}
                    >
                      Read ›
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

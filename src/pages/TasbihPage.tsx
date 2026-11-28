import { useEffect, useRef, useState } from "react";
import pagesBg from "@/assets/images/pages.png";

type TasbihMode = "fatima" | "salawat" | "istighfar" | "custom";

type FatimaStep = {
  arabic: string;
  label: string;
  target: number;
};

const FATIMA_STEPS: FatimaStep[] = [
  { arabic: "اللهُ أَكْبَرُ", label: "Allahu Akbar", target: 34 },
  { arabic: "الْحَمْدُ لِلَّهِ", label: "Alhamdulillah", target: 33 },
  { arabic: "سُبْحَانَ اللَّهِ", label: "Subhanallah", target: 33 },
];

const PRESETS: Record<
  Exclude<TasbihMode, "fatima">,
  { arabic: string; label: string; defaultTarget: number }
> = {
  salawat: {
    arabic: "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ وَآلِ مُحَمَّدٍ",
    label: "Salawat upon Muhammad & Aale Muhammad",
    defaultTarget: 100,
  },
  istighfar: {
    arabic: "أَسْتَغْفِرُ اللَّهَ رَبِّي وَأَتُوبُ إِلَيْهِ",
    label: "Astaghfirullah Rabbi wa Atubu Ilayh",
    defaultTarget: 100,
  },
  custom: {
    arabic: "يَا عَلِيُّ مَدَدْ / سُبْحَانَ اللَّهِ",
    label: "Custom Dhikr",
    defaultTarget: 33,
  },
};

const STORAGE_KEY = "quran_kareem_tasbih_state_v1";

type SavedState = {
  mode: TasbihMode;
  count: number;
  fatimaStep: number;
  totalLifetime: number;
  customPhrase: string;
  customTarget: number;
  soundOn: boolean;
};

function loadInitialState(): SavedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as SavedState;
    }
  } catch {
    // ignore storage errors
  }
  return {
    mode: "fatima",
    count: 0,
    fatimaStep: 0,
    totalLifetime: 0,
    customPhrase: "يَا اللَّهُ",
    customTarget: 33,
    soundOn: true,
  };
}

export function TasbihPage() {
  const initial = useRef(loadInitialState()).current;
  const [mode, setMode] = useState<TasbihMode>(initial.mode);
  const [count, setCount] = useState<number>(initial.count);
  const [fatimaStep, setFatimaStep] = useState<number>(initial.fatimaStep);
  const [totalLifetime, setTotalLifetime] = useState<number>(
    initial.totalLifetime
  );
  const [customPhrase, setCustomPhrase] = useState<string>(initial.customPhrase);
  const [customTarget, setCustomTarget] = useState<number>(initial.customTarget);
  const [soundOn, setSoundOn] = useState<boolean>(initial.soundOn);
  const [completedBanner, setCompletedBanner] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    try {
      const payload: SavedState = {
        mode,
        count,
        fatimaStep,
        totalLifetime,
        customPhrase,
        customTarget,
        soundOn,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage errors
    }
  }, [mode, count, fatimaStep, totalLifetime, customPhrase, customTarget, soundOn]);

  function playClickTone(isMilestone = false) {
    if (!soundOn) return;
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new Ctx();
      }
      const ctx = audioCtxRef.current;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = isMilestone ? 880 : 520;
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.09);
    } catch {
      // ignore WebAudio errors
    }
  }

  const currentTarget =
    mode === "fatima"
      ? FATIMA_STEPS[fatimaStep].target
      : mode === "custom"
      ? customTarget
      : PRESETS[mode].defaultTarget;

  const currentArabic =
    mode === "fatima"
      ? FATIMA_STEPS[fatimaStep].arabic
      : mode === "custom"
      ? customPhrase || "سُبْحَانَ اللَّهِ"
      : PRESETS[mode].arabic;

  const currentLabel =
    mode === "fatima"
      ? `Step ${fatimaStep + 1}/3 · ${FATIMA_STEPS[fatimaStep].label}`
      : PRESETS[mode].label;

  function handleTap() {
    setCompletedBanner(null);
    if (navigator.vibrate) {
      navigator.vibrate(15);
    }

    const nextCount = count + 1;
    setTotalLifetime((t) => t + 1);

    if (mode === "fatima") {
      const stepTarget = FATIMA_STEPS[fatimaStep].target;
      if (nextCount >= stepTarget) {
        playClickTone(true);
        if (fatimaStep < 2) {
          setFatimaStep((s) => s + 1);
          setCount(0);
        } else {
          setCount(0);
          setFatimaStep(0);
          setCompletedBanner("Tasbih-e-Fatima Zahra (s.a.) Complete (100)");
        }
        return;
      }
    } else if (currentTarget > 0 && nextCount >= currentTarget) {
      playClickTone(true);
      setCount(nextCount);
      setCompletedBanner(`Target ${currentTarget} Reached!`);
      return;
    }

    playClickTone(false);
    setCount(nextCount);
  }

  function handleReset() {
    setCount(0);
    setFatimaStep(0);
    setCompletedBanner(null);
  }

  function handleModeChange(nextMode: TasbihMode) {
    setMode(nextMode);
    setCount(0);
    setFatimaStep(0);
    setCompletedBanner(null);
  }

  const progress =
    currentTarget > 0 ? Math.min(1, count / currentTarget) : 0;
  const radius = 92;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);

  return (
    <div className="home-container">
      <img src={pagesBg} alt="" className="home-bg-image" />
      <main className="home-safe-area">
        <header className="top-header">
          <div className="top-header-badge">
            <span className="top-header-badge-text">Digital Tasbih</span>
          </div>
          <h1 className="top-header-title" dir="rtl">
            تَسْبِيحُ الزَّهْرَاء
          </h1>
          <p className="top-header-subtitle">
            Tasbih-e-Fatima (s.a.), Salawat & Custom Dhikr Counter
          </p>
        </header>

        <div className="selector-row" role="group" aria-label="Tasbih Mode">
          {(
            [
              { value: "fatima", label: "Tasbih-e-Fatima (34·33·33)" },
              { value: "salawat", label: "Salawat" },
              { value: "istighfar", label: "Istighfar" },
              { value: "custom", label: "Custom" },
            ] as const
          ).map((m) => (
            <button
              key={m.value}
              type="button"
              onClick={() => handleModeChange(m.value)}
              className={`selector-button${mode === m.value ? " active" : ""}`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {mode === "custom" && (
          <section className="glass-panel tasbih-custom-panel">
            <input
              type="text"
              value={customPhrase}
              onChange={(e) => setCustomPhrase(e.target.value)}
              placeholder="Enter custom Dhikr..."
              className="surah-search-input"
              aria-label="Custom Dhikr text"
            />
            <div className="tasbih-target-row">
              {[33, 99, 100, 0].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setCustomTarget(t)}
                  className={`surah-nav-btn${
                    customTarget === t ? " active-pill" : ""
                  }`}
                >
                  {t === 0 ? "Unlimited" : `Target ${t}`}
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="glass-panel tasbih-stage">
          <p className="tasbih-arabic" dir="rtl">
            {currentArabic}
          </p>
          <p className="audio-status-meta">{currentLabel}</p>

          <button
            type="button"
            onClick={handleTap}
            className="tasbih-ring-btn"
            aria-label="Tap to count Dhikr"
          >
            <svg viewBox="0 0 220 220" className="tasbih-ring-svg">
              <circle
                cx="110"
                cy="110"
                r={radius}
                fill="rgba(10, 61, 190, 0.25)"
                stroke="rgba(255, 255, 255, 0.16)"
                strokeWidth="10"
              />
              <circle
                cx="110"
                cy="110"
                r={radius}
                fill="none"
                stroke="#fbbf24"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                transform="rotate(-90 110 110)"
                style={{ transition: "stroke-dashoffset 0.15s ease" }}
              />
            </svg>
            <span className="tasbih-count-overlay">
              <span className="tasbih-count-number">{count}</span>
              <span className="tasbih-count-target">
                {currentTarget > 0 ? `/ ${currentTarget}` : "Tap"}
              </span>
            </span>
          </button>

          {completedBanner && (
            <p className="tasbih-complete-msg">{completedBanner}</p>
          )}

          <div className="tasbih-actions-row">
            <button
              type="button"
              className="surah-nav-btn"
              disabled={count <= 0}
              onClick={() => setCount((c) => Math.max(0, c - 1))}
            >
              -1 Undo
            </button>
            <button
              type="button"
              className="surah-nav-btn"
              onClick={handleReset}
            >
              Reset
            </button>
            <button
              type="button"
              className="surah-nav-btn"
              onClick={() => setSoundOn((s) => !s)}
            >
              {soundOn ? "Sound: On" : "Sound: Off"}
            </button>
          </div>

          <p className="audio-status-meta">
            Total Lifetime Dhikr: {totalLifetime.toLocaleString()}
          </p>
        </section>
      </main>
    </div>
  );
}

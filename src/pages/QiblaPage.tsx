import { useEffect, useState } from "react";
import pagesBg from "@/assets/images/pages.png";

type CityPreset = {
  name: string;
  lat: number;
  lng: number;
};

const CITY_PRESETS: CityPreset[] = [
  { name: "Karachi", lat: 24.8607, lng: 67.0011 },
  { name: "Lahore", lat: 31.5204, lng: 74.3587 },
  { name: "Islamabad", lat: 33.6844, lng: 73.0479 },
  { name: "Najaf", lat: 31.9964, lng: 44.3144 },
  { name: "Karbala", lat: 32.616, lng: 44.0249 },
  { name: "Qum", lat: 34.6416, lng: 50.8746 },
  { name: "Mashhad", lat: 36.2605, lng: 59.6168 },
  { name: "London", lat: 51.5072, lng: -0.1276 },
  { name: "New York", lat: 40.7128, lng: -74.006 },
  { name: "Toronto", lat: 43.6532, lng: -79.3832 },
];

const PRAYER_METHODS = [
  { id: 0, label: "Shia Ithna-Ashari (Qum)" },
  { id: 1, label: "Karachi (Univ. of Islamic Sciences)" },
  { id: 2, label: "ISNA (North America)" },
  { id: 3, label: "Muslim World League" },
  { id: 4, label: "Umm Al-Qura (Makkah)" },
];

const KAABA_LAT = 21.422487;
const KAABA_LNG = 39.826206;

function toRad(deg: number) {
  return (deg * Math.PI) / 180;
}

function toDeg(rad: number) {
  return (rad * 180) / Math.PI;
}

function computeQiblaBearing(lat: number, lng: number): number {
  const phi1 = toRad(lat);
  const phi2 = toRad(KAABA_LAT);
  const dLambda = toRad(KAABA_LNG - lng);
  const y = Math.sin(dLambda);
  const x =
    Math.cos(phi1) * Math.tan(phi2) - Math.sin(phi1) * Math.cos(dLambda);
  const brng = toDeg(Math.atan2(y, x));
  return (brng + 360) % 360;
}

function computeDistanceKm(lat: number, lng: number): number {
  const R = 6371;
  const dLat = toRad(KAABA_LAT - lat);
  const dLng = toRad(KAABA_LNG - lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat)) * Math.cos(toRad(KAABA_LAT)) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function cardinalLabel(deg: number): string {
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round(deg / 45) % 8];
}

type TimingsData = {
  timings: Record<string, string>;
  hijriDate: string;
  gregorianDate: string;
};

export function QiblaPage() {
  const [selectedCity, setSelectedCity] = useState<string>("Karachi");
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: 24.8607,
    lng: 67.0011,
  });
  const [method, setMethod] = useState<number>(0);
  const [qiblaBearing, setQiblaBearing] = useState<number>(() =>
    computeQiblaBearing(24.8607, 67.0011)
  );
  const [compassHeading, setCompassHeading] = useState<number | null>(null);
  const [sensorActive, setSensorActive] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [timingsData, setTimingsData] = useState<TimingsData | null>(null);
  const [loadingTimings, setLoadingTimings] = useState(true);

  // Fetch Qibla bearing + Prayer Timings from Aladhan API (with localStorage offline fallback)
  useEffect(() => {
    let mounted = true;
    const cacheKey = `prayer_timings_v1_${coords.lat}_${coords.lng}_${method}`;

    try {
      const cachedRaw = localStorage.getItem(cacheKey);
      if (cachedRaw) {
        setTimingsData(JSON.parse(cachedRaw) as TimingsData);
        setLoadingTimings(false);
      } else {
        setLoadingTimings(true);
      }
    } catch {
      setLoadingTimings(true);
    }

    const localBearing = computeQiblaBearing(coords.lat, coords.lng);
    setQiblaBearing(localBearing);

    Promise.all([
      fetch(`https://api.aladhan.com/v1/qibla/${coords.lat}/${coords.lng}`)
        .then((r) => r.json())
        .catch(() => null),
      fetch(
        `https://api.aladhan.com/v1/timings?latitude=${coords.lat}&longitude=${coords.lng}&method=${method}`
      )
        .then((r) => r.json())
        .catch(() => null),
    ]).then(([qJson, tJson]) => {
      if (!mounted) return;
      if (qJson?.code === 200 && typeof qJson.data?.direction === "number") {
        setQiblaBearing(qJson.data.direction);
      }
      if (tJson?.code === 200 && tJson.data?.timings) {
        const h = tJson.data.date?.hijri;
        const g = tJson.data.date?.gregorian;
        const fresh: TimingsData = {
          timings: tJson.data.timings,
          hijriDate: h
            ? `${h.day} ${h.month?.en ?? ""} ${h.year} AH`
            : "",
          gregorianDate: g?.date ?? "",
        };
        setTimingsData(fresh);
        try {
          localStorage.setItem(cacheKey, JSON.stringify(fresh));
        } catch {
          // ignore storage quota errors
        }
      }
      setLoadingTimings(false);
    });

    return () => {
      mounted = false;
    };
  }, [coords.lat, coords.lng, method]);

  // Listen to device compass orientation
  useEffect(() => {
    function handleOrientation(event: DeviceOrientationEvent) {
      const webkitHeading = (
        event as DeviceOrientationEvent & { webkitCompassHeading?: number }
      ).webkitCompassHeading;
      if (typeof webkitHeading === "number" && !Number.isNaN(webkitHeading)) {
        setCompassHeading(webkitHeading);
        setSensorActive(true);
      } else if (typeof event.alpha === "number") {
        setCompassHeading((360 - event.alpha) % 360);
        setSensorActive(true);
      }
    }

    window.addEventListener("deviceorientationabsolute", handleOrientation, true);
    window.addEventListener("deviceorientation", handleOrientation, true);
    return () => {
      window.removeEventListener(
        "deviceorientationabsolute",
        handleOrientation,
        true
      );
      window.removeEventListener("deviceorientation", handleOrientation, true);
    };
  }, []);

  async function handleEnableCompass() {
    const devOrient = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<"granted" | "denied">;
    };
    if (typeof devOrient?.requestPermission === "function") {
      try {
        const res = await devOrient.requestPermission();
        if (res === "granted") {
          setSensorActive(true);
        } else {
          setLocationError("Compass permission was denied.");
        }
      } catch {
        setLocationError("Compass sensor unavailable on this device.");
      }
    } else {
      setSensorActive(true);
    }
  }

  function handleUseGPS() {
    setLocationError(null);
    if (!navigator.geolocation) {
      setLocationError("Geolocation is not supported in this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setSelectedCity("My GPS Location");
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(4)),
          lng: Number(pos.coords.longitude.toFixed(4)),
        });
      },
      () => {
        setLocationError(
          "Could not access GPS location. Please choose a city below."
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function handleCitySelect(name: string) {
    const city = CITY_PRESETS.find((c) => c.name === name);
    if (!city) return;
    setLocationError(null);
    setSelectedCity(city.name);
    setCoords({ lat: city.lat, lng: city.lng });
  }

  const dialRotation = compassHeading !== null ? -compassHeading : 0;
  const pointerRotation =
    compassHeading !== null
      ? (qiblaBearing - compassHeading + 360) % 360
      : qiblaBearing;
  const distanceKm = computeDistanceKm(coords.lat, coords.lng);

  const displayPrayers = [
    { key: "Imsak", label: "Imsak" },
    { key: "Fajr", label: "Fajr" },
    { key: "Sunrise", label: "Sunrise" },
    { key: "Dhuhr", label: "Dhuhr" },
    { key: "Asr", label: "Asr" },
    { key: "Sunset", label: "Sunset" },
    { key: "Maghrib", label: "Maghrib" },
    { key: "Isha", label: "Isha" },
    { key: "Midnight", label: "Midnight" },
  ];

  return (
    <div className="home-container">
      <img src={pagesBg} alt="" className="home-bg-image" />
      <main className="home-safe-area">
        <header className="top-header">
          <div className="top-header-badge">
            <span className="top-header-badge-text">Qibla & Namaz</span>
          </div>
          <h1 className="top-header-title" dir="rtl">
            القبلة والمواقيت
          </h1>
          <p className="top-header-subtitle">
            {timingsData?.hijriDate
              ? `${selectedCity} · ${timingsData.hijriDate}`
              : `${selectedCity} · Qibla Compass & Shia Prayer Times`}
          </p>
        </header>

        <section className="glass-panel" aria-label="Location selector">
          <div className="qibla-location-controls">
            <button
              type="button"
              onClick={handleUseGPS}
              className="audio-button"
            >
              Use My GPS Location
            </button>
            <select
              aria-label="Select city"
              value={selectedCity}
              onChange={(e) => handleCitySelect(e.target.value)}
              className="glass-select"
            >
              {selectedCity === "My GPS Location" && (
                <option value="My GPS Location">My GPS Location</option>
              )}
              {CITY_PRESETS.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          {locationError && <p className="audio-error-text">{locationError}</p>}
        </section>

        <section className="glass-panel qibla-compass-card" aria-label="Qibla Compass">
          <div className="compass-wrapper">
            <svg
              viewBox="0 0 260 260"
              className="compass-svg"
              role="img"
              aria-label={`Qibla direction ${qiblaBearing.toFixed(1)} degrees`}
            >
              <circle
                cx="130"
                cy="130"
                r="116"
                fill="rgba(8, 20, 58, 0.72)"
                stroke="rgba(255,255,255,0.28)"
                strokeWidth="2"
              />
              <circle
                cx="130"
                cy="130"
                r="92"
                fill="none"
                stroke="rgba(255,255,255,0.12)"
                strokeDasharray="4 6"
              />
              <g transform={`rotate(${dialRotation} 130 130)`}>
                <text
                  x="130"
                  y="32"
                  textAnchor="middle"
                  fill="#fbbf24"
                  fontSize="15"
                  fontWeight="700"
                >
                  N
                </text>
                <text
                  x="228"
                  y="135"
                  textAnchor="middle"
                  fill="#dde6ff"
                  fontSize="14"
                  fontWeight="600"
                >
                  E
                </text>
                <text
                  x="130"
                  y="238"
                  textAnchor="middle"
                  fill="#dde6ff"
                  fontSize="14"
                  fontWeight="600"
                >
                  S
                </text>
                <text
                  x="32"
                  y="135"
                  textAnchor="middle"
                  fill="#dde6ff"
                  fontSize="14"
                  fontWeight="600"
                >
                  W
                </text>
              </g>

              <g transform={`rotate(${pointerRotation} 130 130)`}>
                <polygon
                  points="130,36 140,126 130,114 120,126"
                  fill="#fbbf24"
                />
                <polygon
                  points="130,214 137,134 130,142 123,134"
                  fill="rgba(255,255,255,0.35)"
                />
                <rect
                  x="122"
                  y="54"
                  width="16"
                  height="16"
                  rx="2"
                  fill="#111827"
                  stroke="#fbbf24"
                  strokeWidth="1.5"
                />
              </g>
              <circle cx="130" cy="130" r="7" fill="#ffffff" />
            </svg>
          </div>

          <div className="qibla-metrics">
            <p className="qibla-degree">
              {qiblaBearing.toFixed(1)}° {cardinalLabel(qiblaBearing)} from North
            </p>
            <p className="audio-status-meta">
              Distance to Kaaba: {distanceKm.toLocaleString()} km
              {sensorActive && compassHeading !== null
                ? ` · Live Heading: ${Math.round(compassHeading)}°`
                : ""}
            </p>
            {!sensorActive && (
              <button
                type="button"
                onClick={handleEnableCompass}
                className="surah-nav-btn"
              >
                Enable Live Phone Compass
              </button>
            )}
          </div>
        </section>

        <section className="glass-panel" aria-label="Prayer Times">
          <div className="prayer-header-row">
            <h2 className="section-heading">Prayer Times</h2>
            <select
              aria-label="Calculation Method"
              value={method}
              onChange={(e) => setMethod(Number(e.target.value))}
              className="glass-select"
            >
              {PRAYER_METHODS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          {loadingTimings && <p className="status-text">Loading prayer times…</p>}

          {timingsData && (
            <div className="prayer-grid">
              {displayPrayers.map((p) => (
                <div key={p.key} className="prayer-cell">
                  <span className="prayer-name">{p.label}</span>
                  <span className="prayer-time">
                    {timingsData.timings[p.key] ?? "--:--"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

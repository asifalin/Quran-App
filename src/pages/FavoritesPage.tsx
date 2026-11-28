import { useNavigate } from "react-router-dom";
import pagesBg from "@/assets/images/pages.png";
import { useAppSettings } from "@/context/AppSettingsContext";
import { SURAH_LIST } from "@/data/surah-list";
import { useScrollMemory } from "@/utils/scrollRestore";

export function FavoritesPage() {
  const navigate = useNavigate();
  useScrollMemory("favorites", true);
  const {
    settings,
    toggleFavoriteSurah,
    toggleFavoriteDua,
    toggleFavoriteAyah,
  } = useAppSettings();

  const totalFavorites =
    settings.favoriteSurahs.length +
    settings.favoriteDuas.length +
    settings.favoriteAyahs.length;

  return (
    <div className="home-container">
      <img src={pagesBg} alt="" className="home-bg-image" />
      <main className="home-safe-area">
        <header className="top-header">
          <div className="top-header-badge">
            <span className="top-header-badge-text">
              Saved Collection ({totalFavorites})
            </span>
          </div>
          <h1 className="top-header-title" dir="rtl">
            المفضلة · پسندیدہ
          </h1>
          <p className="top-header-subtitle">
            Your Favorite Surahs, Duas, Ziyarat, Munajat & Bookmarked Ayahs
          </p>
        </header>

        <div className="favorites-sections">
          <section className="glass-panel settings-group">
            <h2 className="section-heading">
              Favorite Surahs ({settings.favoriteSurahs.length})
            </h2>
            {settings.favoriteSurahs.length === 0 ? (
              <p className="status-text">
                No favorite Surahs yet. Tap ♥ on any Surah card to save it here.
              </p>
            ) : (
              <div className="fav-list">
                {settings.favoriteSurahs.map((surahId) => {
                  const s = SURAH_LIST.find((item) => item.id === surahId);
                  if (!s) return null;
                  return (
                    <div key={s.id} className="fav-item-row">
                      <button
                        type="button"
                        className="fav-item-open"
                        onClick={() => navigate(`/reader?id=${s.id}`)}
                      >
                        <span className="fav-item-ar" dir="rtl">
                          {s.arabic}
                        </span>
                        <span className="fav-item-en">
                          {s.id}. {s.english}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="card-fav-btn active"
                        onClick={() => toggleFavoriteSurah(s.id)}
                        aria-label="Remove Surah from Favorites"
                      >
                        ♥
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="glass-panel settings-group">
            <h2 className="section-heading">
              Favorite Duas, Ziyarat & Munajat ({settings.favoriteDuas.length})
            </h2>
            {settings.favoriteDuas.length === 0 ? (
              <p className="status-text">
                No favorite Duas or Ziyarat yet. Tap ♥ on any Dua to save it.
              </p>
            ) : (
              <div className="fav-list">
                {settings.favoriteDuas.map((d) => (
                  <div key={d.id} className="fav-item-row">
                    <button
                      type="button"
                      className="fav-item-open"
                      onClick={() =>
                        navigate(`/dua?id=${encodeURIComponent(d.id)}`)
                      }
                    >
                      {d.arabic && (
                        <span className="fav-item-ar" dir="rtl">
                          {d.arabic}
                        </span>
                      )}
                      <span className="fav-item-en">{d.title}</span>
                    </button>
                    <button
                      type="button"
                      className="card-fav-btn active"
                      onClick={() => toggleFavoriteDua(d)}
                      aria-label="Remove Dua from Favorites"
                    >
                      ♥
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="glass-panel settings-group">
            <h2 className="section-heading">
              Bookmarked Ayahs ({settings.favoriteAyahs.length})
            </h2>
            {settings.favoriteAyahs.length === 0 ? (
              <p className="status-text">
                No bookmarked Ayahs yet. Tap ♥ next to any Ayah in the reader.
              </p>
            ) : (
              <div className="fav-list">
                {settings.favoriteAyahs.map((a) => (
                  <div
                    key={`${a.surahId}-${a.ayahNumber}`}
                    className="fav-item-row"
                  >
                    <button
                      type="button"
                      className="fav-item-open"
                      onClick={() => navigate(`/reader?id=${a.surahId}`)}
                    >
                      <span className="fav-item-en">
                        {a.surahName} · Ayah {a.ayahNumber}
                      </span>
                      <span className="fav-ayah-snippet" dir="rtl">
                        {a.text}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="card-fav-btn active"
                      onClick={() => toggleFavoriteAyah(a)}
                      aria-label="Remove Ayah bookmark"
                    >
                      ♥
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

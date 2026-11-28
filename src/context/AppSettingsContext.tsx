import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export type ArabicFontOption =
  | "Scheherazade New"
  | "Amiri"
  | "AlMushaf"
  | "AlMajeed"
  | "Noto Naskh Arabic";

export type FavoriteDuaItem = {
  id: string;
  title: string;
  arabic?: string;
};

export type FavoriteAyahItem = {
  surahId: number;
  surahName: string;
  ayahNumber: number;
  text: string;
};

export type AppSettings = {
  arabicFontSize: number;
  translationFontSize: number;
  arabicFontFamily: ArabicFontOption;
  defaultTranslation: "none" | "en" | "ur";
  showTransliteration: boolean;
  selectedReciter: string;
  favoriteSurahs: number[];
  favoriteDuas: FavoriteDuaItem[];
  favoriteAyahs: FavoriteAyahItem[];
};

const DEFAULT_SETTINGS: AppSettings = {
  arabicFontSize: 30,
  translationFontSize: 19,
  arabicFontFamily: "Scheherazade New",
  defaultTranslation: "none",
  showTransliteration: false,
  selectedReciter: "alafasy",
  favoriteSurahs: [],
  favoriteDuas: [],
  favoriteAyahs: [],
};

const LEGACY_STORAGE_KEY = "quran_kareem_app_settings_v1";
const STORAGE_KEY = "quran_kareem_app_settings_v2";

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacyRaw) {
        const legacyParsed = JSON.parse(legacyRaw) as Partial<AppSettings>;
        return {
          ...DEFAULT_SETTINGS,
          ...legacyParsed,
          showTransliteration: false,
          favoriteSurahs: Array.isArray(legacyParsed.favoriteSurahs)
            ? legacyParsed.favoriteSurahs
            : [],
          favoriteDuas: Array.isArray(legacyParsed.favoriteDuas)
            ? legacyParsed.favoriteDuas
            : [],
          favoriteAyahs: Array.isArray(legacyParsed.favoriteAyahs)
            ? legacyParsed.favoriteAyahs
            : [],
        };
      }
      return DEFAULT_SETTINGS;
    }
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      favoriteSurahs: Array.isArray(parsed.favoriteSurahs)
        ? parsed.favoriteSurahs
        : [],
      favoriteDuas: Array.isArray(parsed.favoriteDuas)
        ? parsed.favoriteDuas
        : [],
      favoriteAyahs: Array.isArray(parsed.favoriteAyahs)
        ? parsed.favoriteAyahs
        : [],
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

type SettingsContextValue = {
  settings: AppSettings;
  updateSettings: (partial: Partial<AppSettings>) => void;
  resetDisplaySettings: () => void;
  toggleFavoriteSurah: (id: number) => void;
  isSurahFavorite: (id: number) => boolean;
  toggleFavoriteDua: (item: FavoriteDuaItem) => void;
  isDuaFavorite: (id: string) => boolean;
  toggleFavoriteAyah: (item: FavoriteAyahItem) => void;
  isAyahFavorite: (surahId: number, ayahNumber: number) => boolean;
};

const AppSettingsContext = createContext<SettingsContextValue | null>(null);

export function AppSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(loadSettings);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }

    const root = document.documentElement.style;
    root.setProperty("--arabic-font-size", `${settings.arabicFontSize}px`);
    root.setProperty(
      "--arabic-line-height",
      `${Math.round(settings.arabicFontSize * 1.95)}px`
    );
    root.setProperty(
      "--translation-font-size",
      `${settings.translationFontSize}px`
    );
    root.setProperty(
      "--translation-line-height",
      `${Math.round(settings.translationFontSize * 1.5)}px`
    );
    root.setProperty(
      "--verse-arabic-font",
      `'${settings.arabicFontFamily}', 'Amiri', 'Scheherazade New', serif`
    );
  }, [settings]);

  function updateSettings(partial: Partial<AppSettings>) {
    setSettings((prev) => ({ ...prev, ...partial }));
  }

  function resetDisplaySettings() {
    setSettings((prev) => ({
      ...prev,
      arabicFontSize: DEFAULT_SETTINGS.arabicFontSize,
      translationFontSize: DEFAULT_SETTINGS.translationFontSize,
      arabicFontFamily: DEFAULT_SETTINGS.arabicFontFamily,
      defaultTranslation: DEFAULT_SETTINGS.defaultTranslation,
      showTransliteration: DEFAULT_SETTINGS.showTransliteration,
    }));
  }

  function toggleFavoriteSurah(id: number) {
    setSettings((prev) => {
      const exists = prev.favoriteSurahs.includes(id);
      return {
        ...prev,
        favoriteSurahs: exists
          ? prev.favoriteSurahs.filter((s) => s !== id)
          : [...prev.favoriteSurahs, id],
      };
    });
  }

  function isSurahFavorite(id: number) {
    return settings.favoriteSurahs.includes(id);
  }

  function toggleFavoriteDua(item: FavoriteDuaItem) {
    setSettings((prev) => {
      const exists = prev.favoriteDuas.some((d) => d.id === item.id);
      return {
        ...prev,
        favoriteDuas: exists
          ? prev.favoriteDuas.filter((d) => d.id !== item.id)
          : [item, ...prev.favoriteDuas],
      };
    });
  }

  function isDuaFavorite(id: string) {
    return settings.favoriteDuas.some((d) => d.id === id);
  }

  function toggleFavoriteAyah(item: FavoriteAyahItem) {
    setSettings((prev) => {
      const exists = prev.favoriteAyahs.some(
        (a) => a.surahId === item.surahId && a.ayahNumber === item.ayahNumber
      );
      return {
        ...prev,
        favoriteAyahs: exists
          ? prev.favoriteAyahs.filter(
              (a) =>
                !(
                  a.surahId === item.surahId &&
                  a.ayahNumber === item.ayahNumber
                )
            )
          : [item, ...prev.favoriteAyahs],
      };
    });
  }

  function isAyahFavorite(surahId: number, ayahNumber: number) {
    return settings.favoriteAyahs.some(
      (a) => a.surahId === surahId && a.ayahNumber === ayahNumber
    );
  }

  return (
    <AppSettingsContext.Provider
      value={{
        settings,
        updateSettings,
        resetDisplaySettings,
        toggleFavoriteSurah,
        isSurahFavorite,
        toggleFavoriteDua,
        isDuaFavorite,
        toggleFavoriteAyah,
        isAyahFavorite,
      }}
    >
      {children}
    </AppSettingsContext.Provider>
  );
}

export function useAppSettings() {
  const ctx = useContext(AppSettingsContext);
  if (!ctx) {
    throw new Error("useAppSettings must be used inside AppSettingsProvider");
  }
  return ctx;
}

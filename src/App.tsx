import { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { MainPortalPage } from "@/pages/MainPortalPage";
import { HomePage } from "@/pages/HomePage";
import { ReaderPage } from "@/pages/ReaderPage";
import { DuasPage } from "@/pages/DuasPage";
import { DuaReaderPage } from "@/pages/DuaReaderPage";
import { NahjPage } from "@/pages/NahjPage";
import { ShiaBooksPage } from "@/pages/ShiaBooksPage";
import { MasailPage } from "@/pages/MasailPage";
import { QiblaPage } from "@/pages/QiblaPage";
import { CalendarPage } from "@/pages/CalendarPage";
import { TasbihPage } from "@/pages/TasbihPage";
import { FavoritesPage } from "@/pages/FavoritesPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { BottomNav } from "@/components/BottomNav";
import { AppSettingsProvider } from "@/context/AppSettingsContext";
import {
  getOfflineTextSyncCount,
  prefetchAllOfflineTextData,
} from "@/utils/offlineCache";

export default function App() {
  useEffect(() => {
    if (!navigator.onLine) return;
    const timer = window.setTimeout(async () => {
      const count = await getOfflineTextSyncCount();
      if (count < 114) {
        await prefetchAllOfflineTextData();
      }
    }, 1500);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <AppSettingsProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<MainPortalPage />} />
          <Route path="/quran" element={<HomePage />} />
          <Route path="/reader" element={<ReaderPage />} />
          <Route path="/duas" element={<DuasPage />} />
          <Route path="/dua" element={<DuaReaderPage />} />
          <Route path="/nahj" element={<NahjPage />} />
          <Route path="/books" element={<ShiaBooksPage />} />
          <Route path="/masail" element={<MasailPage />} />
          <Route path="/qibla" element={<QiblaPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/tasbih" element={<TasbihPage />} />
          <Route path="/favorites" element={<FavoritesPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <BottomNav />
      </BrowserRouter>
    </AppSettingsProvider>
  );
}

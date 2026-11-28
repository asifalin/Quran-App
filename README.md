# Quran Kareem (Web)

A React + Vite web application migrated from `asifalin/Quran-App` (originally built with Expo / React Native).

## Features

- **114 Surahs Directory**: Browse all 114 Surahs with Arabic calligraphy and English transliterated names.
- **Surah Reader**: Read full Arabic text (`api.alquran.cloud/v1/surah/{id}`) with custom Quranic typography (`Al-Majeed`, `Al-Mushaf`, `Gulzar`, `Noto Nastaliq Urdu`).
- **Translations**: Toggle between Arabic only, English (`en.asad`), and Urdu (`ur.junagarhi`).
- **Audio Recitation**: Play and pause Mishary Alafasy recitation (`ar.alafasy`) via HTML5 audio.

## Development

```bash
npm install
npm run dev
```

Runs the Vite dev server on `http://0.0.0.0:3000`.

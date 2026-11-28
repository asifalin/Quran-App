export type ReciterOption = {
  id: string;
  name: string;
  urduName: string;
  style?: string;
  baseUrl: string;
};

export const QURAN_RECITERS: ReciterOption[] = [
  {
    id: "alafasy",
    name: "Mishary Rashid Al-Afasy",
    urduName: "قاری مشاری راشد العفاسی",
    baseUrl: "https://verses.quran.com/Alafasy/mp3/",
  },
  {
    id: "abdulbaset_murattal",
    name: "Abdul Basit Abdul Samad",
    urduName: "قاری عبدالباسط عبدالصمد",
    style: "Murattal",
    baseUrl: "https://verses.quran.com/AbdulBaset/Murattal/mp3/",
  },
  {
    id: "abdulbaset_mujawwad",
    name: "Abdul Basit Abdul Samad",
    urduName: "قاری عبدالباسط عبدالصمد",
    style: "Mujawwad",
    baseUrl: "https://verses.quran.com/AbdulBaset/Mujawwad/mp3/",
  },
  {
    id: "minshawi_murattal",
    name: "Mohamed Siddiq Al-Minshawi",
    urduName: "قاری محمد صدیق المنشاوی",
    style: "Murattal",
    baseUrl: "https://verses.quran.com/Minshawi/Murattal/mp3/",
  },
  {
    id: "minshawi_mujawwad",
    name: "Mohamed Siddiq Al-Minshawi",
    urduName: "قاری محمد صدیق المنشاوی",
    style: "Mujawwad",
    baseUrl: "https://verses.quran.com/Minshawi/Mujawwad/mp3/",
  },
  {
    id: "parhizgar",
    name: "Shahriar Parhizgar",
    urduName: "قاری شہریار پرہیزگار",
    baseUrl: "https://everyayah.com/data/Parhizgar_48kbps/",
  },
  {
    id: "husary",
    name: "Mahmoud Khalil Al-Husary",
    urduName: "قاری محمود خلیل الحصری",
    baseUrl: "https://mirrors.quranicaudio.com/everyayah/Husary_64kbps/",
  },
  {
    id: "husary_muallim",
    name: "Mahmoud Khalil Al-Husary",
    urduName: "قاری محمود خلیل الحصری",
    style: "Muallim",
    baseUrl: "https://mirrors.quranicaudio.com/everyayah/Husary_Muallim_128kbps/",
  },
  {
    id: "sudais",
    name: "Abdur-Rahman As-Sudais",
    urduName: "قاری عبدالرحمٰن السدیس",
    baseUrl: "https://verses.quran.com/Sudais/mp3/",
  },
  {
    id: "shuraym",
    name: "Saud Ash-Shuraym",
    urduName: "قاری سعود الشریم",
    baseUrl: "https://verses.quran.com/Shuraym/mp3/",
  },
  {
    id: "ghamdi",
    name: "Saad Al-Ghamdi",
    urduName: "قاری سعد الغامدی",
    baseUrl: "https://everyayah.com/data/Ghamadi_40kbps/",
  },
  {
    id: "maher",
    name: "Maher Al-Muaiqly",
    urduName: "قاری ماہر المعیقلی",
    baseUrl: "https://everyayah.com/data/MaherAlMuaiqly128kbps/",
  },
  {
    id: "dosari",
    name: "Yasser Al-Dosari",
    urduName: "قاری یاسر الدوسری",
    baseUrl: "https://everyayah.com/data/Yasser_Ad-Dussary_128kbps/",
  },
  {
    id: "qatami",
    name: "Nasser Al-Qatami",
    urduName: "قاری ناصر القطامی",
    baseUrl: "https://everyayah.com/data/Nasser_Alqatami_128kbps/",
  },
  {
    id: "shatri",
    name: "Abu Bakr Al-Shatri",
    urduName: "قاری ابوبکر الشاطری",
    baseUrl: "https://verses.quran.com/Shatri/mp3/",
  },
  {
    id: "rifai",
    name: "Hani Ar-Rifai",
    urduName: "قاری ہانی الرفاعی",
    baseUrl: "https://verses.quran.com/Rifai/mp3/",
  },
  {
    id: "hudhaify",
    name: "Ali Al-Hudhaify",
    urduName: "قاری علی الحذیفی",
    baseUrl: "https://everyayah.com/data/Hudhaify_128kbps/",
  },
  {
    id: "ajamy",
    name: "Ahmed Ibn Ali Al-Ajamy",
    urduName: "قاری احمد بن علی العجمی",
    baseUrl: "https://everyayah.com/data/Ahmed_ibn_Ali_al-Ajamy_128kbps_ketaballah.net/",
  },
  {
    id: "tablawi",
    name: "Mohamed Al-Tablawi",
    urduName: "قاری محمد الطبلاوی",
    baseUrl: "https://mirrors.quranicaudio.com/everyayah/Mohammad_al_Tablaway_128kbps/",
  },
  {
    id: "basfar",
    name: "Abdullah Basfar",
    urduName: "قاری عبداللہ بصفر",
    baseUrl: "https://everyayah.com/data/Abdullah_Basfar_192kbps/",
  },
  {
    id: "muhsin",
    name: "Abdul Muhsin Al-Qasim",
    urduName: "قاری عبدالمحسن القاسم",
    baseUrl: "https://everyayah.com/data/Muhsin_Al_Qasim_192kbps/",
  },
  {
    id: "ayyoub",
    name: "Muhammad Ayyoub",
    urduName: "قاری محمد ایوب",
    baseUrl: "https://everyayah.com/data/Muhammad_Ayyoub_128kbps/",
  },
  {
    id: "jibreel",
    name: "Muhammad Jibreel",
    urduName: "قاری محمد جبریل",
    baseUrl: "https://everyayah.com/data/Muhammad_Jibreel_128kbps/",
  },
  {
    id: "mustafa",
    name: "Mustafa Ismail",
    urduName: "قاری مصطفیٰ اسماعیل",
    baseUrl: "https://everyayah.com/data/Mustafa_Ismail_48kbps/",
  },
  {
    id: "banna",
    name: "Mahmoud Ali Al-Banna",
    urduName: "قاری محمود علی البنا",
    baseUrl: "https://everyayah.com/data/mahmoud_ali_al_banna_32kbps/",
  },
  {
    id: "alijaber",
    name: "Ali Jaber",
    urduName: "قاری علی جابر",
    baseUrl: "https://everyayah.com/data/Ali_Jaber_64kbps/",
  },
];

export function getReciterById(id?: string): ReciterOption {
  return (
    QURAN_RECITERS.find((r) => r.id === id) ?? QURAN_RECITERS[0]
  );
}

export function formatReciterLabel(r: ReciterOption): string {
  const styleSuffix = r.style ? ` (${r.style})` : "";
  return `${r.urduName}${r.style ? ` (${r.style === "Murattal" ? "مرتل" : r.style === "Mujawwad" ? "مجود" : "معلم"})` : ""} — ${r.name}${styleSuffix}`;
}

export function resolveAyahAudioUrl(
  rawUrl: string | undefined,
  reciterId: string,
  surahId?: number,
  verseFileIndex?: number,
  isBismillah?: boolean
): string | undefined {
  const reciter = getReciterById(reciterId);

  if (isBismillah) {
    return `${reciter.baseUrl}001001.mp3`;
  }

  if (rawUrl) {
    const match = rawUrl.match(/(\d{6}\.mp3)(?:[?#].*)?$/i);
    if (match) {
      return `${reciter.baseUrl}${match[1]}`;
    }
  }

  if (surahId && verseFileIndex) {
    const s = String(surahId).padStart(3, "0");
    const v = String(verseFileIndex).padStart(3, "0");
    return `${reciter.baseUrl}${s}${v}.mp3`;
  }

  return rawUrl;
}

import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import pagesBg from "@/assets/images/pages.png";
import { useAppSettings } from "@/context/AppSettingsContext";
import { getZikrUrduTitle } from "@/data/zikrUrduTitles";
import { useScrollMemory, useSmartBack } from "@/utils/scrollRestore";

type ZikrCategory =
  | "all"
  | "dua"
  | "ziyarat"
  | "taqibaat"
  | "amaal"
  | "months"
  | "namaz"
  | "munajat"
  | "sahifa";

type FeaturedItem = {
  id: string;
  title: string;
  arabic: string;
  subtitle: string;
  category: "dua" | "ziyarat" | "amaal" | "munajat";
};

type SectionEntry = {
  id: string;
  title: string;
  urduTitle?: string;
  arabic?: string;
  subtitle?: string;
  to?: string;
};

type ZikrIndexEntry = {
  id: string;
  title: string;
};

const CATEGORY_META: Record<
  ZikrCategory,
  { badge: string; titleUr: string; subtitle: string }
> = {
  all: {
    badge: "Duas & Ziyarat",
    titleUr: "دعائیں اور زیارات",
    subtitle:
      "All Shia Duas, Ziyarat, Munajat, Sahifa Sajjadiya & Amaal — Arabic, Urdu, English & Audio",
  },
  dua: {
    badge: "Shia Duas",
    titleUr: "دعائیں",
    subtitle: "Kumayl, Tawassul, Faraj, Nudba, Jawshan Kabir, Ahad & more",
  },
  ziyarat: {
    badge: "Ziyarat",
    titleUr: "زیاراتِ معصومینؑ",
    subtitle:
      "Ashura, Warith, Aminullah, Arbaeen, Jamia Kabira & all 14 Masumeen shrines",
  },
  taqibaat: {
    badge: "Taqibaat-e-Namaz",
    titleUr: "تعقیباتِ نماز",
    subtitle:
      "Post-prayer supplications after Fajr, Zuhr, Asr, Maghrib & Isha",
  },
  amaal: {
    badge: "Daily Amaal",
    titleUr: "روزانہ کے اعمال، دعائیں و احادیث",
    subtitle:
      "Hadith al-Kisa, Daily Duas, Sahifa Sajjadiya, Wazaif & Hadith Books",
  },
  months: {
    badge: "Monthly Amaal",
    titleUr: "ماہانہ اعمال (۱۲ اسلامی مہینے)",
    subtitle:
      "Complete Amaal, Duas & Ziyarat for all 12 Hijri months (Muharram to Dhul-Hijjah)",
  },
  namaz: {
    badge: "Mustahab Namazen",
    titleUr: "مستحب نمازیں (نماز)",
    subtitle:
      "Namaz-e-Shab, Jafar Tayyar, Ghufayla, Wahshat, Masumeen & Nafilah",
  },
  munajat: {
    badge: "Munajat",
    titleUr: "مناجات",
    subtitle:
      "15 Munajat-e-Khamsata Ashar, Munajat Shabaniyah, Munajat Manzoom & Imam Ali (a.s.)",
  },
  sahifa: {
    badge: "Sahifa Sajjadiya",
    titleUr: "صحیفۂ سجادیہ",
    subtitle: "54 Sacred Supplications of Imam Zayn al-Abidin (a.s.)",
  },
};

const FEATURED_SHIA_LIBRARY: FeaturedItem[] = [
  // Core Shia Duas
  {
    id: "E31",
    title: "Dua Kumayl",
    arabic: "دعاء كميل",
    subtitle: "Thursday night supplication taught by Imam Ali (a.s.)",
    category: "dua",
  },
  {
    id: "E24",
    title: "Dua Tawassul",
    arabic: "دعاء التوسل",
    subtitle: "Seeking intercession through the 14 Masumeen (a.s.)",
    category: "dua",
  },
  {
    id: "E19",
    title: "Dua Faraj (Allahumma Kun)",
    arabic: "دعاء الفرج",
    subtitle:
      "Prayer for the safety and reappearance of Imam al-Mahdi (a.t.f.s.)",
    category: "dua",
  },
  {
    id: "E20",
    title: "Dua Faraj (Ilahi Azumal Bala)",
    arabic: "إلهي عظم البلاء",
    subtitle: "Supplication for relief from hardship and grief",
    category: "dua",
  },
  {
    id: "E18",
    title: "Dua Ahad",
    arabic: "دعاء العهد",
    subtitle:
      "Covenant of allegiance with Imam al-Mahdi (a.t.f.s.) after Fajr",
    category: "dua",
  },
  {
    id: "E34",
    title: "Dua Nudba",
    arabic: "دعاء الندبة",
    subtitle:
      "Friday morning supplication of longing for Imam al-Mahdi (a.t.f.s.)",
    category: "dua",
  },
  {
    id: "E29",
    title: "Dua Jawshan Kabir",
    arabic: "دعاء الجوشن الكبير",
    subtitle: "1,000 Beautiful Names of Allah",
    category: "dua",
  },
  {
    id: "E30",
    title: "Dua Jawshan Saghir",
    arabic: "دعاء الجوشن الصغير",
    subtitle: "Supplication of protection taught by Imam Musa al-Kadhim (a.s.)",
    category: "dua",
  },
  {
    id: "E11",
    title: "Dua Yastasheer",
    arabic: "دعاء يستشير",
    subtitle: "Great supplication taught by the Holy Prophet (s.a.w.a.)",
    category: "dua",
  },
  {
    id: "E27",
    title: "Dua Mashlool",
    arabic: "دعاء المشلول",
    subtitle: "Supplication of the Youth taught by Imam Ali (a.s.)",
    category: "dua",
  },
  {
    id: "E28",
    title: "Dua Mujeer",
    arabic: "دعاء المجير",
    subtitle: "Supplication for seeking refuge and forgiveness",
    category: "dua",
  },
  {
    id: "E35",
    title: "Dua Sabah",
    arabic: "دعاء الصباح",
    subtitle: "Morning supplication of Amir al-Mu'minin Imam Ali (a.s.)",
    category: "dua",
  },
  {
    id: "E26",
    title: "Dua Simat",
    arabic: "دعاء السمات",
    subtitle: "Recited during the final hours of Friday",
    category: "dua",
  },
  {
    id: "E33",
    title: "Dua Noor (Great & Small)",
    arabic: "دعاء النور",
    subtitle: "Supplication of Light narrated from Lady Fatimah al-Zahra (s.a.)",
    category: "dua",
  },
  {
    id: "AA10",
    title: "Dua Iftitah",
    arabic: "دعاء الافتتاح",
    subtitle: "Nightly Ramadan supplication taught by Imam al-Mahdi (a.t.f.s.)",
    category: "dua",
  },
  {
    id: "AA12",
    title: "Dua Abu Hamza al-Thumali",
    arabic: "دعاء أبي حمزة الثمالي",
    subtitle: "Pre-dawn Ramadan supplication of Imam Zayn al-Abidin (a.s.)",
    category: "dua",
  },
  {
    id: "AC12",
    title: "Dua Imam Husayn on Arafah",
    arabic: "دعاء الإمام الحسين يوم عرفة",
    subtitle: "Glorious supplication of Imam Husayn (a.s.) on 9th Dhul-Hijjah",
    category: "dua",
  },
  {
    id: "A3",
    title: "Dua Khatm al-Quran",
    arabic: "دعاء ختم القرآن",
    subtitle: "Supplication upon completing recitation of the Holy Quran",
    category: "dua",
  },
  {
    id: "E4",
    title: "Dua Adeela",
    arabic: "دعاء العديلة",
    subtitle: "Supplication for steadfastness in faith and Wilayah",
    category: "dua",
  },
  {
    id: "E8",
    title: "Dua Alqama",
    arabic: "دعاء علقمة",
    subtitle: "Recited immediately after Ziyarat Ashura",
    category: "dua",
  },
  {
    id: "E10",
    title: "Dua Asharat",
    arabic: "دعاء العشرات",
    subtitle: "Recommended morning and evening supplication",
    category: "dua",
  },
  {
    id: "E15",
    title: "Dua Hazeen",
    arabic: "دعاء الحزين",
    subtitle: "Supplication of Imam Zayn al-Abidin (a.s.)",
    category: "dua",
  },
  {
    id: "E21",
    title: "Dua Ghariq",
    arabic: "دعاء الغريق",
    subtitle: "Ya Allahu Ya Rahmanu Ya Rahim Ya Muqallib al-Qulub",
    category: "dua",
  },
  {
    id: "E1",
    title: "Dua Istighatha (Imam al-Mahdi)",
    arabic: "دعاء الاستغاثة",
    subtitle: "Seeking assistance through Imam al-Mahdi (a.t.f.s.)",
    category: "dua",
  },
  {
    id: "E6",
    title: "Dua Imam al-Mahdi (Ta'ah)",
    arabic: "اللهم ارزقنا توفيق الطاعة",
    subtitle: "Seeking obedience, sincere intention & guidance",
    category: "dua",
  },
  {
    id: "E12",
    title: "Dua Imam al-Mahdi (Waliyyika)",
    arabic: "اللهم ادفع عن وليك",
    subtitle: "Supplication for the protection of Imam al-Zaman (a.t.f.s.)",
    category: "dua",
  },
  {
    id: "E9",
    title: "Dua Amaan",
    arabic: "دعاء الأمان",
    subtitle: "Supplication for safety, peace and refuge with Allah",
    category: "dua",
  },
  {
    id: "AA11",
    title: "Dua Baha (Ramadan Suhoor)",
    arabic: "دعاء البهاء",
    subtitle: "Glorious dawn supplication taught by Imam al-Baqir (a.s.)",
    category: "dua",
  },

  // Ziyarat
  {
    id: "G4",
    title: "Ziyarat Ashura",
    arabic: "زيارة عاشوراء",
    subtitle: "Salutation to Imam Husayn (a.s.) in Karbala",
    category: "ziyarat",
  },
  {
    id: "AG14",
    title: "Ziyarat Warith",
    arabic: "زيارة وارث",
    subtitle: "Ziyarat of Imam Husayn (a.s.) — Inheritor of the Prophets",
    category: "ziyarat",
  },
  {
    id: "G1",
    title: "Ziyarat Aal-e-Yasin",
    arabic: "زيارة آل يس",
    subtitle: "Salutation to Imam al-Mahdi (a.t.f.s.)",
    category: "ziyarat",
  },
  {
    id: "G2",
    title: "Ziyarat Aminullah",
    arabic: "زيارة أمين الله",
    subtitle: "Ziyarat of Imam Ali (a.s.) — Trustee of Allah",
    category: "ziyarat",
  },
  {
    id: "G3",
    title: "Ziyarat Arbaeen",
    arabic: "زيارة الأربعين",
    subtitle: "20th of Safar Ziyarat of Imam Husayn (a.s.)",
    category: "ziyarat",
  },
  {
    id: "G13",
    title: "Ziyarat Jamia Kabira",
    arabic: "الزيارة الجامعة الكبيرة",
    subtitle: "Comprehensive Ziyarat of all Twelve Imams (a.s.)",
    category: "ziyarat",
  },
  {
    id: "G11",
    title: "Ziyarat Nahiya Muqaddasa",
    arabic: "زيارة الناحية المقدسة",
    subtitle:
      "Sacred salutation to Karbala martyrs from Imam al-Mahdi (a.t.f.s.)",
    category: "ziyarat",
  },
  {
    id: "AG18",
    title: "Ziyarat Hazrat Abbas (a.s.)",
    arabic: "زيارة أبي الفضل العباس",
    subtitle: "Salutation to Qamar Bani Hashim, standard-bearer of Karbala",
    category: "ziyarat",
  },
  {
    id: "G50",
    title: "Ziyarat of Holy Prophet (s.a.w.a.)",
    arabic: "زيارة النبي محمد",
    subtitle: "Salutation to Prophet Muhammad (s.a.w.a.) from afar or Medina",
    category: "ziyarat",
  },
  {
    id: "G52",
    title: "Ziyarat Lady Fatimah al-Zahra (s.a.)",
    arabic: "زيارة السيدة فاطمة الزهراء",
    subtitle: "Salutation to Sayyida Fatimah al-Zahra (s.a.)",
    category: "ziyarat",
  },
  {
    id: "G73",
    title: "Ziyarat Lady Zainab (s.a.)",
    arabic: "زيارة السيدة زينب",
    subtitle: "Salutation to Sayyida Zainab bint Ali (s.a.)",
    category: "ziyarat",
  },
  {
    id: "AE3",
    title: "Ziyarat Imam Ali al-Reza (a.s.)",
    arabic: "زيارة الإمام الرضا",
    subtitle: "Salutation to the 8th Imam in Mashhad",
    category: "ziyarat",
  },
  {
    id: "AP8",
    title: "Ziyarat Imams of al-Baqi",
    arabic: "زيارة أئمة البقيع",
    subtitle: "Salutation to Imams Hasan, Sajjad, Baqir & Sadiq (a.s.)",
    category: "ziyarat",
  },
  {
    id: "AC1",
    title: "Ziyarat Day of Ghadir",
    arabic: "زيارة يوم الغدير",
    subtitle: "Special Ziyarat of Amir al-Mu'minin (a.s.) for Eid al-Ghadir",
    category: "ziyarat",
  },
  {
    id: "G51",
    title: "Ziyarat Imam Ali (a.s.) — Najaf",
    arabic: "زيارة أمير المؤمنين",
    subtitle: "Salutation to Amir al-Mu'minin Imam Ali ibn Abi Talib (a.s.)",
    category: "ziyarat",
  },
  {
    id: "G53",
    title: "Ziyarat Imam Hasan al-Mujtaba (a.s.)",
    arabic: "زيارة الإمام الحسن",
    subtitle: "Salutation to the 2nd Imam in Jannat al-Baqi",
    category: "ziyarat",
  },
  {
    id: "G55",
    title: "Ziyarat Hazrat Ali Akbar (a.s.)",
    arabic: "زيارة علي الأكبر",
    subtitle: "Salutation to the noble son of Imam Husayn (a.s.) in Karbala",
    category: "ziyarat",
  },
  {
    id: "G56",
    title: "Ziyarat Shuhada-e-Karbala",
    arabic: "زيارة شهداء كربلاء",
    subtitle: "Salutation to all the Martyrs of Karbala",
    category: "ziyarat",
  },
  {
    id: "G59",
    title: "Ziyarat Hazrat Hurr (a.s.)",
    arabic: "زيارة الحر الرياحي",
    subtitle: "Salutation to Hurr ibn Yazid al-Riyahi in Karbala",
    category: "ziyarat",
  },
  {
    id: "G60",
    title: "Ziyarat Muslim ibn Aqeel (a.s.)",
    arabic: "زيارة مسلم بن عقيل",
    subtitle: "Salutation to the ambassador of Imam Husayn (a.s.) in Kufa",
    category: "ziyarat",
  },
  {
    id: "G12",
    title: "Ziyarat Jamia Saghira",
    arabic: "الزيارة الجامعة الصغيرة",
    subtitle: "Concise comprehensive Ziyarat of all Twelve Imams (a.s.)",
    category: "ziyarat",
  },
  {
    id: "G14",
    title: "Ziyarat Imam Husayn (Laylatul Qadr)",
    arabic: "زيارة الإمام الحسين في ليالي القدر",
    subtitle: "Special Ziyarat for the Nights of Qadr in Ramadan",
    category: "ziyarat",
  },
  {
    id: "G75",
    title: "Ziyarat Imam Husayn (Day of Arafah)",
    arabic: "زيارة الإمام الحسين يوم عرفة",
    subtitle: "Special Ziyarat recited on 9th Dhul-Hijjah",
    category: "ziyarat",
  },
  {
    id: "AH9",
    title: "Ziyarat Imams Kazim & Jawad (a.s.)",
    arabic: "زيارة الإمامين الكاظم والجواد",
    subtitle: "Combined Ziyarat for the 7th & 9th Imams in Kazimayn",
    category: "ziyarat",
  },
  {
    id: "AL1",
    title: "Ziyarat Imams Hadi & Askari (a.s.)",
    arabic: "زيارة الإمامين الهادي والعسكري",
    subtitle: "Combined Ziyarat for the 10th & 11th Imams in Samarra",
    category: "ziyarat",
  },
  {
    id: "AQ5",
    title: "Ziyarat Lady Khadijah al-Kubra (s.a.)",
    arabic: "زيارة السيدة خديجة الكبرى",
    subtitle: "Salutation to Mother of the Believers in Jannat al-Mu'alla",
    category: "ziyarat",
  },
  {
    id: "AL8",
    title: "Ziyarat Lady Narjis (s.a.)",
    arabic: "زيارة السيدة نرجس",
    subtitle: "Salutation to the noble mother of Imam al-Mahdi (a.t.f.s.)",
    category: "ziyarat",
  },
  {
    id: "AE17",
    title: "Ziyarat Hazrat Abd al-Azim al-Hasani",
    arabic: "زيارة عبد العظيم الحسني",
    subtitle: "Salutation to Shah Abd al-Azim (r.a.) in Rayy",
    category: "ziyarat",
  },

  // Amaal
  {
    id: "E14",
    title: "Hadith al-Kisa",
    arabic: "حديث الكساء",
    subtitle: "Narration of the Cloak — Ahlulbayt (a.s.)",
    category: "amaal",
  },

  // All 28 Munajat (Khamsata Ashar + Shabaniyah + Imam Ali + Additional)
  {
    id: "Y4",
    title: "Munajat Shabaniyah",
    arabic: "المناجاة الشعبانية",
    subtitle: "Whispered prayer of the month of Sha'ban taught by Ahlulbayt (a.s.)",
    category: "munajat",
  },
  {
    id: "H17",
    title: "Munajat of Amir al-Mu'minin (a.s.)",
    arabic: "مناجاة أمير المؤمنين",
    subtitle: "Whispered prayer of Imam Ali (a.s.) in Masjid al-Kufa",
    category: "munajat",
  },
  {
    id: "H16",
    title: "Munajat Manzoom (Poetic Prayer)",
    arabic: "المناجاة المنظومة",
    subtitle: "Imam Ali (a.s.)'s poetic whispered prayer from Sahifa Alawiyyah",
    category: "munajat",
  },
  {
    id: "H1",
    title: "1st Munajat: Munajat al-Taibeen",
    arabic: "مناجاة التائبين",
    subtitle: "Whispered Prayer of the Repenters (Imam Sajjad a.s.)",
    category: "munajat",
  },
  {
    id: "H2",
    title: "2nd Munajat: Munajat al-Shakeen",
    arabic: "مناجاة الشاكين",
    subtitle: "Whispered Prayer of the Complainers (Imam Sajjad a.s.)",
    category: "munajat",
  },
  {
    id: "H3",
    title: "3rd Munajat: Munajat al-Khaifeen",
    arabic: "مناجاة الخائفين",
    subtitle: "Whispered Prayer of the Fearful (Imam Sajjad a.s.)",
    category: "munajat",
  },
  {
    id: "H4",
    title: "4th Munajat: Munajat al-Rajeen",
    arabic: "مناجاة الراجين",
    subtitle: "Whispered Prayer of the Hopeful (Imam Sajjad a.s.)",
    category: "munajat",
  },
  {
    id: "H5",
    title: "5th Munajat: Munajat al-Ragibeen",
    arabic: "مناجاة الراغبين",
    subtitle: "Whispered Prayer of the Beseechers (Imam Sajjad a.s.)",
    category: "munajat",
  },
  {
    id: "H6",
    title: "6th Munajat: Munajat al-Shakireen",
    arabic: "مناجاة الشاكرين",
    subtitle: "Whispered Prayer of the Thankful (Imam Sajjad a.s.)",
    category: "munajat",
  },
  {
    id: "H7",
    title: "7th Munajat: Munajat al-Muteeen Lillah",
    arabic: "مناجاة المطيعين لله",
    subtitle: "Whispered Prayer of the Obedient to Allah (Imam Sajjad a.s.)",
    category: "munajat",
  },
  {
    id: "H8",
    title: "8th Munajat: Munajat al-Mureedeen",
    arabic: "مناجاة المريدين",
    subtitle: "Whispered Prayer of the Devotees (Imam Sajjad a.s.)",
    category: "munajat",
  },
  {
    id: "H9",
    title: "9th Munajat: Munajat al-Muhibbeen",
    arabic: "مناجاة المحبين",
    subtitle: "Whispered Prayer of the Lovers of Allah (Imam Sajjad a.s.)",
    category: "munajat",
  },
  {
    id: "H10",
    title: "10th Munajat: Munajat al-Mutawassileen",
    arabic: "مناجاة المتوسلين",
    subtitle: "Whispered Prayer of Those Asking Mediation (Imam Sajjad a.s.)",
    category: "munajat",
  },
  {
    id: "H11",
    title: "11th Munajat: Munajat al-Muftaqireen",
    arabic: "مناجاة المفتقرين",
    subtitle: "Whispered Prayer of the Utterly Poor (Imam Sajjad a.s.)",
    category: "munajat",
  },
  {
    id: "H12",
    title: "12th Munajat: Munajat al-Arifeen",
    arabic: "مناجاة العارفين",
    subtitle: "Whispered Prayer of the Knowers (Imam Sajjad a.s.)",
    category: "munajat",
  },
  {
    id: "H13",
    title: "13th Munajat: Munajat al-Dhakireen",
    arabic: "مناجاة الذاكرين",
    subtitle: "Whispered Prayer of the Rememberers (Imam Sajjad a.s.)",
    category: "munajat",
  },
  {
    id: "H14",
    title: "14th Munajat: Munajat al-Mutasimeen",
    arabic: "مناجاة المعتصمين",
    subtitle: "Whispered Prayer of Those Who Hold Fast (Imam Sajjad a.s.)",
    category: "munajat",
  },
  {
    id: "H15",
    title: "15th Munajat: Munajat al-Zahideen",
    arabic: "مناجاة الزاهدين",
    subtitle: "Whispered Prayer of the Abstainers (Imam Sajjad a.s.)",
    category: "munajat",
  },
  {
    id: "H18",
    title: "Munajat for Istikhara",
    arabic: "مناجاة الاستخارة",
    subtitle: "Whispered prayer seeking the best from Allah",
    category: "munajat",
  },
  {
    id: "H19",
    title: "Munajat for True Repentance",
    arabic: "مناجاة طلب التوبة",
    subtitle: "Whispered prayer seeking sincere repentance",
    category: "munajat",
  },
  {
    id: "H20",
    title: "Munajat for Help in Travel",
    arabic: "مناجاة السفر",
    subtitle: "Whispered prayer for protection and ease during travel",
    category: "munajat",
  },
  {
    id: "H21",
    title: "Munajat for Sustenance",
    arabic: "مناجاة طلب الرزق",
    subtitle: "Whispered prayer seeking halal sustenance and provision",
    category: "munajat",
  },
  {
    id: "H22",
    title: "Munajat for Seeking Protection",
    arabic: "مناجاة طلب الحفظ",
    subtitle: "Whispered prayer seeking safety and divine protection",
    category: "munajat",
  },
  {
    id: "H23",
    title: "Munajat for Acceptance of Repentance",
    arabic: "مناجاة قبول التوبة",
    subtitle: "Whispered prayer for acceptance of Tawbah",
    category: "munajat",
  },
  {
    id: "H24",
    title: "Munajat for Hajj",
    arabic: "مناجاة الحج",
    subtitle: "Whispered prayer seeking pilgrimage to the Sacred House",
    category: "munajat",
  },
  {
    id: "H25",
    title: "Munajat for Safety from Persecution",
    arabic: "مناجاة دفع الظلم",
    subtitle: "Whispered prayer seeking deliverance from oppression",
    category: "munajat",
  },
  {
    id: "H26",
    title: "Munajat for Thanksgiving",
    arabic: "مناجاة الشكر",
    subtitle: "Whispered prayer of gratitude for Allah's blessings",
    category: "munajat",
  },
  {
    id: "H27",
    title: "Munajat for Granting of Requests",
    arabic: "مناجاة قضاء الحوائج",
    subtitle: "Whispered prayer for fulfillment of needs",
    category: "munajat",
  },
];

let zikrIndexCache: ZikrIndexEntry[] | null = null;
const sectionFileCache: Partial<
  Record<"taqibaat" | "amaal" | "months" | "namaz", SectionEntry[]>
> = {};

export function DuasPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isDuaFavorite, toggleFavoriteDua } = useAppSettings();
  const catParam = searchParams.get("cat");
  const category: ZikrCategory =
    catParam === "dua" ||
    catParam === "ziyarat" ||
    catParam === "taqibaat" ||
    catParam === "amaal" ||
    catParam === "months" ||
    catParam === "namaz" ||
    catParam === "munajat" ||
    catParam === "sahifa"
      ? catParam
      : "all";

  const isDedicatedSection =
    category === "taqibaat" ||
    category === "amaal" ||
    category === "months" ||
    category === "namaz";

  const [query, setQuery] = useState("");
  const [allIndex, setAllIndex] = useState<ZikrIndexEntry[]>(
    () => zikrIndexCache ?? []
  );
  const [sectionEntries, setSectionEntries] = useState<SectionEntry[]>(() =>
    isDedicatedSection ? sectionFileCache[category] ?? [] : []
  );
  const [loadingIndex, setLoadingIndex] = useState(() =>
    isDedicatedSection ? !sectionFileCache[category] : !zikrIndexCache
  );
  const handleBack = useSmartBack("/");
  useScrollMemory(`duas-${category}`, !loadingIndex);

  useEffect(() => {
    if (
      category === "taqibaat" ||
      category === "amaal" ||
      category === "months" ||
      category === "namaz"
    ) {
      const cachedSec = sectionFileCache[category];
      if (cachedSec) {
        setSectionEntries(cachedSec);
        setLoadingIndex(false);
        return;
      }
      let mounted = true;
      setLoadingIndex(true);
      fetch(`/data/sections/${category}.json`)
        .then((r) => (r.ok ? r.json() : []))
        .then((list: SectionEntry[]) => {
          if (mounted && Array.isArray(list)) {
            sectionFileCache[category] = list;
            setSectionEntries(list);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (mounted) setLoadingIndex(false);
        });
      return () => {
        mounted = false;
      };
    }

    if (zikrIndexCache) {
      setAllIndex(zikrIndexCache);
      setLoadingIndex(false);
      return;
    }

    let mounted = true;
    setLoadingIndex(true);

    async function loadIndex() {
      try {
        const localRes = await fetch("/data/zikr-index.json").catch(() => null);
        if (localRes && localRes.ok) {
          const localList = (await localRes.json()) as ZikrIndexEntry[];
          if (mounted && Array.isArray(localList) && localList.length > 0) {
            zikrIndexCache = localList;
            setAllIndex(localList);
            setLoadingIndex(false);
            return;
          }
        }
      } catch {
        // Featured items still work even if index fails
      } finally {
        if (mounted) setLoadingIndex(false);
      }
    }

    loadIndex();

    return () => {
      mounted = false;
    };
  }, [category]);

  const availableIds = useMemo(
    () => (allIndex.length > 0 ? new Set(allIndex.map((x) => x.id)) : null),
    [allIndex]
  );

  const filteredDedicatedSection = useMemo(() => {
    if (!isDedicatedSection) return [];
    const qRaw = query.trim();
    const q = qRaw.toLowerCase();
    return sectionEntries.filter((item) => {
      if (!q) return true;
      const urTitle = getZikrUrduTitle(item.id, item.title, item.urduTitle);
      return (
        urTitle.includes(qRaw) ||
        item.title.toLowerCase().includes(q) ||
        (item.arabic && item.arabic.includes(qRaw)) ||
        (item.subtitle && item.subtitle.toLowerCase().includes(q))
      );
    });
  }, [isDedicatedSection, sectionEntries, query]);

  const filteredFeatured = useMemo(() => {
    if (isDedicatedSection) return [];
    const qRaw = query.trim();
    const q = qRaw.toLowerCase();
    return FEATURED_SHIA_LIBRARY.filter((item) => {
      if (availableIds && !availableIds.has(item.id)) {
        return false;
      }
      if (category !== "all" && item.category !== category) {
        return false;
      }
      if (!q) return true;
      const urTitle = getZikrUrduTitle(item.id, item.title);
      return (
        urTitle.includes(qRaw) ||
        item.title.toLowerCase().includes(q) ||
        item.arabic.includes(qRaw) ||
        item.subtitle.toLowerCase().includes(q)
      );
    });
  }, [category, isDedicatedSection, query, availableIds]);

  const searchResults: ZikrIndexEntry[] = [];

  const sahifaItems = useMemo(() => {
    if (category !== "sahifa") return [];
    const qRaw = query.trim();
    const q = qRaw.toLowerCase();
    const byNum = new Map<number, ZikrIndexEntry>();
    for (const item of allIndex) {
      if (/^AS\d+$/i.test(item.id)) {
        const num = Number(item.id.slice(2));
        if (num >= 1 && num <= 54 && !byNum.has(num)) {
          byNum.set(num, item);
        }
      }
    }

    return Array.from(byNum.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, item]) => item)
      .filter((item) => {
        if (!q) return true;
        const urTitle = getZikrUrduTitle(item.id, item.title);
        return (
          urTitle.includes(qRaw) ||
          item.title.toLowerCase().includes(q) ||
          item.id.toLowerCase().includes(q)
        );
      });
  }, [category, allIndex, query]);

  const categoryExtraItems: ZikrIndexEntry[] = [];

  const headerMeta = CATEGORY_META[category];

  function openDua(itemId: string) {
    navigate(
      `/dua?id=${encodeURIComponent(itemId)}&from=${encodeURIComponent(category)}`
    );
  }

  return (
    <div className="home-container">
      <img src={pagesBg} alt="" className="home-bg-image" />
      <main className="home-safe-area">
        <header className="top-header reader-header-fixed">
          <button
            type="button"
            className="reader-back-link"
            onClick={handleBack}
          >
            ← Back
          </button>
          <div className="top-header-badge">
            <span className="top-header-badge-text">{headerMeta.badge}</span>
          </div>
          <h1 className="top-header-title" dir="rtl">
            {headerMeta.titleUr}
          </h1>
          <p className="top-header-subtitle">{headerMeta.subtitle}</p>
        </header>

        <div className="surah-search-wrap">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`${headerMeta.titleUr} میں تلاش کریں...`}
            dir="rtl"
            className="surah-search-input"
            aria-label={`Search ${headerMeta.badge}`}
          />
        </div>

        <section className="surah-grid" aria-label={headerMeta.badge}>
          {isDedicatedSection ? (
            <>
              {loadingIndex && filteredDedicatedSection.length === 0 && (
                <p className="status-text" dir="rtl">
                  {headerMeta.titleUr} لوڈ ہو رہا ہے…
                </p>
              )}
              {filteredDedicatedSection.map((item) => {
                const fav = isDuaFavorite(item.id);
                const urTitle = getZikrUrduTitle(
                  item.id,
                  item.title,
                  item.urduTitle
                );
                return (
                  <div key={item.id} className="surah-card-wrap">
                    <button
                      type="button"
                      className="surah-card-btn"
                      onClick={() =>
                        item.to ? navigate(item.to) : openDua(item.id)
                      }
                    >
                      <div className="surah-card-inner surah-card-inner-rtl">
                        {item.arabic && (
                          <span className="surah-card-arabic" dir="rtl">
                            {item.arabic}
                          </span>
                        )}
                        <span className="surah-card-urdu-title" dir="rtl">
                          {urTitle}
                        </span>
                        {item.subtitle && (
                          <span className="dua-card-subtitle">
                            {item.subtitle}
                          </span>
                        )}
                      </div>
                    </button>
                    {!item.to && (
                      <button
                        type="button"
                        className={`card-fav-btn${fav ? " active" : ""}`}
                        onClick={() =>
                          toggleFavoriteDua({
                            id: item.id,
                            title: urTitle,
                            arabic: item.arabic,
                          })
                        }
                        aria-label={
                          fav
                            ? `Remove ${urTitle} from Favorites`
                            : `Add ${urTitle} to Favorites`
                        }
                        title={fav ? "Remove from Favorites" : "Add to Favorites"}
                      >
                        {fav ? "♥" : "♡"}
                      </button>
                    )}
                  </div>
                );
              })}
            </>
          ) : category === "sahifa" ? (
            <>
              {loadingIndex && sahifaItems.length === 0 && (
                <p className="status-text">صحیفۂ سجادیہ لوڈ ہو رہا ہے…</p>
              )}
              {sahifaItems.map((item) => {
                const fav = isDuaFavorite(item.id);
                const num = item.id.slice(2);
                const urTitle = getZikrUrduTitle(item.id, item.title);
                return (
                  <div key={item.id} className="surah-card-wrap">
                    <button
                      type="button"
                      className="surah-card-btn"
                      onClick={() => openDua(item.id)}
                    >
                      <div className="surah-card-inner surah-card-inner-rtl">
                        <span className="surah-card-arabic" dir="rtl">
                          الصحيفة السجادية · {num}
                        </span>
                        <span className="surah-card-urdu-title" dir="rtl">
                          {urTitle}
                        </span>
                      </div>
                    </button>
                    <button
                      type="button"
                      className={`card-fav-btn${fav ? " active" : ""}`}
                      onClick={() =>
                        toggleFavoriteDua({
                          id: item.id,
                          title: urTitle,
                        })
                      }
                      aria-label={
                        fav
                          ? `Remove ${urTitle} from Favorites`
                          : `Add ${urTitle} to Favorites`
                      }
                    >
                      {fav ? "♥" : "♡"}
                    </button>
                  </div>
                );
              })}
            </>
          ) : (
            <>
              {filteredFeatured.map((item) => {
                const fav = isDuaFavorite(item.id);
                const urTitle = getZikrUrduTitle(item.id, item.title);
                return (
                  <div key={item.id} className="surah-card-wrap">
                    <button
                      type="button"
                      className="surah-card-btn"
                      onClick={() => openDua(item.id)}
                    >
                      <div className="surah-card-inner surah-card-inner-rtl">
                        <span className="surah-card-arabic" dir="rtl">
                          {item.arabic}
                        </span>
                        <span className="surah-card-urdu-title" dir="rtl">
                          {urTitle}
                        </span>
                        <span className="dua-card-subtitle">{item.title}</span>
                      </div>
                    </button>
                    <button
                      type="button"
                      className={`card-fav-btn${fav ? " active" : ""}`}
                      onClick={() =>
                        toggleFavoriteDua({
                          id: item.id,
                          title: urTitle,
                          arabic: item.arabic,
                        })
                      }
                      aria-label={
                        fav
                          ? `Remove ${urTitle} from Favorites`
                          : `Add ${urTitle} to Favorites`
                      }
                      title={fav ? "Remove from Favorites" : "Add to Favorites"}
                    >
                      {fav ? "♥" : "♡"}
                    </button>
                  </div>
                );
              })}

              {categoryExtraItems.map((item) => {
                const fav = isDuaFavorite(item.id);
                const urTitle = getZikrUrduTitle(item.id, item.title);
                return (
                  <div key={item.id} className="surah-card-wrap">
                    <button
                      type="button"
                      className="surah-card-btn"
                      onClick={() => openDua(item.id)}
                    >
                      <div className="surah-card-inner surah-card-inner-rtl">
                        <span className="surah-card-urdu-title" dir="rtl">
                          {urTitle}
                        </span>
                      </div>
                    </button>
                    <button
                      type="button"
                      className={`card-fav-btn${fav ? " active" : ""}`}
                      onClick={() =>
                        toggleFavoriteDua({
                          id: item.id,
                          title: urTitle,
                        })
                      }
                      aria-label={
                        fav
                          ? `Remove ${urTitle} from Favorites`
                          : `Add ${urTitle} to Favorites`
                      }
                    >
                      {fav ? "♥" : "♡"}
                    </button>
                  </div>
                );
              })}
            </>
          )}
        </section>

        {query.trim().length >= 2 && searchResults.length > 0 && (
          <section className="dua-extra-results" aria-label="More results">
            <h2 className="section-heading" dir="rtl">
              {loadingIndex
                ? "تلاش جاری ہے…"
                : `مزید نتائج (${searchResults.length})`}
            </h2>
            <div className="surah-grid">
              {searchResults.map((item) => {
                const fav = isDuaFavorite(item.id);
                const urTitle = getZikrUrduTitle(item.id, item.title);
                return (
                  <div key={item.id} className="surah-card-wrap">
                    <button
                      type="button"
                      className="surah-card-btn"
                      onClick={() => openDua(item.id)}
                    >
                      <div className="surah-card-inner surah-card-inner-rtl">
                        <span className="surah-card-urdu-title" dir="rtl">
                          {urTitle}
                        </span>
                      </div>
                    </button>
                    <button
                      type="button"
                      className={`card-fav-btn${fav ? " active" : ""}`}
                      onClick={() =>
                        toggleFavoriteDua({
                          id: item.id,
                          title: urTitle,
                        })
                      }
                      aria-label={
                        fav
                          ? `Remove ${urTitle} from Favorites`
                          : `Add ${urTitle} to Favorites`
                      }
                    >
                      {fav ? "♥" : "♡"}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

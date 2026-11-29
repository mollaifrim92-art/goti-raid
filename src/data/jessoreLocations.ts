import { CustomLocation } from '../types';

type JessoreUpazilaKey =
  | 'jessore_sadar'
  | 'sharsha'
  | 'monirampur'
  | 'keshabpur'
  | 'jhikargacha'
  | 'chougachha'
  | 'bagherpara'
  | 'abhaynagar';

type RawJessoreSeed = {
  id: string;
  nameBn: string;
  nameEn: string;
  searchKeywords: string;
  upazilaKey: JessoreUpazilaKey;
  lat?: number;
  lng?: number;
  landmarkNote?: string;
};

const UPAZILA_META: Record<
  JessoreUpazilaKey,
  { upazilaBn: string; center: [number, number] }
> = {
  jessore_sadar: { upazilaBn: 'যশোর সদর', center: [23.1664, 89.2081] },
  sharsha: { upazilaBn: 'শার্শা', center: [23.0736, 88.9722] },
  monirampur: { upazilaBn: 'মনিরামপুর', center: [23.0189, 89.2336] },
  keshabpur: { upazilaBn: 'কেশবপুর', center: [22.9056, 89.2194] },
  jhikargacha: { upazilaBn: 'ঝিকরগাছা', center: [23.1008, 89.0972] },
  chougachha: { upazilaBn: 'চৌগাছা', center: [23.2667, 89.0269] },
  bagherpara: { upazilaBn: 'বাঘারপাড়া', center: [23.2089, 89.3497] },
  abhaynagar: { upazilaBn: 'অভয়নগর', center: [23.0258, 89.3922] },
};

const RAW_JESSORE_86: RawJessoreSeed[] = [
  // --- যশোর সদর উপজেলা (Jessore Sadar) ---
  {
    id: 'loc_js_01',
    nameBn: 'যশোর শহর / দড়াটানা মোড়, যশোর সদর',
    nameEn: 'Jessore Town, Doratana Mor',
    searchKeywords:
      'Jessore Town, Jashore, Doratana Mor, Jessore Sadar, যশোর শহর, দড়াটানা মোড়, যশোর সদর',
    upazilaKey: 'jessore_sadar',
    lat: 23.1684,
    lng: 89.2137,
  },
  {
    id: 'loc_js_02',
    nameBn: 'চাঁচড়া মোড়, চাঁচড়া ইউনিয়ন, যশোর সদর',
    nameEn: 'Chanchra Mor, Chanchra Union',
    searchKeywords:
      'Chanchra Mor, Chanchra Union, Jessore Sadar, Jashore, চাঁচড়া মোড়, চাঁচড়া ইউনিয়ন, যশোর সদর',
    upazilaKey: 'jessore_sadar',
    lat: 23.1538,
    lng: 89.1887,
  },
  {
    id: 'loc_js_03',
    nameBn: 'বসুন্দিয়া বাজার, বসুন্দিয়া ইউনিয়ন, যশোর সদর',
    nameEn: 'Basundia Bazar, Basundia Union',
    searchKeywords:
      'Basundia Bazar, Basundia Union, Jessore Sadar, Jashore, বসুন্দিয়া বাজার, বসুন্দিয়া ইউনিয়ন, যশোর সদর',
    upazilaKey: 'jessore_sadar',
    lat: 23.1365,
    lng: 89.3132,
  },
  {
    id: 'loc_js_04',
    nameBn: 'চূড়ামনকাটি বাজার, চূড়ামনকাটি ইউনিয়ন, যশোর সদর',
    nameEn: 'Churamankati Bazar, Churamonkati Union',
    searchKeywords:
      'Churamankati Bazar, Churamonkati Union, Jessore Sadar, Jashore, চূড়ামনকাটি বাজার, যশোর সদর',
    upazilaKey: 'jessore_sadar',
    lat: 23.2267,
    lng: 89.1705,
  },
  {
    id: 'loc_js_05',
    nameBn: 'উপশহর, উপশহর ইউনিয়ন, যশোর সদর',
    nameEn: 'Upashahar, Upasahar Union',
    searchKeywords:
      'Upashahar, Upasahar Union, Jessore Sadar, Jashore, উপশহর, উপশহর ইউনিয়ন, যশোর সদর',
    upazilaKey: 'jessore_sadar',
    lat: 23.1753,
    lng: 89.2248,
  },
  {
    id: 'loc_js_06',
    nameBn: 'লেবুতলা, লেবুতলা ইউনিয়ন, যশোর সদর',
    nameEn: 'Lebutala Union, Jessore Sadar',
    searchKeywords:
      'Lebutala Union, Lebutola, Jessore Sadar, Jashore, লেবুতলা, লেবুতলা ইউনিয়ন, যশোর সদর',
    upazilaKey: 'jessore_sadar',
  },
  {
    id: 'loc_js_07',
    nameBn: 'ইছালী, ইছালী ইউনিয়ন, যশোর সদর',
    nameEn: 'Ichhali Union, Jessore Sadar',
    searchKeywords:
      'Ichhali Union, Ichali, Jessore Sadar, Jashore, ইছালী, ইছালী ইউনিয়ন, যশোর সদর',
    upazilaKey: 'jessore_sadar',
  },
  {
    id: 'loc_js_08',
    nameBn: 'কাশিমপুর, কাশিমপুর ইউনিয়ন, যশোর সদর',
    nameEn: 'Kashimpur Union, Jessore Sadar',
    searchKeywords:
      'Kashimpur Union, Kasimpur, Jessore Sadar, Jashore, কাশিমপুর, কাশিমপুর ইউনিয়ন, যশোর সদর',
    upazilaKey: 'jessore_sadar',
  },
  {
    id: 'loc_js_09',
    nameBn: 'নরেন্দ্রপুর, নরেন্দ্রপুর ইউনিয়ন, যশোর সদর',
    nameEn: 'Narendrapur Union, Jessore Sadar',
    searchKeywords:
      'Narendrapur Union, Jessore Sadar, Jashore, নরেন্দ্রপুর, নরেন্দ্রপুর ইউনিয়ন, যশোর সদর',
    upazilaKey: 'jessore_sadar',
  },
  {
    id: 'loc_js_10',
    nameBn: 'নওয়াপাড়া (সদর), নওয়াপাড়া ইউনিয়ন, যশোর সদর',
    nameEn: 'Noapara Union, Jessore Sadar',
    searchKeywords:
      'Noapara Union, Nawapara, Jessore Sadar, Jashore, নওয়াপাড়া, নওয়াপাড়া ইউনিয়ন, যশোর সদর',
    upazilaKey: 'jessore_sadar',
  },
  {
    id: 'loc_js_11',
    nameBn: 'ফতেপুর, ফতেপুর ইউনিয়ন, যশোর সদর',
    nameEn: 'Fatehpur Union, Fathehpur Union',
    searchKeywords:
      'Fatehpur Union, Fathehpur Union, Jessore Sadar, Jashore, ফতেপুর, ফতেপুর ইউনিয়ন, যশোর সদর',
    upazilaKey: 'jessore_sadar',
  },
  {
    id: 'loc_js_12',
    nameBn: 'রামনগর, রামনগর ইউনিয়ন, যশোর সদর',
    nameEn: 'Ramnagar Union, Jessore Sadar',
    searchKeywords:
      'Ramnagar Union, Jessore Sadar, Jashore, রামনগর, রামনগর ইউনিয়ন, যশোর সদর',
    upazilaKey: 'jessore_sadar',
  },

  // --- শার্শা উপজেলা (Sharsha) ---
  {
    id: 'loc_js_13',
    nameBn: 'বেনাপোল বন্দর / চেকপোস্ট, শার্শা',
    nameEn: 'Benapole, Benapole Port, Checkpost',
    searchKeywords:
      'Benapole, Benapole Port, Checkpost, Sharsha, Jessore, Jashore, বেনাপোল বন্দর, চেকপোস্ট, শার্শা',
    upazilaKey: 'sharsha',
    lat: 23.0419,
    lng: 88.8961,
  },
  {
    id: 'loc_js_14',
    nameBn: 'নাভারণ বাজার, নাভারণ ইউনিয়ন, শার্শা',
    nameEn: 'Navaran Bazar, Nabharon Union',
    searchKeywords:
      'Navaran Bazar, Nabharon Union, Navaron, Sharsha, Jessore, নাভারণ বাজার, নাভারণ ইউনিয়ন, শার্শা',
    upazilaKey: 'sharsha',
    lat: 23.0736,
    lng: 89.0056,
  },
  {
    id: 'loc_js_15',
    nameBn: 'বাগআঁচড়া বাজার, বাগআঁচড়া ইউনিয়ন, শার্শা',
    nameEn: 'Bagachra Bazar, Baganchra Union',
    searchKeywords:
      'Bagachra Bazar, Baganchra Union, Sharsha, Jessore, বাগআঁচড়া বাজার, বাগআঁচড়া ইউনিয়ন, শার্শা',
    upazilaKey: 'sharsha',
    lat: 22.971,
    lng: 88.958,
  },
  {
    id: 'loc_js_16',
    nameBn: 'শার্শা বাজার, শার্শা ইউনিয়ন, শার্শা',
    nameEn: 'Sharsha Bazar, Sharsha Union',
    searchKeywords:
      'Sharsha Bazar, Sharsha Union, Sarsa, Jessore, Jashore, শার্শা বাজার, শার্শা ইউনিয়ন, শার্শা',
    upazilaKey: 'sharsha',
  },
  {
    id: 'loc_js_17',
    nameBn: 'গোগা বাজার, গোগা ইউনিয়ন, শার্শা',
    nameEn: 'Goga Bazar, Goga Union',
    searchKeywords:
      'Goga Bazar, Goga Union, Sharsha, Jessore, গোগা বাজার, গোগা ইউনিয়ন, শার্শা',
    upazilaKey: 'sharsha',
  },
  {
    id: 'loc_js_18',
    nameBn: 'কায়বা, কায়বা ইউনিয়ন, শার্শা',
    nameEn: 'Kayba Union, Sharsha',
    searchKeywords:
      'Kayba Union, Kaiba, Sharsha, Jessore, কায়বা, কায়বা ইউনিয়ন, শার্শা',
    upazilaKey: 'sharsha',
  },
  {
    id: 'loc_js_19',
    nameBn: 'ডিহি, ডিহি ইউনিয়ন, শার্শা',
    nameEn: 'Dihi Union, Sharsha',
    searchKeywords:
      'Dihi Union, Sharsha, Jessore, ডিহি, ডিহি ইউনিয়ন, শার্শা',
    upazilaKey: 'sharsha',
  },
  {
    id: 'loc_js_20',
    nameBn: 'পুটখালী, পুটখালী ইউনিয়ন, শার্শা',
    nameEn: 'Putkhali Union, Sharsha',
    searchKeywords:
      'Putkhali Union, Sharsha, Jessore, পুটখালী, পুটখালী ইউনিয়ন, শার্শা',
    upazilaKey: 'sharsha',
  },
  {
    id: 'loc_js_21',
    nameBn: 'লক্ষ্মণপুর, লক্ষ্মণপুর ইউনিয়ন, শার্শা',
    nameEn: 'Lakshanpur Union, Sharsha',
    searchKeywords:
      'Lakshanpur Union, Lakshmanpur, Sharsha, Jessore, লক্ষ্মণপুর, লক্ষ্মণপুর ইউনিয়ন, শার্শা',
    upazilaKey: 'sharsha',
  },
  {
    id: 'loc_js_22',
    nameBn: 'উজ্জ্বলপুর, উজ্জ্বলপুর ইউনিয়ন, শার্শা',
    nameEn: 'Ujjwalpur Union, Sharsha',
    searchKeywords:
      'Ujjwalpur Union, Ujjalpur, Sharsha, Jessore, উজ্জ্বলপুর, উজ্জ্বলপুর ইউনিয়ন, শার্শা',
    upazilaKey: 'sharsha',
  },
  {
    id: 'loc_js_23',
    nameBn: 'নিজামপুর, নিজামপুর ইউনিয়ন, শার্শা',
    nameEn: 'Nizampur Union, Sharsha',
    searchKeywords:
      'Nizampur Union, Nijampur, Sharsha, Jessore, নিজামপুর, নিজামপুর ইউনিয়ন, শার্শা',
    upazilaKey: 'sharsha',
  },

  // --- মনিরামপুর উপজেলা (Monirampur) ---
  {
    id: 'loc_js_24',
    nameBn: 'মনিরামপুর বাজার / মোড়, মনিরামপুর',
    nameEn: 'Monirampur Bazar, Manirampur',
    searchKeywords:
      'Monirampur Bazar, Manirampur, Jessore, Jashore, মনিরামপুর বাজার, মনিরামপুর মোড়, মনিরামপুর',
    upazilaKey: 'monirampur',
    lat: 23.0189,
    lng: 89.2336,
  },
  {
    id: 'loc_js_25',
    nameBn: 'খেদাপাড়া বাজার, খেদাপাড়া ইউনিয়ন, মনিরামপুর',
    nameEn: 'Khedapara Bazar, Khedapara Union',
    searchKeywords:
      'Khedapara Bazar, Khedapara Union, Monirampur, Manirampur, খেদাপাড়া বাজার, মনিরামপুর',
    upazilaKey: 'monirampur',
  },
  {
    id: 'loc_js_26',
    nameBn: 'ঝাঁপা, ঝাঁপা ইউনিয়ন, মনিরামপুর',
    nameEn: 'Jhapa Union, Monirampur',
    searchKeywords:
      'Jhapa Union, Monirampur, Manirampur, Jessore, ঝাঁপা, ঝাঁপা ইউনিয়ন, মনিরামপুর',
    upazilaKey: 'monirampur',
  },
  {
    id: 'loc_js_27',
    nameBn: 'কুলটিয়া, কুলটিয়া ইউনিয়ন, মনিরামপুর',
    nameEn: 'Kultia Union, Monirampur',
    searchKeywords:
      'Kultia Union, Kultiya, Monirampur, Manirampur, Jessore, কুলটিয়া, কুলটিয়া ইউনিয়ন, মনিরামপুর',
    upazilaKey: 'monirampur',
  },
  {
    id: 'loc_js_28',
    nameBn: 'নেহালপুর, নেহালপুর ইউনিয়ন, মনিরামপুর',
    nameEn: 'Nehalpur Union, Monirampur',
    searchKeywords:
      'Nehalpur Union, Monirampur, Manirampur, Jessore, নেহালপুর, নেহালপুর ইউনিয়ন, মনিরামপুর',
    upazilaKey: 'monirampur',
  },
  {
    id: 'loc_js_29',
    nameBn: 'ভোজগাতি, ভোজগাতি ইউনিয়ন, মনিরামপুর',
    nameEn: 'Bhojgati Union, Monirampur',
    searchKeywords:
      'Bhojgati Union, Monirampur, Manirampur, Jessore, ভোজগাতি, ভোজগাতি ইউনিয়ন, মনিরামপুর',
    upazilaKey: 'monirampur',
  },
  {
    id: 'loc_js_30',
    nameBn: 'চালুয়াহাটি, চালুয়াহাটি ইউনিয়ন, মনিরামপুর',
    nameEn: 'Chaluahati Union, Monirampur',
    searchKeywords:
      'Chaluahati Union, Monirampur, Manirampur, Jessore, চালুয়াহাটি, চালুয়াহাটি ইউনিয়ন, মনিরামপুর',
    upazilaKey: 'monirampur',
  },
  {
    id: 'loc_js_31',
    nameBn: 'হরিদাসকাটি, হরিদাসকাটি ইউনিয়ন, মনিরামপুর',
    nameEn: 'Haridaskati Union, Monirampur',
    searchKeywords:
      'Haridaskati Union, Monirampur, Manirampur, Jessore, হরিদাসকাটি, হরিদাসকাটি ইউনিয়ন, মনিরামপুর',
    upazilaKey: 'monirampur',
  },
  {
    id: 'loc_js_32',
    nameBn: 'মশিয়াহাতী, মশিয়াহাতী ইউনিয়ন, মনিরামপুর',
    nameEn: 'Mashiahati Union, Monirampur',
    searchKeywords:
      'Mashiahati Union, Moshiyahati, Monirampur, Manirampur, মশিয়াহাতী, মশিয়াহাতী ইউনিয়ন, মনিরামপুর',
    upazilaKey: 'monirampur',
  },
  {
    id: 'loc_js_33',
    nameBn: 'মনোহরপুর, মনোহরপুর ইউনিয়ন, মনিরামপুর',
    nameEn: 'Manoharpur Union, Monirampur',
    searchKeywords:
      'Manoharpur Union, Monoharpur, Monirampur, Manirampur, মনোহরপুর, মনোহরপুর ইউনিয়ন, মনিরামপুর',
    upazilaKey: 'monirampur',
  },
  {
    id: 'loc_js_34',
    nameBn: 'শ্যামকুড়, শ্যামকুড় ইউনিয়ন, মনিরামপুর',
    nameEn: 'Shyamkur Union, Monirampur',
    searchKeywords:
      'Shyamkur Union, Shamkur, Monirampur, Manirampur, শ্যামকুড়, শ্যামকুড় ইউনিয়ন, মনিরামপুর',
    upazilaKey: 'monirampur',
  },
  {
    id: 'loc_js_35',
    nameBn: 'রোহিতা, রোহিতা ইউনিয়ন, মনিরামপুর',
    nameEn: 'Rohita Union, Monirampur',
    searchKeywords:
      'Rohita Union, Ruhita, Monirampur, Manirampur, রোহিতা, রোহিতা ইউনিয়ন, মনিরামপুর',
    upazilaKey: 'monirampur',
  },
  {
    id: 'loc_js_36',
    nameBn: 'খানপুর, খানপুর ইউনিয়ন, মনিরামপুর',
    nameEn: 'Khanpur Union, Monirampur',
    searchKeywords:
      'Khanpur Union, Monirampur, Manirampur, Jessore, খানপুর, খানপুর ইউনিয়ন, মনিরামপুর',
    upazilaKey: 'monirampur',
  },
  {
    id: 'loc_js_37',
    nameBn: 'রাজগঞ্জ বাজার, রাজগঞ্জ, মনিরামপুর',
    nameEn: 'Rajganj Bazar, Rajgonj',
    searchKeywords:
      'Rajganj Bazar, Rajgonj, Monirampur, Manirampur, Jessore, রাজগঞ্জ বাজার, রাজগঞ্জ, মনিরামপুর',
    upazilaKey: 'monirampur',
  },

  // --- কেশবপুর উপজেলা (Keshabpur) ---
  {
    id: 'loc_js_38',
    nameBn: 'কেশবপুর শহর / বাজার, কেশবপুর',
    nameEn: 'Keshabpur Bazar, Keshobpur',
    searchKeywords:
      'Keshabpur Bazar, Keshobpur, Jessore, Jashore, কেশবপুর শহর, কেশবপুর বাজার, কেশবপুর',
    upazilaKey: 'keshabpur',
    lat: 22.9056,
    lng: 89.2194,
  },
  {
    id: 'loc_js_39',
    nameBn: 'সাগরদাঁড়ি, সাগরদাঁড়ি ইউনিয়ন, কেশবপুর',
    nameEn: 'Sagardari Union, Madhusudan',
    searchKeywords:
      'Sagardari Union, Madhusudan, Keshabpur, Keshobpur, সাগরদাঁড়ি, সাগরদাঁড়ি ইউনিয়ন, কেশবপুর',
    upazilaKey: 'keshabpur',
    lat: 22.8458,
    lng: 89.1156,
  },
  {
    id: 'loc_js_40',
    nameBn: 'ত্রিমোহিনী, ত্রিমোহিনী ইউনিয়ন, কেশবপুর',
    nameEn: 'Trimohini Union, Keshabpur',
    searchKeywords:
      'Trimohini Union, Keshabpur, Keshobpur, Jessore, ত্রিমোহিনী, ত্রিমোহিনী ইউনিয়ন, কেশবপুর',
    upazilaKey: 'keshabpur',
  },
  {
    id: 'loc_js_41',
    nameBn: 'মজিদপুর, মজিদপুর ইউনিয়ন, কেশবপুর',
    nameEn: 'Majidpur Union, Keshabpur',
    searchKeywords:
      'Majidpur Union, Mojidpur, Keshabpur, Keshobpur, মজিদপুর, মজিদপুর ইউনিয়ন, কেশবপুর',
    upazilaKey: 'keshabpur',
  },
  {
    id: 'loc_js_42',
    nameBn: 'বিদ্যানন্দকাটি, বিদ্যানন্দকাটি ইউনিয়ন, কেশবপুর',
    nameEn: 'Bidyanandakati Union, Keshabpur',
    searchKeywords:
      'Bidyanandakati Union, Keshabpur, Keshobpur, বিদ্যানন্দকাটি, বিদ্যানন্দকাটি ইউনিয়ন, কেশবপুর',
    upazilaKey: 'keshabpur',
  },
  {
    id: 'loc_js_43',
    nameBn: 'গৌরীঘোনা, গৌরীঘোনা ইউনিয়ন, কেশবপুর',
    nameEn: 'Gaurighona Union, Keshabpur',
    searchKeywords:
      'Gaurighona Union, Gourighona, Keshabpur, Keshobpur, গৌরীঘোনা, গৌরীঘোনা ইউনিয়ন, কেশবপুর',
    upazilaKey: 'keshabpur',
  },
  {
    id: 'loc_js_44',
    nameBn: 'মঙ্গলকোট, মঙ্গলকোট ইউনিয়ন, কেশবপুর',
    nameEn: 'Mangalkot Union, Keshabpur',
    searchKeywords:
      'Mangalkot Union, Mongolkot, Keshabpur, Keshobpur, মঙ্গলকোট, মঙ্গলকোট ইউনিয়ন, কেশবপুর',
    upazilaKey: 'keshabpur',
  },
  {
    id: 'loc_js_45',
    nameBn: 'সুফলাকাটি, সুফলাকাটি ইউনিয়ন, কেশবপুর',
    nameEn: 'Suflakati Union, Keshabpur',
    searchKeywords:
      'Suflakati Union, Sufalakati, Keshabpur, Keshobpur, সুফলাকাটি, সুফলাকাটি ইউনিয়ন, কেশবপুর',
    upazilaKey: 'keshabpur',
  },
  {
    id: 'loc_js_46',
    nameBn: 'সাতবাড়িয়া, সাতবাড়িয়া ইউনিয়ন, কেশবপুর',
    nameEn: 'Satbaria Union, Keshabpur',
    searchKeywords:
      'Satbaria Union, Satbariya, Keshabpur, Keshobpur, সাতবাড়িয়া, সাতবাড়িয়া ইউনিয়ন, কেশবপুর',
    upazilaKey: 'keshabpur',
  },
  {
    id: 'loc_js_47',
    nameBn: 'পাঁজিয়া, পাঁজিয়া ইউনিয়ন, কেশবপুর',
    nameEn: 'Panjia Union, Keshabpur',
    searchKeywords:
      'Panjia Union, Panjiya, Keshabpur, Keshobpur, পাঁজিয়া, পাঁজিয়া ইউনিয়ন, কেশবপুর',
    upazilaKey: 'keshabpur',
  },
  {
    id: 'loc_js_48',
    nameBn: 'হাসানপুর, হাসানপুর ইউনিয়ন, কেশবপুর',
    nameEn: 'Hasanpur Union, Keshabpur',
    searchKeywords:
      'Hasanpur Union, Keshabpur, Keshobpur, Jessore, হাসানপুর, হাসানপুর ইউনিয়ন, কেশবপুর',
    upazilaKey: 'keshabpur',
  },

  // --- ঝিকরগাছা উপজেলা (Jhikargacha) ---
  {
    id: 'loc_js_49',
    nameBn: 'ঝিকরগাছা বাজার / মোড়, ঝিকরগাছা',
    nameEn: 'Jhikargacha Bazar, Jhikorgacha',
    searchKeywords:
      'Jhikargacha Bazar, Jhikorgacha, Jessore, Jashore, ঝিকরগাছা বাজার, ঝিকরগাছা মোড়, ঝিকরগাছা',
    upazilaKey: 'jhikargacha',
    lat: 23.1008,
    lng: 89.0972,
  },
  {
    id: 'loc_js_50',
    nameBn: 'গঙ্গানন্দপুর, গঙ্গানন্দপুর ইউনিয়ন, ঝিকরগাছা',
    nameEn: 'Ganganandapur Union, Jhikargacha',
    searchKeywords:
      'Ganganandapur Union, Jhikargacha, Jhikorgacha, গঙ্গানন্দপুর, গঙ্গানন্দপুর ইউনিয়ন, ঝিকরগাছা',
    upazilaKey: 'jhikargacha',
  },
  {
    id: 'loc_js_51',
    nameBn: 'মাগুরা, মাগুরা ইউনিয়ন, ঝিকরগাছা',
    nameEn: 'Magura Union, Jhikargacha',
    searchKeywords:
      'Magura Union, Jhikargacha, Jhikorgacha, মাগুরা, মাগুরা ইউনিয়ন, ঝিকরগাছা',
    upazilaKey: 'jhikargacha',
  },
  {
    id: 'loc_js_52',
    nameBn: 'শিমুলিয়া, শিমুলিয়া ইউনিয়ন, ঝিকরগাছা',
    nameEn: 'Shimulia Union, Jhikargacha',
    searchKeywords:
      'Shimulia Union, Simulia, Jhikargacha, Jhikorgacha, শিমুলিয়া, শিমুলিয়া ইউনিয়ন, ঝিকরগাছা',
    upazilaKey: 'jhikargacha',
  },
  {
    id: 'loc_js_53',
    nameBn: 'বাঁকড়া বাজার, বাঁকড়া ইউনিয়ন, ঝিকরগাছা',
    nameEn: 'Bankra Bazar, Bakra Union',
    searchKeywords:
      'Bankra Bazar, Bakra Union, Jhikargacha, Jhikorgacha, বাঁকড়া বাজার, বাঁকড়া ইউনিয়ন, ঝিকরগাছা',
    upazilaKey: 'jhikargacha',
    lat: 22.978,
    lng: 89.066,
  },
  {
    id: 'loc_js_54',
    nameBn: 'গদখালী ফুল বাজার, গদখালী, ঝিকরগাছা',
    nameEn: 'Godkhali Flower Market, Gadkhali',
    searchKeywords:
      'Godkhali Flower Market, Gadkhali, Jhikargacha, Jhikorgacha, গদখালী ফুল বাজার, গদখালী, ঝিকরগাছা',
    upazilaKey: 'jhikargacha',
    lat: 23.095,
    lng: 89.048,
  },
  {
    id: 'loc_js_55',
    nameBn: 'নির্বাসখোলা, নির্বাসখোলা ইউনিয়ন, ঝিকরগাছা',
    nameEn: 'Nirbashkhola Union, Jhikargacha',
    searchKeywords:
      'Nirbashkhola Union, Jhikargacha, Jhikorgacha, নির্বাসখোলা, নির্বাসখোলা ইউনিয়ন, ঝিকরগাছা',
    upazilaKey: 'jhikargacha',
  },
  {
    id: 'loc_js_56',
    nameBn: 'পানিসারা, পানিসারা ইউনিয়ন, ঝিকরগাছা',
    nameEn: 'Panisara Union, Jhikargacha',
    searchKeywords:
      'Panisara Union, Jhikargacha, Jhikorgacha, পানিসারা, পানিসারা ইউনিয়ন, ঝিকরগাছা',
    upazilaKey: 'jhikargacha',
  },
  {
    id: 'loc_js_57',
    nameBn: 'হাজীপুর, হাজীপুর ইউনিয়ন, ঝিকরগাছা',
    nameEn: 'Hajipur Union, Jhikargacha',
    searchKeywords:
      'Hajipur Union, Hazipur, Jhikargacha, Jhikorgacha, হাজীপুর, হাজীপুর ইউনিয়ন, ঝিকরগাছা',
    upazilaKey: 'jhikargacha',
  },
  {
    id: 'loc_js_58',
    nameBn: 'নাভারণ (ঝিকরগাছা সংলগ্ন), ঝিকরগাছা',
    nameEn: 'Navaran Border Area, Jhikargacha',
    searchKeywords:
      'Navaran Border Area, Nabharon, Jhikargacha, Jhikorgacha, নাভারণ, ঝিকরগাছা',
    upazilaKey: 'jhikargacha',
  },
  {
    id: 'loc_js_59',
    nameBn: 'কায়েমখোলা, কায়েমখোলা ইউনিয়ন, ঝিকরগাছা',
    nameEn: 'Kayemkhola Union, Jhikargacha',
    searchKeywords:
      'Kayemkhola Union, Kaemkhola, Jhikargacha, Jhikorgacha, কায়েমখোলা, কায়েমখোলা ইউনিয়ন, ঝিকরগাছা',
    upazilaKey: 'jhikargacha',
  },

  // --- চৌগাছা উপজেলা (Chougachha) ---
  {
    id: 'loc_js_60',
    nameBn: 'চৌগাছা বাজার / মোড়, চৌগাছা',
    nameEn: 'Chougachha Bazar, Chowgacha',
    searchKeywords:
      'Chougachha Bazar, Chowgacha, Chougacha, Jessore, Jashore, চৌগাছা বাজার, চৌগাছা মোড়, চৌগাছা',
    upazilaKey: 'chougachha',
    lat: 23.2667,
    lng: 89.0269,
  },
  {
    id: 'loc_js_61',
    nameBn: 'ফুলসারা, ফুলসারা ইউনিয়ন, চৌগাছা',
    nameEn: 'Fulsara Union, Chougachha',
    searchKeywords:
      'Fulsara Union, Phulsara, Chougachha, Chowgacha, ফুলসারা, ফুলসারা ইউনিয়ন, চৌগাছা',
    upazilaKey: 'chougachha',
  },
  {
    id: 'loc_js_62',
    nameBn: 'পাশাপোল, পাশাপোল ইউনিয়ন, চৌগাছা',
    nameEn: 'Pashapole Union, Chougachha',
    searchKeywords:
      'Pashapole Union, Pasapole, Chougachha, Chowgacha, পাশাপোল, পাশাপোল ইউনিয়ন, চৌগাছা',
    upazilaKey: 'chougachha',
  },
  {
    id: 'loc_js_63',
    nameBn: 'সিংহঝুলি, সিংহঝুলি ইউনিয়ন, চৌগাছা',
    nameEn: 'Singhajhuli Union, Chougachha',
    searchKeywords:
      'Singhajhuli Union, Singhojhuli, Chougachha, Chowgacha, সিংহঝুলি, সিংহঝুলি ইউনিয়ন, চৌগাছা',
    upazilaKey: 'chougachha',
  },
  {
    id: 'loc_js_64',
    nameBn: 'সুকপুকুরিয়া, সুকপুকুরিয়া ইউনিয়ন, চৌগাছা',
    nameEn: 'Sukpukuria Union, Chougachha',
    searchKeywords:
      'Sukpukuria Union, Chougachha, Chowgacha, সুকপুকুরিয়া, সুকপুকুরিয়া ইউনিয়ন, চৌগাছা',
    upazilaKey: 'chougachha',
  },
  {
    id: 'loc_js_65',
    nameBn: 'স্বরূপদাহ, স্বরূপদাহ ইউনিয়ন, চৌগাছা',
    nameEn: 'Swarupdaha Union, Chougachha',
    searchKeywords:
      'Swarupdaha Union, Sorupdaha, Chougachha, Chowgacha, স্বরূপদাহ, স্বরূপদাহ ইউনিয়ন, চৌগাছা',
    upazilaKey: 'chougachha',
  },
  {
    id: 'loc_js_66',
    nameBn: 'নারায়ণপুর, নারায়ণপুর ইউনিয়ন, চৌগাছা',
    nameEn: 'Narayanpur Union, Chougachha',
    searchKeywords:
      'Narayanpur Union, Narayonpur, Chougachha, Chowgacha, নারায়ণপুর, নারায়ণপুর ইউনিয়ন, চৌগাছা',
    upazilaKey: 'chougachha',
  },
  {
    id: 'loc_js_67',
    nameBn: 'জগদীশপুর, জগদীশপুর ইউনিয়ন, চৌগাছা',
    nameEn: 'Jagadishpur Union, Chougachha',
    searchKeywords:
      'Jagadishpur Union, Jogodishpur, Chougachha, Chowgacha, জগদীশপুর, জগদীশপুর ইউনিয়ন, চৌগাছা',
    upazilaKey: 'chougachha',
  },
  {
    id: 'loc_js_68',
    nameBn: 'পাতিবিলা, পাতিবিলা ইউনিয়ন, চৌগাছা',
    nameEn: 'Patibila Union, Chougachha',
    searchKeywords:
      'Patibila Union, Chougachha, Chowgacha, পাতিবিলা, পাতিবিলা ইউনিয়ন, চৌগাছা',
    upazilaKey: 'chougachha',
  },
  {
    id: 'loc_js_69',
    nameBn: 'হাকিমপুর, হাকিমপুর ইউনিয়ন, চৌগাছা',
    nameEn: 'Hakimpur Union, Chougachha',
    searchKeywords:
      'Hakimpur Union, Chougachha, Chowgacha, হাকিমপুর, হাকিমপুর ইউনিয়ন, চৌগাছা',
    upazilaKey: 'chougachha',
  },
  {
    id: 'loc_js_70',
    nameBn: 'চৌগাছা ইউনিয়ন, চৌগাছা',
    nameEn: 'Chougachha Union, Jessore',
    searchKeywords:
      'Chougachha Union, Chowgacha Union, Jessore, Jashore, চৌগাছা ইউনিয়ন, চৌগাছা',
    upazilaKey: 'chougachha',
  },

  // --- বাঘারপাড়া উপজেলা (Bagherpara) ---
  {
    id: 'loc_js_71',
    nameBn: 'বাঘারপাড়া বাজার / মোড়, বাঘারপাড়া',
    nameEn: 'Bagherpara Bazar, Bagharpara',
    searchKeywords:
      'Bagherpara Bazar, Bagharpara, Jessore, Jashore, বাঘারপাড়া বাজার, বাঘারপাড়া মোড়, বাঘারপাড়া',
    upazilaKey: 'bagherpara',
    lat: 23.2089,
    lng: 89.3497,
  },
  {
    id: 'loc_js_72',
    nameBn: 'জহুরপুর, জহুরপুর ইউনিয়ন, বাঘারপাড়া',
    nameEn: 'Jahurpur Union, Bagherpara',
    searchKeywords:
      'Jahurpur Union, Johurpur, Bagherpara, Bagharpara, জহুরপুর, জহুরপুর ইউনিয়ন, বাঘারপাড়া',
    upazilaKey: 'bagherpara',
  },
  {
    id: 'loc_js_73',
    nameBn: 'বন্দবিলা, বন্দবিলা ইউনিয়ন, বাঘারপাড়া',
    nameEn: 'Bandobila Union, Bagherpara',
    searchKeywords:
      'Bandobila Union, Bondobila, Bagherpara, Bagharpara, বন্দবিলা, বন্দবিলা ইউনিয়ন, বাঘারপাড়া',
    upazilaKey: 'bagherpara',
  },
  {
    id: 'loc_js_74',
    nameBn: 'ধোয়াইল, ধোয়াইল ইউনিয়ন, বাঘারপাড়া',
    nameEn: 'Dhuayil Union, Bagherpara',
    searchKeywords:
      'Dhuayil Union, Dhoail, Bagherpara, Bagharpara, ধোয়াইল, ধোয়াইল ইউনিয়ন, বাঘারপাড়া',
    upazilaKey: 'bagherpara',
  },
  {
    id: 'loc_js_75',
    nameBn: 'রায়পুর, রায়পুর ইউনিয়ন, বাঘারপাড়া',
    nameEn: 'Raipur Union, Bagherpara',
    searchKeywords:
      'Raipur Union, Raypur, Bagherpara, Bagharpara, রায়পুর, রায়পুর ইউনিয়ন, বাঘারপাড়া',
    upazilaKey: 'bagherpara',
  },
  {
    id: 'loc_js_76',
    nameBn: 'বাসুয়াড়ি, বাসুয়াড়ি ইউনিয়ন, বাঘারপাড়া',
    nameEn: 'Basuari Union, Bagherpara',
    searchKeywords:
      'Basuari Union, Basuadi, Bagherpara, Bagharpara, বাসুয়াড়ি, বাসুয়াড়ি ইউনিয়ন, বাঘারপাড়া',
    upazilaKey: 'bagherpara',
  },
  {
    id: 'loc_js_77',
    nameBn: 'দরাজহাট, দরাজহাট, বাঘারপাড়া',
    nameEn: 'Darajhat, Bagherpara',
    searchKeywords:
      'Darajhat, Dorajhat, Bagherpara, Bagharpara, দরাজহাট, বাঘারপাড়া',
    upazilaKey: 'bagherpara',
  },

  // --- অভয়নগর উপজেলা (Abhaynagar) ---
  {
    id: 'loc_js_78',
    nameBn: 'নওয়াপাড়া বাজার / ঘাট, অভয়নগর',
    nameEn: 'Noapara Bazar, Nawapara, Abhaynagar',
    searchKeywords:
      'Noapara Bazar, Nawapara, Abhaynagar, Jessore, Jashore, নওয়াপাড়া বাজার, নওয়াপাড়া ঘাট, অভয়নগর',
    upazilaKey: 'abhaynagar',
    lat: 23.0258,
    lng: 89.3922,
  },
  {
    id: 'loc_js_79',
    nameBn: 'প্রেমবাগ, প্রেমবাগ ইউনিয়ন, অভয়নগর',
    nameEn: 'Prembag Union, Abhaynagar',
    searchKeywords:
      'Prembag Union, Abhaynagar, Ovoynogor, Jessore, প্রেমবাগ, প্রেমবাগ ইউনিয়ন, অভয়নগর',
    upazilaKey: 'abhaynagar',
  },
  {
    id: 'loc_js_80',
    nameBn: 'সুন্দলী, সুন্দলী ইউনিয়ন, অভয়নগর',
    nameEn: 'Sundoli Union, Abhaynagar',
    searchKeywords:
      'Sundoli Union, Sundali, Abhaynagar, Ovoynogor, সুন্দলী, সুন্দলী ইউনিয়ন, অভয়নগর',
    upazilaKey: 'abhaynagar',
  },
  {
    id: 'loc_js_81',
    nameBn: 'চলিশিয়া, চলিশিয়া ইউনিয়ন, অভয়নগর',
    nameEn: 'Chalishia Union, Abhaynagar',
    searchKeywords:
      'Chalishia Union, Cholishia, Abhaynagar, Ovoynogor, চলিশিয়া, চলিশিয়া ইউনিয়ন, অভয়নগর',
    upazilaKey: 'abhaynagar',
  },
  {
    id: 'loc_js_82',
    nameBn: 'পায়রা, পায়রা ইউনিয়ন, অভয়নগর',
    nameEn: 'Payra Union, Abhaynagar',
    searchKeywords:
      'Payra Union, Paira, Abhaynagar, Ovoynogor, পায়রা, পায়রা ইউনিয়ন, অভয়নগর',
    upazilaKey: 'abhaynagar',
  },
  {
    id: 'loc_js_83',
    nameBn: 'শ্রীধরপুর, শ্রীধরপুর ইউনিয়ন, অভয়নগর',
    nameEn: 'Sreedharpur Union, Abhaynagar',
    searchKeywords:
      'Sreedharpur Union, Sridharpur, Abhaynagar, Ovoynogor, শ্রীধরপুর, শ্রীধরপুর ইউনিয়ন, অভয়নগর',
    upazilaKey: 'abhaynagar',
  },
  {
    id: 'loc_js_84',
    nameBn: 'বাঘুটিয়া, বাঘুটিয়া ইউনিয়ন, অভয়নগর',
    nameEn: 'Baghutia Union, Abhaynagar',
    searchKeywords:
      'Baghutia Union, Baghutiya, Abhaynagar, Ovoynogor, বাঘুটিয়া, বাঘুটিয়া ইউনিয়ন, অভয়নগর',
    upazilaKey: 'abhaynagar',
  },
  {
    id: 'loc_js_85',
    nameBn: 'শুভরাড়া, শুভরাড়া ইউনিয়ন, অভয়নগর',
    nameEn: 'Shubharara Union, Abhaynagar',
    searchKeywords:
      'Shubharara Union, Subharara, Abhaynagar, Ovoynogor, শুভরাড়া, শুভরাড়া ইউনিয়ন, অভয়নগর',
    upazilaKey: 'abhaynagar',
  },
  {
    id: 'loc_js_86',
    nameBn: 'সিদ্ধিপাশা, সিদ্ধিপাশা ইউনিয়ন, অভয়নগর',
    nameEn: 'Siddhipasha Union, Abhaynagar',
    searchKeywords:
      'Siddhipasha Union, Siddhipasa, Abhaynagar, Ovoynogor, সিদ্ধিপাশা, সিদ্ধিপাশা ইউনিয়ন, অভয়নগর',
    upazilaKey: 'abhaynagar',
  },
];

const SEED_BASE_TS = 1700100000000;

export const JESSORE_86_LOCATIONS: CustomLocation[] = RAW_JESSORE_86.map((item, idx) => {
  const meta = UPAZILA_META[item.upazilaKey];
  const [baseLat, baseLng] = meta.center;
  const angle = ((idx * 137.5) % 360) * (Math.PI / 180);
  const radius = 0.004 + (idx % 6) * 0.0022;
  const lat = Number((item.lat ?? baseLat + Math.sin(angle) * radius).toFixed(4));
  const lng = Number((item.lng ?? baseLng + Math.cos(angle) * radius).toFixed(4));
  const ts = SEED_BASE_TS - idx * 60000;

  return {
    id: item.id,
    nameBn: item.nameBn,
    nameEn: item.nameEn,
    searchKeywords: item.searchKeywords,
    upazila: meta.upazilaBn,
    district: 'যশোর',
    lat,
    lng,
    ...(item.landmarkNote ? { landmarkNote: item.landmarkNote } : {}),
    active: true,
    createdAt: ts,
    updatedAt: ts,
  };
});

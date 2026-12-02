import { CustomLocation } from '../types';

type RawRegionalSeed = {
  id: string;
  nameBn: string;
  nameEn: string;
  searchKeywords: string;
  upazila: string;
  district: 'নড়াইল' | 'খুলনা' | 'গোপালগঞ্জ';
  lat: number;
  lng: number;
};

const RAW_REGIONAL_41: RawRegionalSeed[] = [
  // --- নড়াইল সদর ও কালিয়া উপজেলা (Narail Sadar & Kalia Upazilas - নড়াইল জেলা) ---
  {
    id: 'loc_nr_01',
    nameBn: 'নড়াইল শহর / রূপগঞ্জ বাজার, নড়াইল সদর',
    nameEn: 'Narail Town, Norail, Rupganj Bazar',
    searchKeywords:
      'Narail Town, Norail, Rupganj Bazar, Rupgonj, Narail Sadar, নড়াইল শহর, রূপগঞ্জ বাজার, নড়াইল সদর',
    upazila: 'নড়াইল সদর',
    district: 'নড়াইল',
    lat: 23.1605,
    lng: 89.5122,
  },
  {
    id: 'loc_nr_02',
    nameBn: 'তুলারামপুর, তুলারামপুর ইউনিয়ন, নড়াইল সদর',
    nameEn: 'Tularampur Union, Narail Sadar',
    searchKeywords:
      'Tularampur Union, Tularampur, Narail Sadar, Norail, তুলারামপুর, তুলারামপুর ইউনিয়ন, নড়াইল সদর',
    upazila: 'নড়াইল সদর',
    district: 'নড়াইল',
    lat: 23.1985,
    lng: 89.4955,
  },
  {
    id: 'loc_nr_03',
    nameBn: 'ভদ্রবিলা, ভদ্রবিলা ইউনিয়ন, নড়াইল সদর',
    nameEn: 'Bhadrabila Union, Narail Sadar',
    searchKeywords:
      'Bhadrabila Union, Bhadrobila, Narail Sadar, Norail, ভদ্রবিলা, ভদ্রবিলা ইউনিয়ন, নড়াইল সদর',
    upazila: 'নড়াইল সদর',
    district: 'নড়াইল',
    lat: 23.1325,
    lng: 89.5485,
  },
  {
    id: 'loc_nr_04',
    nameBn: 'শাহাবাদ, শাহাবাদ ইউনিয়ন, নড়াইল সদর',
    nameEn: 'Shahabad Union, Narail Sadar',
    searchKeywords:
      'Shahabad Union, Sahabad, Narail Sadar, Norail, শাহাবাদ, শাহাবাদ ইউনিয়ন, নড়াইল সদর',
    upazila: 'নড়াইল সদর',
    district: 'নড়াইল',
    lat: 23.2185,
    lng: 89.5205,
  },
  {
    id: 'loc_nr_05',
    nameBn: 'মাইজপাড়া বাজার, মাইজপাড়া ইউনিয়ন, নড়াইল সদর',
    nameEn: 'Maijpara Bazar, Majpara Union',
    searchKeywords:
      'Maijpara Bazar, Majpara Union, Maizpara, Narail Sadar, Norail, মাইজপাড়া বাজার, নড়াইল সদর',
    upazila: 'নড়াইল সদর',
    district: 'নড়াইল',
    lat: 23.2265,
    lng: 89.4505,
  },
  {
    id: 'loc_nr_06',
    nameBn: 'কলোড়া, কলোড়া ইউনিয়ন, নড়াইল সদর',
    nameEn: 'Kolora Union, Narail Sadar',
    searchKeywords:
      'Kolora Union, Kalora, Narail Sadar, Norail, কলোড়া, কলোড়া ইউনিয়ন, নড়াইল সদর',
    upazila: 'নড়াইল সদর',
    district: 'নড়াইল',
    lat: 23.1205,
    lng: 89.4885,
  },
  {
    id: 'loc_nr_07',
    nameBn: 'আউড়িয়া, আউড়িয়া ইউনিয়ন, নড়াইল সদর',
    nameEn: 'Auria Union, Narail Sadar',
    searchKeywords:
      'Auria Union, Auriya, Narail Sadar, Norail, আউড়িয়া, আউড়িয়া ইউনিয়ন, নড়াইল সদর',
    upazila: 'নড়াইল সদর',
    district: 'নড়াইল',
    lat: 23.1485,
    lng: 89.5325,
  },
  {
    id: 'loc_nr_08',
    nameBn: 'কালিয়া বাজার / মোড়, কালিয়া',
    nameEn: 'Kalia Bazar, Kaliya, Narail',
    searchKeywords:
      'Kalia Bazar, Kaliya, Narail, Norail, কালিয়া বাজার, কালিয়া মোড়, কালিয়া, নড়াইল',
    upazila: 'কালিয়া',
    district: 'নড়াইল',
    lat: 23.0425,
    lng: 89.6285,
  },
  {
    id: 'loc_nr_09',
    nameBn: 'বড়দিয়া বাজার, বড়দিয়া, কালিয়া',
    nameEn: 'Baradia Bazar, Borodiya, Kalia',
    searchKeywords:
      'Baradia Bazar, Borodiya, Bordia, Kalia, Narail, বড়দিয়া বাজার, বড়দিয়া, কালিয়া',
    upazila: 'কালিয়া',
    district: 'নড়াইল',
    lat: 23.0255,
    lng: 89.6855,
  },
  {
    id: 'loc_nr_10',
    nameBn: 'পহরডাঙ্গা, পহরডাঙ্গা ইউনিয়ন, কালিয়া',
    nameEn: 'Pahardanga Union, Kalia, Narail',
    searchKeywords:
      'Pahardanga Union, Pohordanga, Kalia, Narail, পহরডাঙ্গা, পহরডাঙ্গা ইউনিয়ন, কালিয়া',
    upazila: 'কালিয়া',
    district: 'নড়াইল',
    lat: 23.0825,
    lng: 89.6985,
  },
  {
    id: 'loc_nr_11',
    nameBn: 'পেড়লী, পেড়লী ইউনিয়ন, কালিয়া',
    nameEn: 'Perli Union, Kalia, Narail',
    searchKeywords:
      'Perli Union, Peroli, Kalia, Narail, পেড়লী, পেড়লী ইউনিয়ন, কালিয়া',
    upazila: 'কালিয়া',
    district: 'নড়াইল',
    lat: 23.0765,
    lng: 89.5755,
  },
  {
    id: 'loc_nr_12',
    nameBn: 'হামিদপুর, হামিদপুর ইউনিয়ন, কালিয়া',
    nameEn: 'Hamidpur Union, Kalia, Narail',
    searchKeywords:
      'Hamidpur Union, Kalia, Narail, হামিদপুর, হামিদপুর ইউনিয়ন, কালিয়া',
    upazila: 'কালিয়া',
    district: 'নড়াইল',
    lat: 23.0485,
    lng: 89.5685,
  },
  {
    id: 'loc_nr_13',
    nameBn: 'সালামাবাদ, সালামাবাদ ইউনিয়ন, কালিয়া',
    nameEn: 'Salamabad Union, Kalia, Narail',
    searchKeywords:
      'Salamabad Union, Kalia, Narail, সালামাবাদ, সালামাবাদ ইউনিয়ন, কালিয়া',
    upazila: 'কালিয়া',
    district: 'নড়াইল',
    lat: 23.0355,
    lng: 89.6125,
  },
  {
    id: 'loc_nr_14',
    nameBn: 'পুরুলিয়া, পুরুলিয়া ইউনিয়ন, কালিয়া',
    nameEn: 'Purulia Union, Kalia, Narail',
    searchKeywords:
      'Purulia Union, Puruliya, Kalia, Narail, পুরুলিয়া, পুরুলিয়া ইউনিয়ন, কালিয়া',
    upazila: 'কালিয়া',
    district: 'নড়াইল',
    lat: 23.0055,
    lng: 89.6555,
  },
  {
    id: 'loc_nr_15',
    nameBn: 'খাসিয়াল, খাসিয়াল ইউনিয়ন, কালিয়া',
    nameEn: 'Khasial Union, Kalia, Narail',
    searchKeywords:
      'Khasial Union, Khashial, Kalia, Narail, খাসিয়াল, খাসিয়াল ইউনিয়ন, কালিয়া',
    upazila: 'কালিয়া',
    district: 'নড়াইল',
    lat: 23.0585,
    lng: 89.7085,
  },
  {
    id: 'loc_nr_16',
    nameBn: 'বাবরা হাচলা, বাবরা হাচলা ইউনিয়ন, কালিয়া',
    nameEn: 'Babra Hachla Union, Kalia, Narail',
    searchKeywords:
      'Babra Hachla Union, Babra Hasla, Kalia, Narail, বাবরা হাচলা, বাবরা হাচলা ইউনিয়ন, কালিয়া',
    upazila: 'কালিয়া',
    district: 'নড়াইল',
    lat: 23.0655,
    lng: 89.5985,
  },

  // --- খুলনা জেলা (Khulna District) ---
  {
    id: 'loc_kh_01',
    nameBn: 'খুলনা শহর / শিববাড়ি মোড়, খুলনা',
    nameEn: 'Khulna City, Shib Bari Mor, Khulna Sadar',
    searchKeywords:
      'Khulna City, Shib Bari Mor, Shibbari, Khulna Sadar, খুলনা শহর, শিববাড়ি মোড়, খুলনা',
    upazila: 'খুলনা সদর',
    district: 'খুলনা',
    lat: 22.82,
    lng: 89.55,
  },
  {
    id: 'loc_kh_02',
    nameBn: 'রয়েল চত্বর / ডাকবাংলো মোড়, খুলনা',
    nameEn: 'Royal Chattar, Dakbangla Mor, Khulna',
    searchKeywords:
      'Royal Chattar, Dakbangla Mor, Dakbanglow, Khulna, রয়েল চত্বর, ডাকবাংলো মোড়, খুলনা',
    upazila: 'খুলনা সদর',
    district: 'খুলনা',
    lat: 22.8152,
    lng: 89.5632,
  },
  {
    id: 'loc_kh_03',
    nameBn: 'সোনাডাঙ্গা বাস টার্মিনাল, খুলনা',
    nameEn: 'Sonadanga Bus Terminal, Khulna',
    searchKeywords:
      'Sonadanga Bus Terminal, Sonadanga, Khulna, সোনাডাঙ্গা বাস টার্মিনাল, খুলনা',
    upazila: 'সোনাডাঙ্গা',
    district: 'খুলনা',
    lat: 22.8228,
    lng: 89.5396,
  },
  {
    id: 'loc_kh_04',
    nameBn: 'খুলনা রেলওয়ে স্টেশন / ময়লাপোতা, খুলনা',
    nameEn: 'Khulna Railway Station, Moylapota',
    searchKeywords:
      'Khulna Railway Station, Moylapota, Moilapota, Khulna, খুলনা রেলওয়ে স্টেশন, ময়লাপোতা, খুলনা',
    upazila: 'খুলনা সদর',
    district: 'খুলনা',
    lat: 22.8098,
    lng: 89.5612,
  },
  {
    id: 'loc_kh_05',
    nameBn: 'দৌলতপুর বাজার / মোড়, খুলনা',
    nameEn: 'Daulatpur Bazar, Doulotpur, Khulna',
    searchKeywords:
      'Daulatpur Bazar, Doulotpur, Khulna, দৌলতপুর বাজার, দৌলতপুর মোড়, খুলনা',
    upazila: 'দৌলতপুর',
    district: 'খুলনা',
    lat: 22.8781,
    lng: 89.5174,
  },
  {
    id: 'loc_kh_06',
    nameBn: 'খালিশপুর, খালিশপুর থানা এলাকা, খুলনা',
    nameEn: 'Khalishpur, Khulna',
    searchKeywords:
      'Khalishpur, Khalispur, Khulna, খালিশপুর, খালিশপুর থানা এলাকা, খুলনা',
    upazila: 'খালিশপুর',
    district: 'খুলনা',
    lat: 22.852,
    lng: 89.538,
  },
  {
    id: 'loc_kh_07',
    nameBn: 'ফুলতলা বাজার / মোড়, ফুলতলা, খুলনা',
    nameEn: 'Phultala Bazar, Fultala, Khulna',
    searchKeywords:
      'Phultala Bazar, Fultala, Khulna, ফুলতলা বাজার, ফুলতলা মোড়, ফুলতলা, খুলনা',
    upazila: 'ফুলতলা',
    district: 'খুলনা',
    lat: 22.9711,
    lng: 89.4556,
  },
  {
    id: 'loc_kh_08',
    nameBn: 'ডুমুরিয়া বাজার / মোড়, ডুমুরিয়া, খুলনা',
    nameEn: 'Dumuria Bazar, Dumuriya, Khulna',
    searchKeywords:
      'Dumuria Bazar, Dumuriya, Khulna, ডুমুরিয়া বাজার, ডুমুরিয়া মোড়, ডুমুরিয়া, খুলনা',
    upazila: 'ডুমুরিয়া',
    district: 'খুলনা',
    lat: 22.8083,
    lng: 89.4236,
  },
  {
    id: 'loc_kh_09',
    nameBn: 'চুকনগর বাজার, ডুমুরিয়া, খুলনা',
    nameEn: 'Chuknagar Bazar, Dumuria, Khulna',
    searchKeywords:
      'Chuknagar Bazar, Chuknogor, Dumuria, Khulna, চুকনগর বাজার, ডুমুরিয়া, খুলনা',
    upazila: 'ডুমুরিয়া',
    district: 'খুলনা',
    lat: 22.833,
    lng: 89.327,
  },
  {
    id: 'loc_kh_10',
    nameBn: 'রূপসা ঘাট / বাজার, রূপসা, খুলনা',
    nameEn: 'Rupsha Ghat, Rupsha Bazar, Khulna',
    searchKeywords:
      'Rupsha Ghat, Rupsha Bazar, Rupsa, Khulna, রূপসা ঘাট, রূপসা বাজার, রূপসা, খুলনা',
    upazila: 'রূপসা',
    district: 'খুলনা',
    lat: 22.806,
    lng: 89.588,
  },
  {
    id: 'loc_kh_11',
    nameBn: 'বটিয়াঘাটা বাজার / মোড়, বটিয়াঘাটা, খুলনা',
    nameEn: 'Batiaghata Bazar, Khulna',
    searchKeywords:
      'Batiaghata Bazar, Botiyaghata, Khulna, বটিয়াঘাটা বাজার, বটিয়াঘাটা মোড়, খুলনা',
    upazila: 'বটিয়াঘাটা',
    district: 'খুলনা',
    lat: 22.7422,
    lng: 89.5186,
  },
  {
    id: 'loc_kh_12',
    nameBn: 'তেরখাদা বাজার / মোড়, তেরখাদা, খুলনা',
    nameEn: 'Terokhada Bazar, Terkhada, Khulna',
    searchKeywords:
      'Terokhada Bazar, Terkhada, Khulna, তেরখাদা বাজার, তেরখাদা মোড়, তেরখাদা, খুলনা',
    upazila: 'তেরখাদা',
    district: 'খুলনা',
    lat: 22.9422,
    lng: 89.6694,
  },
  {
    id: 'loc_kh_13',
    nameBn: 'দাকোপ / চালনা বাজার, দাকোপ, খুলনা',
    nameEn: 'Dacope, Chalna Bazar, Khulna',
    searchKeywords:
      'Dacope, Dakop, Chalna Bazar, Khulna, দাকোপ, চালনা বাজার, খুলনা',
    upazila: 'দাকোপ',
    district: 'খুলনা',
    lat: 22.5872,
    lng: 89.5122,
  },
  {
    id: 'loc_kh_14',
    nameBn: 'কয়রা বাজার / মোড়, কয়রা, খুলনা',
    nameEn: 'Koyra Bazar, Koira, Khulna',
    searchKeywords:
      'Koyra Bazar, Koira, Khulna, কয়রা বাজার, কয়রা মোড়, কয়রা, খুলনা',
    upazila: 'কয়রা',
    district: 'খুলনা',
    lat: 22.3417,
    lng: 89.3,
  },
  {
    id: 'loc_kh_15',
    nameBn: 'পাইকগাছা বাজার / মোড়, পাইকগাছা, খুলনা',
    nameEn: 'Paikgachha Bazar, Paikgacha, Khulna',
    searchKeywords:
      'Paikgachha Bazar, Paikgacha, Khulna, পাইকগাছা বাজার, পাইকগাছা মোড়, পাইকগাছা, খুলনা',
    upazila: 'পাইকগাছা',
    district: 'খুলনা',
    lat: 22.5889,
    lng: 89.3361,
  },

  // --- গোপালগঞ্জ জেলা (Gopalganj District) ---
  {
    id: 'loc_gp_01',
    nameBn: 'গোপালগঞ্জ শহর / চৌরঙ্গী মোড়, গোপালগঞ্জ',
    nameEn: 'Gopalganj Town, Chowrangi Mor',
    searchKeywords:
      'Gopalganj Town, Chowrangi Mor, Chourangi, Gopalganj Sadar, গোপালগঞ্জ শহর, চৌরঙ্গী মোড়, গোপালগঞ্জ',
    upazila: 'গোপালগঞ্জ সদর',
    district: 'গোপালগঞ্জ',
    lat: 23.0051,
    lng: 89.8266,
  },
  {
    id: 'loc_gp_02',
    nameBn: 'গোপালগঞ্জ বাস স্ট্যান্ড / লঞ্চ ঘাট, গোপালগঞ্জ',
    nameEn: 'Gopalganj Bus Stand, Launch Ghat',
    searchKeywords:
      'Gopalganj Bus Stand, Launch Ghat, Gopalganj, গোপালগঞ্জ বাস স্ট্যান্ড, লঞ্চ ঘাট, গোপালগঞ্জ',
    upazila: 'গোপালগঞ্জ সদর',
    district: 'গোপালগঞ্জ',
    lat: 23.0085,
    lng: 89.821,
  },
  {
    id: 'loc_gp_03',
    nameBn: 'কোটালীপাড়া বাজার / মোড়, কোটালীপাড়া, গোপালগঞ্জ',
    nameEn: 'Kotalipara Bazar, Kotwalipara, Gopalganj',
    searchKeywords:
      'Kotalipara Bazar, Kotwalipara, Gopalganj, কোটালীপাড়া বাজার, কোটালীপাড়া মোড়, গোপালগঞ্জ',
    upazila: 'কোটালীপাড়া',
    district: 'গোপালগঞ্জ',
    lat: 22.9769,
    lng: 89.9853,
  },
  {
    id: 'loc_gp_04',
    nameBn: 'ঘাগোর বাজার, কোটালীপাড়া, গোপালগঞ্জ',
    nameEn: 'Ghagor Bazar, Kotalipara, Gopalganj',
    searchKeywords:
      'Ghagor Bazar, Kotalipara, Kotwalipara, Gopalganj, ঘাগোর বাজার, কোটালীপাড়া, গোপালগঞ্জ',
    upazila: 'কোটালীপাড়া',
    district: 'গোপালগঞ্জ',
    lat: 22.984,
    lng: 89.992,
  },
  {
    id: 'loc_gp_05',
    nameBn: 'টুঙ্গিপাড়া বাজার / সমাধিসৌধ এলাকা, টুঙ্গিপাড়া, গোপালগঞ্জ',
    nameEn: 'Tungipara Bazar, Tongipara, Gopalganj',
    searchKeywords:
      'Tungipara Bazar, Tongipara, Gopalganj, টুঙ্গিপাড়া বাজার, সমাধিসৌধ, টুঙ্গিপাড়া, গোপালগঞ্জ',
    upazila: 'টুঙ্গিপাড়া',
    district: 'গোপালগঞ্জ',
    lat: 22.8992,
    lng: 89.8836,
  },
  {
    id: 'loc_gp_06',
    nameBn: 'পাটগাতী বাজার / মোড়, টুঙ্গিপাড়া, গোপালগঞ্জ',
    nameEn: 'Patgati Bazar, Tungipara, Gopalganj',
    searchKeywords:
      'Patgati Bazar, Patgathi, Tungipara, Tongipara, Gopalganj, পাটগাতী বাজার, টুঙ্গিপাড়া, গোপালগঞ্জ',
    upazila: 'টুঙ্গিপাড়া',
    district: 'গোপালগঞ্জ',
    lat: 22.8915,
    lng: 89.878,
  },
  {
    id: 'loc_gp_07',
    nameBn: 'মুকসুদপুর বাজার / মোড়, মুকসুদপুর, গোপালগঞ্জ',
    nameEn: 'Muksudpur Bazar, Moksedpur, Gopalganj',
    searchKeywords:
      'Muksudpur Bazar, Moksedpur, Gopalganj, মুকসুদপুর বাজার, মুকসুদপুর মোড়, মুকসুদপুর, গোপালগঞ্জ',
    upazila: 'মুকসুদপুর',
    district: 'গোপালগঞ্জ',
    lat: 23.3119,
    lng: 89.8736,
  },
  {
    id: 'loc_gp_08',
    nameBn: 'সিন্দিয়াঘাট / টেকেরহাট সংলগ্ন এলাকা, মুকসুদপুর, গোপালগঞ্জ',
    nameEn: 'Sindiaghat, Tekerhat Area, Muksudpur',
    searchKeywords:
      'Sindiaghat, Tekerhat Area, Muksudpur, Gopalganj, সিন্দিয়াঘাট, টেকেরহাট, মুকসুদপুর, গোপালগঞ্জ',
    upazila: 'মুকসুদপুর',
    district: 'গোপালগঞ্জ',
    lat: 23.226,
    lng: 89.954,
  },
  {
    id: 'loc_gp_09',
    nameBn: 'কাঁঠালবাড়ী / গোহালা, গোপালগঞ্জ সদর',
    nameEn: 'Kathalbari, Gohala, Gopalganj Sadar',
    searchKeywords:
      'Kathalbari, Gohala, Gopalganj Sadar, কাঁঠালবাড়ী, গোহালা, গোপালগঞ্জ সদর, গোপালগঞ্জ',
    upazila: 'গোপালগঞ্জ সদর',
    district: 'গোপালগঞ্জ',
    lat: 23.128,
    lng: 89.856,
  },
  {
    id: 'loc_gp_10',
    nameBn: 'উরফি / বৌলতলী, গোপালগঞ্জ',
    nameEn: 'Urfi, Boultoli, Gopalganj',
    searchKeywords:
      'Urfi, Boultoli, Boultali, Gopalganj, উরফি, বৌলতলী, গোপালগঞ্জ',
    upazila: 'গোপালগঞ্জ সদর',
    district: 'গোপালগঞ্জ',
    lat: 23.058,
    lng: 89.878,
  },
];

const SEED_BASE_TS = 1700200000000;

export const REGIONAL_41_LOCATIONS: CustomLocation[] = RAW_REGIONAL_41.map((item, idx) => {
  const ts = SEED_BASE_TS - idx * 60000;
  return {
    id: item.id,
    nameBn: item.nameBn,
    nameEn: item.nameEn,
    searchKeywords: item.searchKeywords,
    upazila: item.upazila,
    district: item.district,
    lat: item.lat,
    lng: item.lng,
    active: true,
    createdAt: ts,
    updatedAt: ts,
  };
});

import {
  CommissionMode,
  CommissionPayment,
  CustomLocation,
  Driver,
  FaresZonesConfig,
  Ride,
  User,
  VehicleFare,
  VehicleType,
  Zone,
} from '../types';
import { getPointLatLng, haversineDistanceKm } from '../utils/narailGeo';
export { haversineDistanceKm };
import { LOHAGARA_97_LOCATIONS } from './lohagaraLocations';
import { JESSORE_86_LOCATIONS } from './jessoreLocations';
import { REGIONAL_41_LOCATIONS } from './regionalLocations';

export const VEHICLE_TYPES: VehicleType[] = [
  'ভ্যান',
  'ইজিবাইক',
  'মটরবাইক',
  'প্রাইভেট কার',
  'এ্যাম্বুলেন্স',
];

export const SERVICE_AREAS = [
  'লোহাগড়া',
  'নড়াইল সদর',
  'কালিয়া',
  'যশোর',
  'খুলনা',
  'গোপালগঞ্জ',
  'অন্যান্য',
] as const;

export const DEFAULT_FARES: VehicleFare[] = [
  {
    vehicleType: 'ভ্যান',
    nameEn: 'Van',
    baseFare: 20,
    perKmRate: 12,
    minFare: 20,
    adjustmentPercent: 0,
    extraCharge: 0,
    etaMinutes: 4,
    capacity: '২ জন · 2 Seats',
  },
  {
    vehicleType: 'ইজিবাইক',
    nameEn: 'Easybike',
    baseFare: 25,
    perKmRate: 15,
    minFare: 25,
    adjustmentPercent: 0,
    extraCharge: 0,
    etaMinutes: 3,
    capacity: '৪ জন · 4 Seats',
  },
  {
    vehicleType: 'মটরবাইক',
    nameEn: 'Motorbike',
    baseFare: 35,
    perKmRate: 20,
    minFare: 35,
    adjustmentPercent: 0,
    extraCharge: 0,
    etaMinutes: 2,
    capacity: '১ জন · 1 Seat',
  },
  {
    vehicleType: 'প্রাইভেট কার',
    nameEn: 'Private Car',
    baseFare: 120,
    perKmRate: 45,
    minFare: 150,
    adjustmentPercent: 0,
    extraCharge: 0,
    etaMinutes: 6,
    capacity: '৪ জন · AC Car',
  },
  {
    vehicleType: 'এ্যাম্বুলেন্স',
    nameEn: 'Ambulance',
    baseFare: 300,
    perKmRate: 60,
    minFare: 350,
    adjustmentPercent: 0,
    extraCharge: 0,
    etaMinutes: 5,
    capacity: 'জরুরি সেবা · Emergency',
    isEmergency: true,
  },
];

// শুধুমাত্র নড়াইল জেলার ৩টি উপজেলার মোট ৩৯টি ইউনিয়ন পরিষদ ও এলাকার মোড়/বাজার
export const DEFAULT_ZONES: Zone[] = [
  // ==========================================
  // ১. নড়াইল সদর উপজেলা (১৩টি ইউনিয়ন)
  // ==========================================
  {
    id: 'narail_maizpara',
    nameBn: 'মাইজপাড়া',
    nameEn: 'Maizpara Union',
    upazila: 'নড়াইল সদর',
    active: true,
    points: [
      { id: 'mzp_1', nameBn: 'মাইজপাড়া বাজার', nameEn: 'Maizpara Bazar', x: 50, y: 48 },
      { id: 'mzp_2', nameBn: 'ইছামতি মোড়', nameEn: 'Ichhamati More', x: 68, y: 32 },
      { id: 'mzp_3', nameBn: 'দত্তপাড়া মোড়', nameEn: 'Dattapara More', x: 30, y: 34 },
      { id: 'mzp_4', nameBn: 'মাইজপাড়া ডিগ্রি কলেজ', nameEn: 'Maizpara College', x: 74, y: 68 },
      { id: 'mzp_5', nameBn: 'চারিখাদা বাজার', nameEn: 'Charikhada Bazar', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_habkhali',
    nameBn: 'হবখালী',
    nameEn: 'Habkhali Union',
    upazila: 'নড়াইল সদর',
    active: true,
    points: [
      { id: 'hbk_1', nameBn: 'হবখালী বাজার', nameEn: 'Habkhali Bazar', x: 48, y: 48 },
      { id: 'hbk_2', nameBn: 'মমিনপুর মোড়', nameEn: 'Mominpur More', x: 66, y: 32 },
      { id: 'hbk_3', nameBn: 'তারাউদাসপুর মোড়', nameEn: 'Taraudaspur More', x: 30, y: 34 },
      { id: 'hbk_4', nameBn: 'হবখালী ইউনিয়ন পরিষদ', nameEn: 'Habkhali UP', x: 74, y: 68 },
      { id: 'hbk_5', nameBn: 'হবখালী ঘাট', nameEn: 'Habkhali Ghat', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_chandibarpur',
    nameBn: 'চন্ডিবরপুর',
    nameEn: 'Chandibarpur Union',
    upazila: 'নড়াইল সদর',
    active: true,
    points: [
      { id: 'cnd_1', nameBn: 'চন্ডিবরপুর বাজার', nameEn: 'Chandibarpur Bazar', x: 50, y: 48 },
      { id: 'cnd_2', nameBn: 'গোবরা মোড়', nameEn: 'Gobra More', x: 68, y: 34 },
      { id: 'cnd_3', nameBn: 'চন্ডিবরপুর স্কুল রোড', nameEn: 'School Road', x: 30, y: 32 },
      { id: 'cnd_4', nameBn: 'নড়াইল সদর সংযোগ', nameEn: 'Sadar Link Road', x: 74, y: 68 },
      { id: 'cnd_5', nameBn: 'চাকই মোড়', nameEn: 'Chakoi More', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_auria',
    nameBn: 'আউড়িয়া',
    nameEn: 'Auria Union',
    upazila: 'নড়াইল সদর',
    active: true,
    points: [
      { id: 'aur_1', nameBn: 'আউড়িয়া বাজার', nameEn: 'Auria Bazar', x: 50, y: 48 },
      { id: 'aur_2', nameBn: 'রূপগঞ্জ বাজার (পৌর সংযোগ)', nameEn: 'Rupganj Bazar', x: 68, y: 34 },
      { id: 'aur_3', nameBn: 'আউড়িয়া মোড়', nameEn: 'Auria More', x: 32, y: 32 },
      { id: 'aur_4', nameBn: 'চিত্রা ঘাট', nameEn: 'Chitra Ghat', x: 74, y: 66 },
      { id: 'aur_5', nameBn: 'পুরুলিয়া পাড়া মোড়', nameEn: 'Purulia Para More', x: 24, y: 68 },
    ],
  },
  {
    id: 'narail_shahabad',
    nameBn: 'শাহাবাদ',
    nameEn: 'Shahabad Union',
    upazila: 'নড়াইল সদর',
    active: true,
    points: [
      { id: 'shb_1', nameBn: 'শাহাবাদ বাজার', nameEn: 'Shahabad Bazar', x: 48, y: 48 },
      { id: 'shb_2', nameBn: 'নাকশী মোড়', nameEn: 'Nakshi More', x: 68, y: 32 },
      { id: 'shb_3', nameBn: 'নাকশী-মাদ্রাসা বাজার', nameEn: 'Nakshi Madrasa Bazar', x: 30, y: 34 },
      { id: 'shb_4', nameBn: 'শাহাবাদ ইউনিয়ন পরিষদ', nameEn: 'Shahabad UP', x: 74, y: 68 },
      { id: 'shb_5', nameBn: 'ধোপাখোলা মোড়', nameEn: 'Dhopakhola More', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_tularampur',
    nameBn: 'তুলারামপুর',
    nameEn: 'Tularampur Union',
    upazila: 'নড়াইল সদর',
    active: true,
    points: [
      { id: 'tul_1', nameBn: 'তুলারামপুর হাট ও বাজার', nameEn: 'Tularampur Bazar', x: 48, y: 48 },
      { id: 'tul_2', nameBn: 'মালিডাঙ্গা মালি বাজার', nameEn: 'Malidanga Bazar', x: 66, y: 34 },
      { id: 'tul_3', nameBn: 'গাবতলা বাজার', nameEn: 'Gabtala Bazar', x: 30, y: 32 },
      { id: 'tul_4', nameBn: 'তুলারামপুর হাইওয়ে মোড়', nameEn: 'Highway More', x: 74, y: 68 },
      { id: 'tul_5', nameBn: 'পেড়লী রোড ক্রসিং', nameEn: 'Perli Road Crossing', x: 26, y: 68 },
    ],
  },
  {
    id: 'narail_sheikhati',
    nameBn: 'শেখহাটী',
    nameEn: 'Sheikhati Union',
    upazila: 'নড়াইল সদর',
    active: true,
    points: [
      { id: 'shk_1', nameBn: 'শেখহাটী বাজার', nameEn: 'Sheikhati Bazar', x: 50, y: 48 },
      { id: 'shk_2', nameBn: 'চাকই বাজার', nameEn: 'Chakoi Bazar', x: 68, y: 32 },
      { id: 'shk_3', nameBn: 'শেখহাটী কলেজ মোড়', nameEn: 'College More', x: 30, y: 34 },
      { id: 'shk_4', nameBn: 'যশোর-নড়াইল রোড ক্রসিং', nameEn: 'Jashore-Narail Crossing', x: 74, y: 68 },
      { id: 'shk_5', nameBn: 'শেখহাটী ঘাট', nameEn: 'Sheikhati Ghat', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_kalora',
    nameBn: 'কলোড়া',
    nameEn: 'Kalora Union',
    upazila: 'নড়াইল সদর',
    active: true,
    points: [
      { id: 'klr_1', nameBn: 'কলোড়া বাজার', nameEn: 'Kalora Bazar', x: 48, y: 48 },
      { id: 'klr_2', nameBn: 'গোবরা হাট', nameEn: 'Gobra Hat', x: 68, y: 34 },
      { id: 'klr_3', nameBn: 'আগদিয়া মোড়', nameEn: 'Agdia More', x: 30, y: 32 },
      { id: 'klr_4', nameBn: 'আগদিয়ারচর ঘাট', nameEn: 'Agdiarchar Ghat', x: 74, y: 68 },
      { id: 'klr_5', nameBn: 'গোবরা রেল ক্রসিং', nameEn: 'Gobra Rail Crossing', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_singasholpur',
    nameBn: 'সিঙ্গাশোলপুর',
    nameEn: 'Singasholpur Union',
    upazila: 'নড়াইল সদর',
    active: true,
    points: [
      { id: 'sng_1', nameBn: 'সিঙ্গাশোলপুর বাজার', nameEn: 'Singasholpur Bazar', x: 50, y: 48 },
      { id: 'sng_2', nameBn: 'রামচন্দ্রপুর মোড়', nameEn: 'Ramchandrapur More', x: 68, y: 34 },
      { id: 'sng_3', nameBn: 'মহাজন সংযোগ রোড', nameEn: 'Mahajan Link Road', x: 32, y: 32 },
      { id: 'sng_4', nameBn: 'গোয়ালবাথান মোড়', nameEn: 'Goalbathan More', x: 74, y: 68 },
      { id: 'sng_5', nameBn: 'সিঙ্গাশোলপুর ঘাট', nameEn: 'Singasholpur Ghat', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_bhadrabila',
    nameBn: 'ভদ্রবিলা',
    nameEn: 'Bhadrabila Union',
    upazila: 'নড়াইল সদর',
    active: true,
    points: [
      { id: 'bhd_1', nameBn: 'ভদ্রবিলা বাজার', nameEn: 'Bhadrabila Bazar', x: 48, y: 48 },
      { id: 'bhd_2', nameBn: 'আটেরহাট বাজার', nameEn: 'Aterhat Bazar', x: 66, y: 32 },
      { id: 'bhd_3', nameBn: 'ছাগলছিড়া মোড়', nameEn: 'Chhagalchhira More', x: 30, y: 34 },
      { id: 'bhd_4', nameBn: 'পলাইডাঙ্গা মোড়', nameEn: 'Palaidanga More', x: 74, y: 68 },
      { id: 'bhd_5', nameBn: 'শ্রীফলতলা বাজার', nameEn: 'Srifaltala Bazar', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_banshgram',
    nameBn: 'বাঁশগ্রাম',
    nameEn: 'Banshgram Union',
    upazila: 'নড়াইল সদর',
    active: true,
    points: [
      { id: 'bns_1', nameBn: 'বাঁশগ্রাম বাজার', nameEn: 'Banshgram Bazar', x: 50, y: 48 },
      { id: 'bns_2', nameBn: 'আগ্রাহাটি মোড়', nameEn: 'Agrahati More', x: 68, y: 32 },
      { id: 'bns_3', nameBn: 'বাঁশগ্রাম ইউনিয়ন পরিষদ', nameEn: 'Banshgram UP', x: 30, y: 34 },
      { id: 'bns_4', nameBn: 'নড়াইল-খুলনা রোড মোড়', nameEn: 'Narail-Khulna Road', x: 74, y: 68 },
      { id: 'bns_5', nameBn: 'বাঁশগ্রাম স্কুল রোড', nameEn: 'School Road', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_bichhali',
    nameBn: 'বিছালী',
    nameEn: 'Bichhali Union',
    upazila: 'নড়াইল সদর',
    active: true,
    points: [
      { id: 'bch_1', nameBn: 'বিছালী বাজার', nameEn: 'Bichhali Bazar', x: 48, y: 48 },
      { id: 'bch_2', nameBn: 'আকবপুর মোড়', nameEn: 'Akbopur More', x: 68, y: 34 },
      { id: 'bch_3', nameBn: 'আটঘরা বাজার', nameEn: 'Atghora Bazar', x: 30, y: 32 },
      { id: 'bch_4', nameBn: 'কালিনগর মোড়', nameEn: 'Kalinagar More', x: 74, y: 68 },
      { id: 'bch_5', nameBn: 'মির্জাপুর মোড়', nameEn: 'Mirzapur More', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_mulia',
    nameBn: 'মুলিয়া',
    nameEn: 'Mulia Union',
    upazila: 'নড়াইল সদর',
    active: true,
    points: [
      { id: 'mul_1', nameBn: 'মুলিয়া বাজার', nameEn: 'Mulia Bazar', x: 50, y: 48 },
      { id: 'mul_2', nameBn: 'আখোদা মোড়', nameEn: 'Akhoda More', x: 68, y: 32 },
      { id: 'mul_3', nameBn: 'মুলিয়া-নড়াইল সেতু রোড', nameEn: 'Mulia Bridge Road', x: 30, y: 34 },
      { id: 'mul_4', nameBn: 'কোড়গ্রাম মোড়', nameEn: 'Korgram More', x: 74, y: 68 },
      { id: 'mul_5', nameBn: 'মুলিয়া ঘাট', nameEn: 'Mulia Ghat', x: 24, y: 66 },
    ],
  },

  // ==========================================
  // ২. লোহাগড়া উপজেলা (১২টি ইউনিয়ন)
  // ==========================================
  {
    id: 'narail_naldi',
    nameBn: 'নলদী',
    nameEn: 'Naldi Union',
    upazila: 'লোহাগড়া',
    active: true,
    points: [
      { id: 'nld_1', nameBn: 'নলদী বাজার', nameEn: 'Naldi Bazar', x: 48, y: 48 },
      { id: 'nld_2', nameBn: 'মিঠাপুর বাজার ও মোড়', nameEn: 'Mithapur More', x: 66, y: 34 },
      { id: 'nld_3', nameBn: 'ব্রাহ্মণডাঙ্গা বাজার', nameEn: 'Brahmandanga Bazar', x: 30, y: 32 },
      { id: 'nld_4', nameBn: 'নলদী ইউনিয়ন পরিষদ', nameEn: 'Naldi UP', x: 74, y: 68 },
      { id: 'nld_5', nameBn: 'নলদী ঘাট', nameEn: 'Naldi Ghat', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_lahuria',
    nameBn: 'লাহুড়িয়া',
    nameEn: 'Lahuria Union',
    upazila: 'লোহাগড়া',
    active: true,
    points: [
      { id: 'lhr_1', nameBn: 'লাহুড়িয়া বাজার', nameEn: 'Lahuria Bazar', x: 50, y: 48 },
      { id: 'lhr_2', nameBn: 'লাহুড়িয়া থানা মোড়', nameEn: 'Lahuria Thana More', x: 66, y: 34 },
      { id: 'lhr_3', nameBn: 'কালিশংকরপুর মোড়', nameEn: 'Kalishankarpur More', x: 32, y: 32 },
      { id: 'lhr_4', nameBn: 'ডহরপাড়া বাজার', nameEn: 'Daharpara Bazar', x: 74, y: 68 },
      { id: 'lhr_5', nameBn: 'লাহুড়িয়া স্কুল মোড়', nameEn: 'School More', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_shalnagar',
    nameBn: 'শালনগর',
    nameEn: 'Shalnagar Union',
    upazila: 'লোহাগড়া',
    active: true,
    points: [
      { id: 'shl_1', nameBn: 'শালনগর বাজার', nameEn: 'Shalnagar Bazar', x: 48, y: 48 },
      { id: 'shl_2', nameBn: 'মধুমতি ঘাট', nameEn: 'Madhumati Ghat', x: 68, y: 32 },
      { id: 'shl_3', nameBn: 'শালনগর মোড়', nameEn: 'Shalnagar More', x: 30, y: 34 },
      { id: 'shl_4', nameBn: 'চর শালনগর মোড়', nameEn: 'Char Shalnagar', x: 74, y: 68 },
      { id: 'shl_5', nameBn: 'লোহাগড়া সংযোগ মোড়', nameEn: 'Lohagara Link', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_noagram',
    nameBn: 'নোয়াগ্রাম',
    nameEn: 'Noagram Union',
    upazila: 'লোহাগড়া',
    active: true,
    points: [
      { id: 'noa_1', nameBn: 'নোয়াগ্রাম বাজার', nameEn: 'Noagram Bazar', x: 50, y: 48 },
      { id: 'noa_2', nameBn: 'এড়েন্দা বাজার', nameEn: 'Erenda Bazar', x: 68, y: 32 },
      { id: 'noa_3', nameBn: 'রায়গ্রাম বাজার', nameEn: 'Raygram Bazar', x: 30, y: 34 },
      { id: 'noa_4', nameBn: 'নোয়াগ্রাম মোড়', nameEn: 'Noagram More', x: 74, y: 68 },
      { id: 'noa_5', nameBn: 'মানিকগঞ্জ হাট', nameEn: 'Manikganj Hat', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_lakshmipasha',
    nameBn: 'লক্ষীপাশা',
    nameEn: 'Lakshmipasha Union',
    upazila: 'লোহাগড়া',
    active: true,
    points: [
      { id: 'lkp_1', nameBn: 'লক্ষীপাশা চৌরাস্তা', nameEn: 'Lakshmipasha Chowrasta', x: 48, y: 48 },
      { id: 'lkp_2', nameBn: 'লক্ষীপাশা বাজার', nameEn: 'Lakshmipasha Bazar', x: 66, y: 34 },
      { id: 'lkp_3', nameBn: 'আদর্শ বিদ্যালয় মোড়', nameEn: 'Adarsha School More', x: 32, y: 32 },
      { id: 'lkp_4', nameBn: 'আমাদা ঘাট', nameEn: 'Amada Ghat', x: 74, y: 68 },
      { id: 'lkp_5', nameBn: 'বটতলা মোড়', nameEn: 'Bottola More', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_joypur',
    nameBn: 'জয়পুর',
    nameEn: 'Joypur Union',
    upazila: 'লোহাগড়া',
    active: true,
    points: [
      { id: 'jyp_1', nameBn: 'জয়পুর মোড়', nameEn: 'Joypur More', x: 48, y: 48 },
      { id: 'jyp_2', nameBn: 'জয়পুর বাজার', nameEn: 'Joypur Bazar', x: 68, y: 32 },
      { id: 'jyp_3', nameBn: 'আড়পাড়া মোড়', nameEn: 'Arpara More', x: 30, y: 34 },
      { id: 'jyp_4', nameBn: 'মধুমতি সেতু সংযোগ', nameEn: 'Madhumati Bridge Link', x: 76, y: 66 },
      { id: 'jyp_5', nameBn: 'জয়পুর স্কুল রোড', nameEn: 'School Road', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_lohagara',
    nameBn: 'লোহাগড়া',
    nameEn: 'Lohagara Union',
    upazila: 'লোহাগড়া',
    active: true,
    points: [
      { id: 'lhg_1', nameBn: 'লোহাগড়া বাজার', nameEn: 'Lohagara Bazar', x: 48, y: 48 },
      { id: 'lhg_2', nameBn: 'লোহাগড়া স্বাস্থ্য কমপ্লেক্স', nameEn: 'Health Complex', x: 30, y: 32 },
      { id: 'lhg_3', nameBn: 'সরকারি পাইলট স্কুল মোড়', nameEn: 'Pilot School More', x: 68, y: 34 },
      { id: 'lhg_4', nameBn: 'লোহাগড়া বাস স্ট্যান্ড', nameEn: 'Lohagara Bus Stand', x: 74, y: 68 },
      { id: 'lhg_5', nameBn: 'পোদ্দারপাড়া মোড়', nameEn: 'Poddarpara More', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_dighalia',
    nameBn: 'দিঘলিয়া',
    nameEn: 'Dighalia Union',
    upazila: 'লোহাগড়া',
    active: true,
    points: [
      { id: 'dgh_1', nameBn: 'দিঘলিয়া বাজার', nameEn: 'Dighalia Bazar', x: 48, y: 48 },
      { id: 'dgh_2', nameBn: 'দিঘলিয়া কলেজ মোড়', nameEn: 'Dighalia College', x: 66, y: 34 },
      { id: 'dgh_3', nameBn: 'কুমড়ী বাজার', nameEn: 'Kumri Bazar', x: 30, y: 34 },
      { id: 'dgh_4', nameBn: 'বাগডাঙ্গা ঘাট', nameEn: 'Bagdanga Ghat', x: 74, y: 68 },
      { id: 'dgh_5', nameBn: 'দিঘলিয়া বাস স্ট্যান্ড', nameEn: 'Bus Stand', x: 24, y: 68 },
    ],
  },
  {
    id: 'narail_mallikpur',
    nameBn: 'মল্লিকপুর',
    nameEn: 'Mallikpur Union',
    upazila: 'লোহাগড়া',
    active: true,
    points: [
      { id: 'mlk_1', nameBn: 'মল্লিকপুর বাজার', nameEn: 'Mallikpur Bazar', x: 50, y: 48 },
      { id: 'mlk_2', nameBn: 'মঙ্গলহাটা মোড়', nameEn: 'Mangalhata More', x: 68, y: 32 },
      { id: 'mlk_3', nameBn: 'করফা বাজার', nameEn: 'Karfa Bazar', x: 30, y: 34 },
      { id: 'mlk_4', nameBn: 'মল্লিকপুর ইউনিয়ন পরিষদ', nameEn: 'Mallikpur UP', x: 74, y: 68 },
      { id: 'mlk_5', nameBn: 'কালনা-লোহাগড়া রোড মোড়', nameEn: 'Kalna-Lohagara Road', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_kotakol',
    nameBn: 'কোটাকোল',
    nameEn: 'Kotakol Union',
    upazila: 'লোহাগড়া',
    active: true,
    points: [
      { id: 'ktk_1', nameBn: 'বড়দিয়া বাজার ও নৌবন্দর', nameEn: 'Bardia Bazar', x: 50, y: 48 },
      { id: 'ktk_2', nameBn: 'কোটাকোল বাজার', nameEn: 'Kotakol Bazar', x: 68, y: 32 },
      { id: 'ktk_3', nameBn: 'বড়দিয়া ফেরি ঘাট', nameEn: 'Bardia Ferry Ghat', x: 30, y: 34 },
      { id: 'ktk_4', nameBn: 'তেলকাড়া মোড়', nameEn: 'Telkara More', x: 74, y: 68 },
      { id: 'ktk_5', nameBn: 'কোটাকোল ঘাট', nameEn: 'Kotakol Ghat', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_itna',
    nameBn: 'ইতনা',
    nameEn: 'Itna Union',
    upazila: 'লোহাগড়া',
    active: true,
    points: [
      { id: 'itn_1', nameBn: 'ইতনা হাট ও বাজার', nameEn: 'Itna Bazar', x: 48, y: 48 },
      { id: 'itn_2', nameBn: 'ইতনা স্কুল ও কলেজ মোড়', nameEn: 'Itna College More', x: 68, y: 34 },
      { id: 'itn_3', nameBn: 'ধলইতলা মোড়', nameEn: 'Dhalaitala More', x: 30, y: 32 },
      { id: 'itn_4', nameBn: 'ইতনা ঘাট', nameEn: 'Itna Ghat', x: 74, y: 68 },
      { id: 'itn_5', nameBn: 'চর ইতনা মোড়', nameEn: 'Char Itna', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_kashipur',
    nameBn: 'কাশিপুর',
    nameEn: 'Kashipur Union',
    upazila: 'লোহাগড়া',
    active: true,
    points: [
      { id: 'ksh_1', nameBn: 'কাশিপুর বাজার', nameEn: 'Kashipur Bazar', x: 50, y: 48 },
      { id: 'ksh_2', nameBn: 'এড়েন্দা রোড মোড়', nameEn: 'Erenda Road More', x: 68, y: 32 },
      { id: 'ksh_3', nameBn: 'ধোপাদহ মোড়', nameEn: 'Dhopadah More', x: 30, y: 34 },
      { id: 'ksh_4', nameBn: 'কাশিপুর ইউনিয়ন পরিষদ', nameEn: 'Kashipur UP', x: 74, y: 68 },
      { id: 'ksh_5', nameBn: 'নলদী-কাশিপুর সংযোগ', nameEn: 'Naldi-Kashipur Link', x: 24, y: 66 },
    ],
  },

  // ==========================================
  // ৩. কালিয়া উপজেলা (১৪টি ইউনিয়ন)
  // ==========================================
  {
    id: 'narail_babra_hachla',
    nameBn: 'বাবরা হাচলা',
    nameEn: 'Babra Hachla Union',
    upazila: 'কালিয়া',
    active: true,
    points: [
      { id: 'bbr_1', nameBn: 'বাবরা বাজার', nameEn: 'Babra Bazar', x: 48, y: 48 },
      { id: 'bbr_2', nameBn: 'হাচলা মোড়', nameEn: 'Hachla More', x: 68, y: 32 },
      { id: 'bbr_3', nameBn: 'বাবরা-হাচলা ইউনিয়ন পরিষদ', nameEn: 'Babra-Hachla UP', x: 30, y: 34 },
      { id: 'bbr_4', nameBn: 'ছোট কালিয়া রোড', nameEn: 'Choto Kalia Road', x: 74, y: 68 },
      { id: 'bbr_5', nameBn: 'বাবরা ঘাট', nameEn: 'Babra Ghat', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_purulia',
    nameBn: 'পুরুলিয়া',
    nameEn: 'Purulia Union',
    upazila: 'কালিয়া',
    active: true,
    points: [
      { id: 'prl_1', nameBn: 'পুরুলিয়া বাজার', nameEn: 'Purulia Bazar', x: 50, y: 48 },
      { id: 'prl_2', nameBn: 'চাঁচুড়ী-পুরুলিয়া মোড়', nameEn: 'Chachuri-Purulia More', x: 68, y: 34 },
      { id: 'prl_3', nameBn: 'পুরুলিয়া স্কুল মোড়', nameEn: 'School More', x: 30, y: 32 },
      { id: 'prl_4', nameBn: 'বিল চাঁচুড়ী সংযোগ', nameEn: 'Bil Chachuri Link', x: 74, y: 68 },
      { id: 'prl_5', nameBn: 'পুরুলিয়া ঘাট', nameEn: 'Purulia Ghat', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_hamidpur',
    nameBn: 'হামিদপুর',
    nameEn: 'Hamidpur Union',
    upazila: 'কালিয়া',
    active: true,
    points: [
      { id: 'hmd_1', nameBn: 'হামিদপুর বাজার', nameEn: 'Hamidpur Bazar', x: 48, y: 48 },
      { id: 'hmd_2', nameBn: 'হামিদপুর মোড়', nameEn: 'Hamidpur More', x: 68, y: 32 },
      { id: 'hmd_3', nameBn: 'কালিয়া-গোপালগঞ্জ সংযোগ', nameEn: 'Kalia-Gopalganj Link', x: 30, y: 34 },
      { id: 'hmd_4', nameBn: 'কুলশুর মোড়', nameEn: 'Kulshur More', x: 74, y: 68 },
      { id: 'hmd_5', nameBn: 'হামিদপুর ঘাট', nameEn: 'Hamidpur Ghat', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_mauli',
    nameBn: 'মাউলী',
    nameEn: 'Mauli Union',
    upazila: 'কালিয়া',
    active: true,
    points: [
      { id: 'mau_1', nameBn: 'মাউলী বাজার', nameEn: 'Mauli Bazar', x: 50, y: 48 },
      { id: 'mau_2', nameBn: 'মাউলী মোড়', nameEn: 'Mauli More', x: 68, y: 34 },
      { id: 'mau_3', nameBn: 'মহাজন-মাউলী রোড', nameEn: 'Mahajan-Mauli Road', x: 30, y: 32 },
      { id: 'mau_4', nameBn: 'মাউলী ঘাট', nameEn: 'Mauli Ghat', x: 74, y: 68 },
      { id: 'mau_5', nameBn: 'মাউলী মাধ্যমিক বিদ্যালয়', nameEn: 'Mauli High School', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_salamabad',
    nameBn: 'সালামাবাদ',
    nameEn: 'Salamabad Union',
    upazila: 'কালিয়া',
    active: true,
    points: [
      { id: 'slm_1', nameBn: 'সালামাবাদ বাজার', nameEn: 'Salamabad Bazar', x: 48, y: 48 },
      { id: 'slm_2', nameBn: 'কালিয়া থানা মোড়', nameEn: 'Kalia Thana More', x: 66, y: 34 },
      { id: 'slm_3', nameBn: 'কালিয়া স্বাস্থ্য কমপ্লেক্স', nameEn: 'Kalia Health Complex', x: 30, y: 34 },
      { id: 'slm_4', nameBn: 'ছোট কালিয়া ঘাট', nameEn: 'Choto Kalia Ghat', x: 74, y: 68 },
      { id: 'slm_5', nameBn: 'কালিয়া বাস স্ট্যান্ড', nameEn: 'Kalia Bus Stand', x: 24, y: 68 },
    ],
  },
  {
    id: 'narail_khashial',
    nameBn: 'খাশিয়াল',
    nameEn: 'Khashial Union',
    upazila: 'কালিয়া',
    active: true,
    points: [
      { id: 'khs_1', nameBn: 'খাশিয়াল বাজার', nameEn: 'Khashial Bazar', x: 50, y: 48 },
      { id: 'khs_2', nameBn: 'খাশিয়াল মোড়', nameEn: 'Khashial More', x: 68, y: 32 },
      { id: 'khs_3', nameBn: 'বড়দিয়া-খাশিয়াল রোড', nameEn: 'Bardia-Khashial Road', x: 30, y: 34 },
      { id: 'khs_4', nameBn: 'শুড়িগাতী মোড়', nameEn: 'Shurigati More', x: 74, y: 68 },
      { id: 'khs_5', nameBn: 'খাশিয়াল ঘাট', nameEn: 'Khashial Ghat', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_joynagar',
    nameBn: 'জয়নগর',
    nameEn: 'Joynagar Union',
    upazila: 'কালিয়া',
    active: true,
    points: [
      { id: 'jyn_1', nameBn: 'জয়নগর বাজার', nameEn: 'Joynagar Bazar', x: 48, y: 48 },
      { id: 'jyn_2', nameBn: 'জয়নগর মোড়', nameEn: 'Joynagar More', x: 68, y: 34 },
      { id: 'jyn_3', nameBn: 'পহরডাঙ্গা সংযোগ মোড়', nameEn: 'Pahardanga Link', x: 30, y: 32 },
      { id: 'jyn_4', nameBn: 'নড়াগাতি রোড মোড়', nameEn: 'Naragati Road', x: 74, y: 68 },
      { id: 'jyn_5', nameBn: 'জয়নগর ঘাট', nameEn: 'Joynagar Ghat', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_kalabaria',
    nameBn: 'কলাবাড়ীয়া',
    nameEn: 'Kalabaria Union',
    upazila: 'কালিয়া',
    active: true,
    points: [
      { id: 'klb_1', nameBn: 'কলাবাড়ীয়া বাজার', nameEn: 'Kalabaria Bazar', x: 50, y: 48 },
      { id: 'klb_2', nameBn: 'কলাবাড়ীয়া মোড়', nameEn: 'Kalabaria More', x: 68, y: 32 },
      { id: 'klb_3', nameBn: 'নড়াগাতি থানা মোড়', nameEn: 'Naragati Thana More', x: 30, y: 34 },
      { id: 'klb_4', nameBn: 'কলাবাড়ীয়া ঘাট', nameEn: 'Kalabaria Ghat', x: 74, y: 68 },
      { id: 'klb_5', nameBn: 'শুক্তগ্রাম রোড মোড়', nameEn: 'Shuktagram Road', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_baisona',
    nameBn: 'বাঐসোনা',
    nameEn: 'Baisona Union',
    upazila: 'কালিয়া',
    active: true,
    points: [
      { id: 'bsn_1', nameBn: 'বাঐসোনা বাজার', nameEn: 'Baisona Bazar', x: 48, y: 48 },
      { id: 'bsn_2', nameBn: 'বাঐসোনা মোড়', nameEn: 'Baisona More', x: 68, y: 34 },
      { id: 'bsn_3', nameBn: 'পহরডাঙ্গা-বাঐসোনা রোড', nameEn: 'Pahardanga Road', x: 30, y: 32 },
      { id: 'bsn_4', nameBn: 'বাঐসোনা ঘাট', nameEn: 'Baisona Ghat', x: 74, y: 68 },
      { id: 'bsn_5', nameBn: 'বাঐসোনা স্কুল মোড়', nameEn: 'School More', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_pahardanga',
    nameBn: 'পহরডাঙ্গা',
    nameEn: 'Pahardanga Union',
    upazila: 'কালিয়া',
    active: true,
    points: [
      { id: 'phr_1', nameBn: 'পহরডাঙ্গা বাজার', nameEn: 'Pahardanga Bazar', x: 50, y: 48 },
      { id: 'phr_2', nameBn: 'পহরডাঙ্গা মোড়', nameEn: 'Pahardanga More', x: 68, y: 32 },
      { id: 'phr_3', nameBn: 'চাপাইল ব্রিজ সংযোগ', nameEn: 'Chapail Bridge Link', x: 30, y: 34 },
      { id: 'phr_4', nameBn: 'পহরডাঙ্গা ঘাট', nameEn: 'Pahardanga Ghat', x: 74, y: 68 },
      { id: 'phr_5', nameBn: 'বাগুডাঙ্গা মোড়', nameEn: 'Bagudanga More', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_perli',
    nameBn: 'পেড়লী',
    nameEn: 'Perli Union',
    upazila: 'কালিয়া',
    active: true,
    points: [
      { id: 'prp_1', nameBn: 'পেড়লী বাজার', nameEn: 'Perli Bazar', x: 48, y: 48 },
      { id: 'prp_2', nameBn: 'পেড়লী-তুলারামপুর রোড মোড়', nameEn: 'Perli-Tularampur Road', x: 68, y: 34 },
      { id: 'prp_3', nameBn: 'পেড়লী স্বাস্থ্য কেন্দ্র', nameEn: 'Health Center', x: 30, y: 32 },
      { id: 'prp_4', nameBn: 'পেড়লী ঘাট', nameEn: 'Perli Ghat', x: 74, y: 68 },
      { id: 'prp_5', nameBn: 'খড়রিয়া মোড়', nameEn: 'Khororia More', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_chachuri',
    nameBn: 'চাঁচুড়ী',
    nameEn: 'Chachuri Union',
    upazila: 'কালিয়া',
    active: true,
    points: [
      { id: 'chc_1', nameBn: 'চাঁচুড়ী বাজার', nameEn: 'Chachuri Bazar', x: 48, y: 48 },
      { id: 'chc_2', nameBn: 'পুরুলিয়া মোড়', nameEn: 'Purulia More', x: 66, y: 34 },
      { id: 'chc_3', nameBn: 'বিল চাঁচুড়ী ঘাট', nameEn: 'Bil Chachuri Ghat', x: 30, y: 32 },
      { id: 'chc_4', nameBn: 'নড়াগাতি রোড মোড়', nameEn: 'Naragati Road', x: 74, y: 68 },
      { id: 'chc_5', nameBn: 'শুক্তগ্রাম মোড়', nameEn: 'Shuktagram More', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_baranal_iliachhabad',
    nameBn: 'বড়নাল ইলিয়াছাবাদ',
    nameEn: 'Baranal Iliachhabad Union',
    upazila: 'কালিয়া',
    active: true,
    points: [
      { id: 'brn_1', nameBn: 'বড়নাল বাজার', nameEn: 'Baranal Bazar', x: 50, y: 48 },
      { id: 'brn_2', nameBn: 'ইলিয়াছাবাদ মোড়', nameEn: 'Iliachhabad More', x: 68, y: 32 },
      { id: 'brn_3', nameBn: 'মহাজন বাজার সংযোগ', nameEn: 'Mahajan Bazar Link', x: 30, y: 34 },
      { id: 'brn_4', nameBn: 'বড়নাল ঘাট', nameEn: 'Baranal Ghat', x: 74, y: 68 },
      { id: 'brn_5', nameBn: 'কালিয়া-নড়াইল রোড মোড়', nameEn: 'Kalia-Narail Road', x: 24, y: 66 },
    ],
  },
  {
    id: 'narail_panchgram',
    nameBn: 'পাঁচগ্রাম',
    nameEn: 'Panchgram Union',
    upazila: 'কালিয়া',
    active: true,
    points: [
      { id: 'pnc_1', nameBn: 'পাঁচগ্রাম বাজার', nameEn: 'Panchgram Bazar', x: 48, y: 48 },
      { id: 'pnc_2', nameBn: 'পাঁচগ্রাম মোড়', nameEn: 'Panchgram More', x: 68, y: 34 },
      { id: 'pnc_3', nameBn: 'নড়াইল-কালিয়া হাইওয়ে ক্রসিং', nameEn: 'Highway Crossing', x: 30, y: 32 },
      { id: 'pnc_4', nameBn: 'পাঁচগ্রাম কলেজ মোড়', nameEn: 'College More', x: 74, y: 68 },
      { id: 'pnc_5', nameBn: 'পাটনা-পাঁচগ্রাম রোড', nameEn: 'Patna-Panchgram Road', x: 24, y: 66 },
    ],
  },
];

export const DEFAULT_FARE_ROUNDING_STEP: 1 | 5 | 10 = 5;
export const DEFAULT_GLOBAL_ADJUSTMENT_PERCENT = 0;
export const DEFAULT_NIGHT_PEAK_ENABLED = false;
export const DEFAULT_NIGHT_PEAK_CHARGE = 0;
export const DEFAULT_COMMISSION_RATE = 10;
export const DEFAULT_COMMISSION_MODE: CommissionMode = 'percent';
export const DEFAULT_FIXED_COMMISSION = 15;
export const DEFAULT_MIN_WALLET_THRESHOLD = -100;
export const INITIAL_RIDER_WALLET_BALANCE = 200;
const envVars = (import.meta.env || {}) as Record<string, string | undefined>;
export const DEFAULT_ADMIN_BKASH = envVars.VITE_ADMIN_BKASH || '01700-001122';
export const DEFAULT_ADMIN_NAGAD = envVars.VITE_ADMIN_NAGAD || '01800-001122';
export const DEFAULT_REQUIRE_RIDER_APPROVAL = true;

export const AMBULANCE_CATEGORIES = [
  'বেসিক অ্যাম্বুলেন্স · Basic Ambulance',
  'জরুরি / আইসিইউ অ্যাম্বুলেন্স · Emergency / ICU',
  'এসি / ফ্রিজার অ্যাম্বুলেন্স · AC / Freezer',
];

export const SECURITY_QUESTIONS = [
  '৪-৬ সংখ্যার রিকভারি পিন · Recovery PIN',
  'আপনার প্রিয় শহর বা গ্রামের নাম? · Favorite Place',
  'আপনার শৈশবের স্কুলের নাম? · First School',
  'আপনার মায়ের নামের প্রথম অংশ? · Mother Name',
];

export const DEFAULT_FARES_ZONES: FaresZonesConfig = {
  id: 'default',
  zones: DEFAULT_ZONES,
  fares: DEFAULT_FARES,
  fareRoundingStep: DEFAULT_FARE_ROUNDING_STEP,
  globalAdjustmentPercent: DEFAULT_GLOBAL_ADJUSTMENT_PERCENT,
  nightPeakEnabled: DEFAULT_NIGHT_PEAK_ENABLED,
  nightPeakCharge: DEFAULT_NIGHT_PEAK_CHARGE,
  commissionRate: DEFAULT_COMMISSION_RATE,
  commissionMode: DEFAULT_COMMISSION_MODE,
  fixedCommissionAmount: DEFAULT_FIXED_COMMISSION,
  minWalletThreshold: DEFAULT_MIN_WALLET_THRESHOLD,
  adminBkashNumber: DEFAULT_ADMIN_BKASH,
  adminNagadNumber: DEFAULT_ADMIN_NAGAD,
  requireRiderApproval: DEFAULT_REQUIRE_RIDER_APPROVAL,
  updatedAt: 1732800000000,
};

const now = 1732800000000;

// Salted SHA-256 hashes for seeded demo accounts (never stored in plain text)
const SEED_USER_PASSWORD_HASH =
  's2$876ac59aa7bf6d8b$9894afd55158c067ea96baabdacf97c4d56c1da2394d4a7da528d741a3dd8839';
const SEED_RECOVERY_PIN_HASH =
  's2$f4ae5cbeab59707f$effdc5cc98288c904b0e47b5082399bff3c832a9d1fcdbde3fd6678c92ae227c';

export const DEFAULT_USERS: User[] = [
  {
    id: 'usr_rahul',
    name: 'রাহুল আহমেদ (Rahul)',
    phone: '01711223344',
    password: SEED_USER_PASSWORD_HASH,
    securityQuestion: '৪-৬ সংখ্যার রিকভারি পিন · Recovery PIN',
    recoveryPinHash: SEED_RECOVERY_PIN_HASH,
    status: 'active',
    createdAt: now - 86400000 * 5,
    updatedAt: now - 86400000 * 5,
  },
  {
    id: 'usr_tania',
    name: 'তানিয়া আক্তার (Tania)',
    phone: '01755667788',
    password: SEED_USER_PASSWORD_HASH,
    securityQuestion: '৪-৬ সংখ্যার রিকভারি পিন · Recovery PIN',
    recoveryPinHash: SEED_RECOVERY_PIN_HASH,
    status: 'active',
    createdAt: now - 86400000 * 3,
    updatedAt: now - 86400000 * 3,
  },
  {
    id: 'usr_sakib',
    name: 'সাকিব হাসান (Sakib)',
    phone: '01911223344',
    password: SEED_USER_PASSWORD_HASH,
    securityQuestion: '৪-৬ সংখ্যার রিকভারি পিন · Recovery PIN',
    recoveryPinHash: SEED_RECOVERY_PIN_HASH,
    status: 'active',
    createdAt: now - 86400000 * 2,
    updatedAt: now - 86400000 * 2,
  },
];

export const DEFAULT_DRIVERS: Driver[] = [
  {
    id: 'drv_karim',
    name: 'করিম মিয়া (Karim)',
    phone: '01811223344',
    password: SEED_USER_PASSWORD_HASH,
    securityQuestion: '৪-৬ সংখ্যার রিকভারি পিন · Recovery PIN',
    recoveryPinHash: SEED_RECOVERY_PIN_HASH,
    vehicleType: 'মটরবাইক',
    vehicleNumber: 'নড়াইল-ল-১২-৪৫২১',
    nidNumber: '1992651408123',
    serviceArea: 'নড়াইল সদর',
    vehicleModel: 'Bajaj Pulsar 150',
    licenseNumber: 'NR-DL-2021-4521',
    status: 'approved',
    isOnline: true,
    walletBalance: 200,
    totalCommissionPaid: 13,
    createdAt: now - 86400000 * 14,
    updatedAt: now - 86400000 * 6,
  },
  {
    id: 'drv_jamal',
    name: 'জামাল উদ্দিন (Jamal)',
    phone: '01822334455',
    password: SEED_USER_PASSWORD_HASH,
    securityQuestion: '৪-৬ সংখ্যার রিকভারি পিন · Recovery PIN',
    recoveryPinHash: SEED_RECOVERY_PIN_HASH,
    vehicleType: 'ইজিবাইক',
    vehicleNumber: 'নড়াইল-থ-১১-৮৮৩০',
    nidNumber: '1989652304512',
    serviceArea: 'লোহাগড়া',
    status: 'approved',
    isOnline: true,
    walletBalance: 200,
    totalCommissionPaid: 10,
    createdAt: now - 86400000 * 10,
    updatedAt: now - 86400000 * 5,
  },
  {
    id: 'drv_rafiq',
    name: 'রফিকুল ইসলাম (Rafiq)',
    phone: '01833445566',
    password: SEED_USER_PASSWORD_HASH,
    securityQuestion: '৪-৬ সংখ্যার রিকভারি পিন · Recovery PIN',
    recoveryPinHash: SEED_RECOVERY_PIN_HASH,
    vehicleType: 'ভ্যান',
    vehicleNumber: 'নড়াইল-ভ-০৪-১১২২',
    nidNumber: '1986651903344',
    serviceArea: 'কালিয়া',
    status: 'approved',
    isOnline: true,
    walletBalance: 188,
    totalCommissionPaid: 0,
    createdAt: now - 86400000 * 7,
    updatedAt: now - 86400000 * 4,
  },
  {
    id: 'drv_mahmud',
    name: 'মাহমুদ হাসান (Mahmud)',
    phone: '01844556677',
    password: SEED_USER_PASSWORD_HASH,
    securityQuestion: '৪-৬ সংখ্যার রিকভারি পিন · Recovery PIN',
    recoveryPinHash: SEED_RECOVERY_PIN_HASH,
    vehicleType: 'প্রাইভেট কার',
    vehicleNumber: 'নড়াইল-গ-৩৪-৭৮৯০',
    nidNumber: '1991651807766',
    serviceArea: 'নড়াইল সদর',
    vehicleModel: 'Toyota Corolla Axio',
    seatCapacity: '4 জন · 4 Seats',
    licenseNumber: 'NR-CAR-2020-7890',
    status: 'approved',
    isOnline: true,
    walletBalance: 200,
    totalCommissionPaid: 25,
    createdAt: now - 86400000 * 5,
    updatedAt: now - 86400000 * 3,
  },
  {
    id: 'drv_ambulance',
    name: 'সহায়তা অ্যাম্বুলেন্স (Sohayota)',
    phone: '01855667788',
    password: SEED_USER_PASSWORD_HASH,
    securityQuestion: '৪-৬ সংখ্যার রিকভারি পিন · Recovery PIN',
    recoveryPinHash: SEED_RECOVERY_PIN_HASH,
    vehicleType: 'এ্যাম্বুলেন্স',
    vehicleNumber: 'নড়াইল-ছ-৭১-০৯১১',
    nidNumber: '1988651109900',
    serviceArea: 'যশোর',
    ambulanceCategory: 'জরুরি / আইসিইউ অ্যাম্বুলেন্স · Emergency / ICU',
    hospitalName: 'নড়াইল সদর হাসপাতাল সেবা কেন্দ্র',
    emergencyContactPhone: '01855667788',
    status: 'approved',
    isOnline: true,
    walletBalance: 250,
    totalCommissionPaid: 0,
    createdAt: now - 86400000 * 4,
    updatedAt: now - 86400000 * 2,
  },
  {
    id: 'drv_sohel',
    name: 'সোহেল রানা (Sohel)',
    phone: '01866778899',
    password: SEED_USER_PASSWORD_HASH,
    securityQuestion: '৪-৬ সংখ্যার রিকভারি পিন · Recovery PIN',
    recoveryPinHash: SEED_RECOVERY_PIN_HASH,
    vehicleType: 'ভ্যান',
    vehicleNumber: '',
    nidNumber: '1995651402299',
    serviceArea: 'লোহাগড়া',
    status: 'pending',
    isOnline: false,
    walletBalance: 0,
    totalCommissionPaid: 0,
    createdAt: now - 3600000 * 4,
    updatedAt: now - 3600000 * 4,
  },
];

export const DEFAULT_RIDES: Ride[] = [
  {
    id: 'ride_seed_1',
    passengerId: 'usr_rahul',
    passengerName: 'রাহুল আহমেদ (Rahul)',
    passengerPhone: '01711223344',
    driverId: 'drv_karim',
    driverName: 'করিম মিয়া (Karim)',
    driverPhone: '01811223344',
    driverVehicleNumber: 'নড়াইল-ল-১২-৪৫২১',
    zone: 'আউড়িয়া',
    pickup: 'রূপগঞ্জ বাজার (পৌর সংযোগ)',
    dropoff: 'চিত্রা ঘাট',
    distanceKm: 4.7,
    vehicleType: 'মটরবাইক',
    fare: 129,
    commissionRate: 10,
    commissionAmount: 13,
    commissionDeducted: true,
    paymentMethod: 'bKash',
    transactionId: 'BK8921045A',
    status: 'completed',
    createdAt: now - 7200000,
    updatedAt: now - 6600000,
  },
  {
    id: 'ride_seed_2',
    passengerId: 'usr_tania',
    passengerName: 'তানিয়া আক্তার (Tania)',
    passengerPhone: '01755667788',
    driverId: 'drv_jamal',
    driverName: 'জামাল উদ্দিন (Jamal)',
    driverPhone: '01822334455',
    driverVehicleNumber: 'নড়াইল-থ-১১-৮৮৩০',
    zone: 'লোহাগড়া',
    pickup: 'লোহাগড়া বাজার',
    dropoff: 'লোহাগড়া বাস স্ট্যান্ড',
    distanceKm: 4.8,
    vehicleType: 'ইজিবাইক',
    fare: 97,
    commissionRate: 10,
    commissionAmount: 10,
    commissionDeducted: true,
    paymentMethod: 'Cash',
    transactionId: '',
    status: 'completed',
    createdAt: now - 3600000,
    updatedAt: now - 3000000,
  },
  {
    id: 'ride_seed_3',
    passengerId: 'usr_rahul',
    passengerName: 'রাহুল আহমেদ (Rahul)',
    passengerPhone: '01711223344',
    driverId: 'drv_rafiq',
    driverName: 'রফিকুল ইসলাম (Rafiq)',
    driverPhone: '01833445566',
    driverVehicleNumber: 'নড়াইল-ভ-০৪-১১২২',
    zone: 'বড়নাল ইলিয়াছাবাদ',
    pickup: 'মহাজন বাজার সংযোগ',
    dropoff: 'বড়নাল ঘাট',
    distanceKm: 8.1,
    vehicleType: 'ভ্যান',
    fare: 117,
    commissionRate: 10,
    commissionAmount: 12,
    commissionDeducted: true,
    paymentMethod: 'Nagad',
    transactionId: 'NG442190',
    status: 'completed',
    createdAt: now - 1800000,
    updatedAt: now - 1400000,
  },
  {
    id: 'ride_seed_4',
    passengerId: 'usr_sakib',
    passengerName: 'সাকিব হাসান (Sakib)',
    passengerPhone: '01911223344',
    driverId: 'drv_karim',
    driverName: 'করিম মিয়া (Karim)',
    driverPhone: '01811223344',
    driverVehicleNumber: 'নড়াইল-ল-১২-৪৫২১',
    zone: 'নড়াইল সদর',
    pickup: 'নড়াইল সদর হাসপাতাল স্ট্যান্ড',
    dropoff: 'লোহাগড়া কেন্দ্রীয় বাস স্ট্যান্ড',
    distanceKm: 7.5,
    vehicleType: 'মটরবাইক',
    fare: 180,
    commissionRate: 10,
    commissionAmount: 18,
    commissionDeducted: true,
    paymentMethod: 'Cash',
    transactionId: '',
    status: 'completed',
    createdAt: now - 86400000,
    updatedAt: now - 86400000 + 900000,
  },
  {
    id: 'ride_seed_5',
    passengerId: 'usr_tania',
    passengerName: 'তানিয়া আক্তার (Tania)',
    passengerPhone: '01755667788',
    driverId: 'drv_mahmud',
    driverName: 'মাহমুদ হাসান (Mahmud)',
    driverPhone: '01844556677',
    driverVehicleNumber: 'নড়াইল-গ-৩৪-৭৮৯০',
    zone: 'নড়াইল সদর',
    pickup: 'রূপগঞ্জ বাজার কেন্দ্রীয় মোড়',
    dropoff: 'যশোর দড়াটানা মোড়',
    distanceKm: 28.0,
    vehicleType: 'প্রাইভেট কার',
    fare: 450,
    commissionRate: 10,
    commissionAmount: 45,
    commissionDeducted: true,
    paymentMethod: 'bKash',
    transactionId: 'BK7712098C',
    status: 'completed',
    createdAt: now - 86400000 * 2,
    updatedAt: now - 86400000 * 2 + 2400000,
  },
];

export const DEFAULT_CUSTOM_LOCATIONS: CustomLocation[] = [
  {
    id: 'loc_narail_hospital',
    nameBn: 'নড়াইল সদর হাসপাতাল স্ট্যান্ড',
    nameEn: 'Narail Sadar Hospital Stand',
    searchKeywords: 'Narail Sadar Hospital, Hospital Stand, Narail, নড়াইল সদর হাসপাতাল',
    upazila: 'নড়াইল সদর',
    district: 'নড়াইল',
    lat: 23.1686,
    lng: 89.5052,
    landmarkNote: 'হাসপাতাল প্রধান ফটকের সামনে',
    active: true,
    createdAt: now - 86400000 * 5,
    updatedAt: now - 86400000 * 5,
  },
  {
    id: 'loc_rupganj_bazar',
    nameBn: 'রূপগঞ্জ বাজার কেন্দ্রীয় মোড়',
    nameEn: 'Rupganj Bazar Central More',
    searchKeywords: 'Rupganj Bazar, Rupgonj Bazar, Central More, Narail, রূপগঞ্জ বাজার',
    upazila: 'নড়াইল সদর',
    district: 'নড়াইল',
    lat: 23.1605,
    lng: 89.5122,
    landmarkNote: 'বড় বাজার ও মাছ ঘাট সংযোগ',
    active: true,
    createdAt: now - 86400000 * 4,
    updatedAt: now - 86400000 * 4,
  },
  {
    id: 'loc_chitra_bridge',
    nameBn: 'চিত্রা সেতু পশ্চিম পাড় স্ট্যান্ড',
    nameEn: 'Chitra Bridge West Stand',
    searchKeywords: 'Chitra Bridge, Chitra Setu, Narail, চিত্রা সেতু',
    upazila: 'নড়াইল সদর',
    district: 'নড়াইল',
    lat: 23.1731,
    lng: 89.5175,
    landmarkNote: 'চিত্রা নদীর সেতু সংলগ্ন',
    active: true,
    createdAt: now - 86400000 * 4,
    updatedAt: now - 86400000 * 4,
  },
  {
    id: 'loc_lohagara_stand',
    nameBn: 'লোহাগড়া কেন্দ্রীয় বাস স্ট্যান্ড',
    nameEn: 'Lohagara Central Bus Stand',
    searchKeywords: 'Lohagara Bus Stand, Lohagora Central Stand, Laxmipasha, লোহাগড়া বাস স্ট্যান্ড',
    upazila: 'লোহাগড়া',
    district: 'নড়াইল',
    lat: 23.1795,
    lng: 89.6472,
    landmarkNote: 'লক্ষ্মীপাশা-লোহাগড়া মেইন রোড',
    active: true,
    createdAt: now - 86400000 * 3,
    updatedAt: now - 86400000 * 3,
  },
  {
    id: 'loc_kalia_bazar',
    nameBn: 'কালিয়া বাজার ও খেয়াঘাট স্ট্যান্ড',
    nameEn: 'Kalia Bazar & Ferry Ghat',
    searchKeywords: 'Kalia Bazar, Kaliya Bazar, Kheya Ghat, Kalia, কালিয়া বাজার',
    upazila: 'কালিয়া',
    district: 'নড়াইল',
    lat: 23.0425,
    lng: 89.6285,
    landmarkNote: 'উপজেলা পরিষদ ও নবগঙ্গা ঘাট',
    active: true,
    createdAt: now - 86400000 * 2,
    updatedAt: now - 86400000 * 2,
  },
  {
    id: 'loc_mahajan_ghat',
    nameBn: 'মহাজন বাজার ও ঘাট',
    nameEn: 'Mahajan Bazar & Ghat',
    searchKeywords: 'Mahajan Bazar, Mohajon Ghat, Kalia, মহাজন বাজার',
    upazila: 'কালিয়া',
    district: 'নড়াইল',
    lat: 23.0955,
    lng: 89.6255,
    landmarkNote: 'মহাজন মূল বাজার স্ট্যান্ড',
    active: true,
    createdAt: now - 86400000 * 2,
    updatedAt: now - 86400000 * 2,
  },
  ...LOHAGARA_97_LOCATIONS,
  ...JESSORE_86_LOCATIONS,
  ...REGIONAL_41_LOCATIONS,
];

export function findMissingSeedLocations(existing: CustomLocation[]): CustomLocation[] {
  const seenIds = new Set(existing.map((l) => l.id));
  const seenNames = new Set(existing.map((l) => l.nameBn.trim().toLowerCase()));
  return DEFAULT_CUSTOM_LOCATIONS.filter((seed) => {
    const normName = seed.nameBn.trim().toLowerCase();
    return !seenIds.has(seed.id) && !seenNames.has(normName);
  });
}

export function mergeMissingSeedLocations(existing: CustomLocation[]): {
  merged: CustomLocation[];
  added: CustomLocation[];
} {
  const added = findMissingSeedLocations(existing);
  if (added.length === 0) {
    return { merged: existing, added: [] };
  }
  return {
    merged: [...existing, ...added],
    added,
  };
}

export const DEFAULT_COMMISSION_PAYMENTS: CommissionPayment[] = [
  {
    id: 'cpay_seed_1',
    driverId: 'drv_karim',
    driverName: 'করিম মিয়া (Karim)',
    driverPhone: '01811223344',
    amount: 13,
    method: 'bKash',
    note: 'ট্রিপ কমিশন নিষ্পত্তি',
    paidAt: now - 3600000,
    createdAt: now - 3600000,
  },
  {
    id: 'cpay_seed_2',
    driverId: 'drv_jamal',
    driverName: 'জামাল উদ্দিন (Jamal)',
    driverPhone: '01822334455',
    amount: 10,
    method: 'Cash',
    note: 'লোহাগড়া ট্রিপ কমিশন পরিশোধ',
    paidAt: now - 1800000,
    createdAt: now - 1800000,
  },
  {
    id: 'cpay_seed_3',
    driverId: 'drv_mahmud',
    driverName: 'মাহমুদ হাসান (Mahmud)',
    driverPhone: '01844556677',
    amount: 25,
    method: 'Nagad',
    note: 'আংশিক কমিশন জমা',
    paidAt: now - 86400000,
    createdAt: now - 86400000,
  },
];

function findPointCoordInZones(
  zones: Zone[],
  locationName: string,
  preferredZone?: Zone
): { coord: [number, number]; key: string } | null {
  const normalized = locationName.trim();
  if (!normalized) return null;

  if (preferredZone) {
    const localMatch = preferredZone.points.find(
      (p) => p.nameBn === normalized || p.nameEn.toLowerCase() === normalized.toLowerCase()
    );
    if (localMatch) {
      return {
        coord: getPointLatLng(preferredZone, localMatch),
        key: `${preferredZone.id}:${localMatch.id}`,
      };
    }
  }

  for (const z of zones) {
    const match = z.points.find(
      (p) =>
        p.nameBn === normalized ||
        p.nameEn.toLowerCase() === normalized.toLowerCase() ||
        `${p.nameBn} (${z.nameBn})` === normalized
    );
    if (match) {
      return {
        coord: getPointLatLng(z, match),
        key: `${z.id}:${match.id}`,
      };
    }
  }

  return null;
}

export function calculateZoneDistanceKm(
  zone: Zone | undefined,
  pickupName: string,
  dropoffName: string,
  allZones: Zone[] = DEFAULT_ZONES
): number {
  const cleanPickup = pickupName.trim();
  const cleanDropoff = dropoffName.trim();
  if (!cleanPickup || !cleanDropoff || cleanPickup === cleanDropoff) {
    return 0;
  }

  const p1 = findPointCoordInZones(allZones, cleanPickup, zone);
  const p2 = findPointCoordInZones(allZones, cleanDropoff, zone);
  if (p1 && p2) {
    if (p1.key === p2.key) return 0;
    return haversineDistanceKm(p1.coord, p2.coord);
  }
  return 3.5;
}

export interface FarePricingOptions {
  fareRoundingStep?: 1 | 5 | 10;
  globalAdjustmentPercent?: number;
  nightPeakEnabled?: boolean;
  nightPeakCharge?: number;
}

export interface FareBreakdown {
  baseFare: number;
  distanceCharge: number;
  extraCharge: number;
  subtotal: number;
  adjustmentPercent: number;
  adjustmentAmount: number;
  minFare: number;
  roundingStep: 1 | 5 | 10;
  finalFare: number;
  minFareApplied: boolean;
}

export function calculateFareBreakdown(
  fareConfig: VehicleFare | undefined,
  distanceKm: number,
  pricing?: FarePricingOptions
): FareBreakdown {
  const step: 1 | 5 | 10 =
    pricing?.fareRoundingStep === 10 || pricing?.fareRoundingStep === 1
      ? pricing.fareRoundingStep
      : DEFAULT_FARE_ROUNDING_STEP;
  const safeCfgBase =
    fareConfig && Number.isFinite(fareConfig.baseFare) ? Math.max(0, Math.round(fareConfig.baseFare)) : 0;
  const safeCfgMin =
    fareConfig && Number.isFinite(fareConfig.minFare ?? fareConfig.baseFare)
      ? Math.max(0, Math.round((fareConfig.minFare ?? fareConfig.baseFare) || 0))
      : safeCfgBase;

  if (!fareConfig || !Number.isFinite(distanceKm) || distanceKm <= 0) {
    return {
      baseFare: safeCfgBase,
      distanceCharge: 0,
      extraCharge: 0,
      subtotal: 0,
      adjustmentPercent: 0,
      adjustmentAmount: 0,
      minFare: safeCfgMin,
      roundingStep: step,
      finalFare: 0,
      minFareApplied: false,
    };
  }

  const baseFare = safeCfgBase;
  const perKmRate = Number.isFinite(fareConfig.perKmRate) ? Math.max(0, Math.round(fareConfig.perKmRate)) : 0;
  const minFare = safeCfgMin;
  const vehicleExtra = Number.isFinite(fareConfig.extraCharge)
    ? Math.max(0, Math.round(fareConfig.extraCharge || 0))
    : 0;
  const peakExtra =
    pricing?.nightPeakEnabled && Number.isFinite(pricing.nightPeakCharge)
      ? Math.max(0, Math.round(pricing.nightPeakCharge || 0))
      : 0;
  const extraCharge = vehicleExtra + peakExtra;

  const distanceCharge = Math.max(0, Math.round(distanceKm * perKmRate));
  const subtotal = baseFare + distanceCharge + extraCharge;

  const globalAdj = Number.isFinite(pricing?.globalAdjustmentPercent)
    ? (pricing?.globalAdjustmentPercent as number)
    : 0;
  const vehicleAdj = Number.isFinite(fareConfig.adjustmentPercent)
    ? (fareConfig.adjustmentPercent as number)
    : 0;
  const rawAdj = globalAdj + vehicleAdj;
  const adjustmentPercent = Math.max(-50, Math.min(200, Math.round(rawAdj)));
  const adjustmentAmount =
    adjustmentPercent !== 0 ? Math.round((subtotal * adjustmentPercent) / 100) : 0;

  const rawTotal = Math.max(0, subtotal + adjustmentAmount);
  const roundedTotal = step > 1 ? Math.round(rawTotal / step) * step : Math.round(rawTotal);
  const finalFare = Math.max(minFare, roundedTotal);

  return {
    baseFare,
    distanceCharge,
    extraCharge,
    subtotal,
    adjustmentPercent,
    adjustmentAmount,
    minFare,
    roundingStep: step,
    finalFare,
    minFareApplied: finalFare === minFare && roundedTotal < minFare,
  };
}

export function calculateFare(
  fareConfig: VehicleFare | undefined,
  distanceKm: number,
  pricing?: FarePricingOptions
): number {
  return calculateFareBreakdown(fareConfig, distanceKm, pricing).finalFare;
}

export function getDriverWalletBalance(driver: Pick<Driver, 'walletBalance'> | undefined | null): number {
  if (!driver) return INITIAL_RIDER_WALLET_BALANCE;
  return typeof driver.walletBalance === 'number' && Number.isFinite(driver.walletBalance)
    ? driver.walletBalance
    : INITIAL_RIDER_WALLET_BALANCE;
}

export function calculateCommissionAmount(
  fare: number,
  commissionRate = DEFAULT_COMMISSION_RATE,
  commissionMode: CommissionMode = DEFAULT_COMMISSION_MODE,
  fixedCommissionAmount = DEFAULT_FIXED_COMMISSION
): number {
  if (!Number.isFinite(fare) || fare <= 0) return 0;
  const cleanFare = Math.round(fare);
  if (commissionMode === 'fixed') {
    const cleanFixed = Number.isFinite(fixedCommissionAmount)
      ? Math.max(0, Math.round(fixedCommissionAmount))
      : 0;
    return Math.min(cleanFare, cleanFixed);
  }
  if (!Number.isFinite(commissionRate) || commissionRate <= 0) return 0;
  return Math.max(0, Math.round((cleanFare * commissionRate) / 100));
}


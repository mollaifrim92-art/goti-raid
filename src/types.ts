export type VehicleType =
  | 'ভ্যান'
  | 'ইজিবাইক'
  | 'মটরবাইক'
  | 'প্রাইভেট কার'
  | 'এ্যাম্বুলেন্স';

export type PaymentMethod = 'Cash' | 'bKash' | 'Nagad';

export type RideStatus =
  | 'searching'
  | 'accepted'
  | 'arrived'
  | 'on_trip'
  | 'completed'
  | 'cancelled';

export type UserStatus = 'active' | 'blocked';
export type DriverStatus = 'approved' | 'suspended' | 'blocked' | 'pending';
export type PortalRole = 'passenger' | 'driver';
export type StaffRole = 'boss' | 'staff';
export type StaffStatus = 'active' | 'disabled';

export interface StaffAccount {
  id: string;
  email: string;
  name: string;
  designation: string;
  phone?: string;
  role: StaffRole;
  status: StaffStatus;
  allowDownloads?: boolean;
  createdBy?: string;
  createdAt: number;
  updatedAt: number;
}

export interface User {
  id: string;
  name: string;
  phone: string;
  password: string;
  securityQuestion?: string;
  recoveryPinHash?: string;
  status: UserStatus;
  createdAt: number;
  updatedAt: number;
}

export interface Driver {
  id: string;
  name: string;
  phone: string;
  password: string;
  securityQuestion?: string;
  recoveryPinHash?: string;
  vehicleType: VehicleType;
  vehicleNumber: string;
  nidNumber?: string;
  serviceArea?: string;
  adminNote?: string;
  vehicleModel?: string;
  licenseNumber?: string;
  seatCapacity?: string;
  ambulanceCategory?: string;
  hospitalName?: string;
  emergencyContactPhone?: string;
  status: DriverStatus;
  isOnline: boolean;
  walletBalance?: number;
  totalCommissionPaid?: number;
  createdAt: number;
  updatedAt: number;
}

export interface ZonePoint {
  id: string;
  nameBn: string;
  nameEn: string;
  x: number;
  y: number;
}

export type UpazilaName = 'নড়াইল সদর' | 'লোহাগড়া' | 'কালিয়া' | 'অন্যান্য';

export interface Zone {
  id: string;
  nameBn: string;
  nameEn: string;
  upazila?: UpazilaName;
  active: boolean;
  points: ZonePoint[];
}

export interface VehicleFare {
  vehicleType: VehicleType;
  nameEn: string;
  baseFare: number;
  perKmRate: number;
  minFare?: number;
  adjustmentPercent?: number;
  extraCharge?: number;
  etaMinutes: number;
  capacity: string;
  isEmergency?: boolean;
}

export type CommissionMode = 'percent' | 'fixed';

export interface CustomLocation {
  id: string;
  nameBn: string;
  nameEn?: string;
  searchKeywords?: string;
  upazila: string;
  district: string;
  lat?: number;
  lng?: number;
  landmarkNote?: string;
  active: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface CommissionPayment {
  id: string;
  driverId: string;
  driverName: string;
  driverPhone: string;
  amount: number;
  method: PaymentMethod;
  note?: string;
  paidAt: number;
  createdAt: number;
}

export interface FaresZonesConfig {
  id: string;
  zones: Zone[];
  fares: VehicleFare[];
  fareRoundingStep?: 1 | 5 | 10;
  globalAdjustmentPercent?: number;
  nightPeakEnabled?: boolean;
  nightPeakCharge?: number;
  commissionRate?: number;
  commissionMode?: CommissionMode;
  fixedCommissionAmount?: number;
  minWalletThreshold?: number;
  adminBkashNumber?: string;
  adminNagadNumber?: string;
  requireRiderApproval?: boolean;
  updatedAt: number;
}

export interface Ride {
  id: string;
  passengerId: string;
  passengerName: string;
  passengerPhone: string;
  driverId?: string;
  driverName?: string;
  driverPhone?: string;
  driverVehicleNumber?: string;
  zone: string;
  pickup: string;
  dropoff: string;
  pickupLat?: number;
  pickupLng?: number;
  dropoffLat?: number;
  dropoffLng?: number;
  distanceKm: number;
  vehicleType: VehicleType;
  fare: number;
  commissionRate?: number;
  commissionMode?: CommissionMode;
  commissionAmount?: number;
  commissionDeducted?: boolean;
  paymentMethod: PaymentMethod;
  transactionId?: string;
  isEmergency?: boolean;
  ratingByPassenger?: number;
  ratingNoteByPassenger?: string;
  ratingByDriver?: number;
  ratingNoteByDriver?: string;
  status: RideStatus;
  createdAt: number;
  updatedAt: number;
}

export type WalletTopUpMethod = 'bKash' | 'Nagad';
export type WalletTopUpStatus = 'pending' | 'approved' | 'rejected';

export interface WalletTopUpRequest {
  id: string;
  driverId: string;
  driverName: string;
  driverPhone: string;
  method: WalletTopUpMethod;
  amount: number;
  transactionId: string;
  senderPhone?: string;
  status: WalletTopUpStatus;
  adminNote?: string;
  createdAt: number;
  updatedAt: number;
  reviewedAt?: number;
}

export interface RideMessage {
  id: string;
  rideId: string;
  senderRole: 'passenger' | 'driver';
  senderId: string;
  senderName: string;
  text: string;
  createdAt: number;
}

export type ConnectionMode = 'checking' | 'firestore' | 'local';

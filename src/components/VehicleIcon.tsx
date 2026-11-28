import React from 'react';
import { VehicleType } from '../types';

interface VehicleIconProps {
  type: VehicleType;
  className?: string;
}

export const VehicleIcon: React.FC<VehicleIconProps> = ({ type, className = 'w-8 h-8' }) => {
  switch (type) {
    case 'ভ্যান':
      return (
        <svg viewBox="0 0 48 36" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="16" width="22" height="5" rx="1.5" fill="currentColor" opacity="0.2" stroke="currentColor" strokeWidth="2" />
          <path d="M26 21H34L37 13H29" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M28 11H33" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <circle cx="11" cy="26" r="5" stroke="currentColor" strokeWidth="2.2" />
          <circle cx="35" cy="26" r="5" stroke="currentColor" strokeWidth="2.2" />
          <path d="M6 16V12H24V16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'ইজিবাইক':
      return (
        <svg viewBox="0 0 48 36" fill="none" className={className} aria-hidden="true">
          <path
            d="M8 23V13C8 9.5 10.5 7 14 7H31C35 7 38 10 39 14L41 23H8Z"
            fill="currentColor"
            opacity="0.14"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M16 7V23M28 7V23" stroke="currentColor" strokeWidth="1.6" />
          <path d="M31 12H38.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="14" cy="26" r="4.5" stroke="currentColor" strokeWidth="2.2" />
          <circle cx="36" cy="26" r="4.5" stroke="currentColor" strokeWidth="2.2" />
        </svg>
      );

    case 'মটরবাইক':
      return (
        <svg viewBox="0 0 48 36" fill="none" className={className} aria-hidden="true">
          <circle cx="11" cy="25" r="5.5" stroke="currentColor" strokeWidth="2.2" />
          <circle cx="37" cy="25" r="5.5" stroke="currentColor" strokeWidth="2.2" />
          <path
            d="M11 25L18 16H27L32 11H36M27 16L37 25M17 16L13 12H9"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M19 14H25" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );

    case 'প্রাইভেট কার':
      return (
        <svg viewBox="0 0 48 36" fill="none" className={className} aria-hidden="true">
          <path
            d="M6 23V17.5C6 16 7 15 8.5 14.5L13 9.5C14 8.5 15.5 8 17 8H29C30.8 8 32.3 8.8 33.4 10L37.5 14.5C39.8 15 42 16.5 42 18.8V23H6Z"
            fill="currentColor"
            opacity="0.14"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M14 14.5H33M23.5 8.5V14.5" stroke="currentColor" strokeWidth="1.7" />
          <circle cx="14" cy="25" r="4.5" fill="white" stroke="currentColor" strokeWidth="2.2" />
          <circle cx="34" cy="25" r="4.5" fill="white" stroke="currentColor" strokeWidth="2.2" />
        </svg>
      );

    case 'এ্যাম্বুলেন্স':
      return (
        <svg viewBox="0 0 48 36" fill="none" className={className} aria-hidden="true">
          <path
            d="M5 24V11C5 9.3 6.3 8 8 8H29L35 14H40C41.7 14 43 15.3 43 17V24H5Z"
            fill="#FEE2E2"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect x="20" y="4.5" width="6" height="3.5" rx="1" fill="#EF4444" />
          <path d="M16 13.5V19.5M13 16.5H19" stroke="#DC2626" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="13" cy="26" r="4.5" fill="white" stroke="currentColor" strokeWidth="2.2" />
          <circle cx="35" cy="26" r="4.5" fill="white" stroke="currentColor" strokeWidth="2.2" />
        </svg>
      );
  }
};

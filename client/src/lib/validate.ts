import type { VehicleType } from './api';

// Quick checks so a typing mistake shows at once. The server has the final say.
export const checks = {
  name: (v: string) => (v.trim().length < 2 ? 'Enter your name' : ''),
  email: (v: string) => (/^\S+@\S+\.\S+$/.test(v.trim()) ? '' : 'Enter a valid email'),
  phone: (v: string) =>
    /^((0|254|\+254)[17]\d{8}|\+(?!254)\d{10,15})$/.test(v.replace(/[\s()-]/g, ''))
      ? ''
      : 'Enter a valid phone number, for example 0712 345 678',
  vehicleType: (v: VehicleType | '') => (v ? '' : 'Choose how you will deliver'),
  newPassword: (v: string, min = 8) => (v.length < min ? `Use at least ${min} characters` : ''),
  filled: (v: string, message: string) => (v ? '' : message),
};

export type Errors = Record<string, string>;

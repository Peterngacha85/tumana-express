import type { VehicleType } from '../constants';
import type { ISettings } from '../models';

export interface Price {
  baseFee: number;
  perKm: number;
  minFare: number;
  total: number;
}

/** base fee + km × rate, never below the minimum fare, in whole shillings. */
export function calculatePrice(
  settings: Pick<ISettings, 'pricing' | 'minFare'>,
  vehicleType: VehicleType,
  distanceKm: number,
): Price {
  const { baseFee, perKm } = settings.pricing[vehicleType];
  const { minFare } = settings;
  return { baseFee, perKm, minFare, total: Math.round(Math.max(minFare, baseFee + distanceKm * perKm)) };
}

export const paymentMethodFor = (settings: Pick<ISettings, 'codMaxKm'>, distanceKm: number) =>
  distanceKm > settings.codMaxKm ? ('prepaid_manual' as const) : ('cash_on_delivery' as const);

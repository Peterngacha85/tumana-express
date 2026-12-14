import { env } from '../config/env';
import { Settings, type ISettings } from '../models';

/** Reads the settings, creating them with the documented starting values on first use. */
export async function getSettings(): Promise<ISettings> {
  const existing = await Settings.findById('app').lean<ISettings>();
  if (existing) return existing;
  return Settings.findByIdAndUpdate(
    'app',
    {
      $setOnInsert: {
        pricing: {
          foot: { baseFee: 100, perKm: 30 },
          motorcycle: { baseFee: 150, perKm: 50 },
          car: { baseFee: 300, perKm: 80 },
        },
        minFare: env.MIN_FARE_KES,
        codMaxKm: env.CASH_ON_DELIVERY_MAX_KM,
        longDistancePaymentMode: 'manual',
        adminPhone: '',
      },
    },
    { upsert: true, returnDocument: 'after' },
  )
    .orFail()
    .lean<ISettings>();
}

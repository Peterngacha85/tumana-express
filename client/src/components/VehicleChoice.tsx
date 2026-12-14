import { Car, Footprints, Motorbike } from 'lucide-react';
import type { VehicleType } from '../lib/api';
import { FOOT_MAX_KM } from '../lib/orders';
import { Choices, type Option } from './form';

const options: Option<VehicleType>[] = [
  { value: 'foot', label: 'On foot', detail: 'Small parcels', icon: <Footprints aria-hidden /> },
  { value: 'motorcycle', label: 'Motorcycle', detail: 'Medium parcels', icon: <Motorbike aria-hidden /> },
  { value: 'car', label: 'Car', detail: 'Large or heavy', icon: <Car aria-hidden /> },
];

export const vehicleLabel = (type?: VehicleType | null) => options.find((o) => o.value === type)?.label ?? 'Not chosen';

export const vehicleIcon = (type: VehicleType) => options.find((o) => o.value === type)!.icon;

interface Props {
  legend: string;
  value: VehicleType | '';
  onChange: (value: VehicleType) => void;
  error?: string;
  /** The trip is too long to walk. */
  footTooFar?: boolean;
}

export function VehicleChoice({ footTooFar, ...props }: Props) {
  const shown = footTooFar
    ? options.map((o) => (o.value === 'foot' ? { ...o, detail: `Up to ${FOOT_MAX_KM} km`, disabled: true } : o))
    : options;
  return <Choices name="vehicleType" options={shown} {...props} />;
}

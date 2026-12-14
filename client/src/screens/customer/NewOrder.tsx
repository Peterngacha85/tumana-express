import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Choices, Field, FormError, SubmitButton } from '../../components/form';
import { describePoint, PlaceField } from '../../components/PlaceField';
import { TripMap } from '../../components/TripMap';
import { VehicleChoice, vehicleLabel } from '../../components/VehicleChoice';
import { api, ApiError, type VehicleType } from '../../lib/api';
import { formatKm, formatMoney } from '../../lib/format';
import { FOOT_MAX_KM, type Estimate, type Order, type PackageSize, type Place } from '../../lib/orders';
import { useSubmit } from '../../lib/useSubmit';
import { checks } from '../../lib/validate';

const suggestedVehicle: Record<PackageSize, VehicleType> = { small: 'foot', medium: 'motorcycle', large: 'car' };
type End = 'pickup' | 'dropoff';

export function NewOrder() {
  const navigate = useNavigate();
  const [pickup, setPickup] = useState<Place | null>(null);
  const [dropoff, setDropoff] = useState<Place | null>(null);
  const [tapFor, setTapFor] = useState<End>('pickup');
  const [packageSize, setPackageSize] = useState<PackageSize>('small');
  const [chosenVehicle, setChosenVehicle] = useState<VehicleType>(suggestedVehicle.small);
  const [receiverName, setReceiverName] = useState('');
  const [receiverPhone, setReceiverPhone] = useState('');
  const [notes, setNotes] = useState('');
  const { busy, errors, submit, clearEdited } = useSubmit();
  const {
    estimate,
    error: estimateError,
    loading,
    refresh,
    vehicleType,
    footTooFar,
  } = useEstimate(pickup, dropoff, packageSize, chosenVehicle);

  const setEnd = (end: End, place: Place | null) => {
    (end === 'pickup' ? setPickup : setDropoff)(place);
    // Once pickup is known, the next tap on the map is most likely the drop-off.
    if (end === 'pickup' && place && !dropoff) setTapFor('dropoff');
  };

  const lastTap = useRef(0);
  const pickOnMap = async ({ lat, lng }: { lat: number; lng: number }) => {
    const tap = ++lastTap.current;
    const end = tapFor;
    setEnd(end, { lat, lng, address: 'Pinned on the map' });
    const named = await describePoint(lat, lng);
    if (tap === lastTap.current) {
      (end === 'pickup' ? setPickup : setDropoff)((now) => (now?.lat === lat && now.lng === lng ? named : now));
    }
  };

  const confirm = () =>
    submit(
      {
        pickup: pickup ? '' : 'Choose a pickup from the list, or tap the map',
        dropoff: dropoff ? '' : 'Choose a drop-off from the list, or tap the map',
        'receiver.name': checks.name(receiverName) && "Enter the receiver's name",
        'receiver.phone': checks.phone(receiverPhone),
      },
      async () => {
        if (!estimate) throw new Error(estimateError || 'Wait a moment for the price, then confirm.');
        try {
          const { order } = await api.post<{ order: Order }>('/orders', {
            pickup,
            dropoff,
            packageSize,
            vehicleType,
            receiver: { name: receiverName, phone: receiverPhone },
            ...(notes.trim() && { notes }),
            quotedTotal: estimate.price.total,
          });
          await navigate(`/trips/${order.id}`, { replace: true });
        } catch (err) {
          if (err instanceof ApiError && err.code === 'PRICE_CHANGED') refresh();
          throw err;
        }
      },
    );

  const prepay = estimate?.prepayment;
  return (
    <form
      className="split"
      noValidate
      onChange={clearEdited}
      onSubmit={(e) => {
        e.preventDefault();
        void confirm();
      }}
    >
      <title>New delivery · Tumana Express</title>
      <div className="split-top stack">
        <h1>New delivery</h1>
        <PlaceField
          name="pickup"
          label="Pickup"
          value={pickup}
          onChange={(place) => setEnd('pickup', place)}
          onActive={() => setTapFor('pickup')}
          error={pickup ? '' : errors.pickup}
        />
        <PlaceField
          name="dropoff"
          label="Drop-off"
          value={dropoff}
          onChange={(place) => setEnd('dropoff', place)}
          onActive={() => setTapFor('dropoff')}
          error={dropoff ? '' : errors.dropoff}
        />
      </div>

      <div className="split-map">
        <TripMap
          label="Map. Tap to choose a place"
          pickup={pickup}
          dropoff={dropoff}
          path={estimate?.route}
          onPick={(point) => void pickOnMap(point)}
        />
        <p className="map-caption">
          Tap the map to {(tapFor === 'pickup' ? pickup : dropoff) ? 'change' : 'set'} the{' '}
          {tapFor === 'pickup' ? 'pickup' : 'drop-off'}
        </p>
      </div>

      <div className="split-rest stack">
        <Choices
          name="packageSize"
          legend="Package size"
          options={[
            { value: 'small', label: 'Small', detail: 'Fits in a bag' },
            { value: 'medium', label: 'Medium', detail: 'Fits on a motorcycle' },
            { value: 'large', label: 'Large', detail: 'Needs a car' },
          ]}
          value={packageSize}
          onChange={(size) => {
            setPackageSize(size);
            setChosenVehicle(suggestedVehicle[size]);
          }}
        />
        <VehicleChoice legend="Deliver by" value={vehicleType} onChange={setChosenVehicle} footTooFar={footTooFar} />
        <Field
          name="receiver.name"
          label="Receiver's name"
          autoComplete="off"
          value={receiverName}
          onChange={setReceiverName}
          error={errors['receiver.name']}
        />
        <Field
          name="receiver.phone"
          label="Receiver's phone"
          type="tel"
          autoComplete="off"
          placeholder="0712 345 678"
          value={receiverPhone}
          onChange={setReceiverPhone}
          error={errors['receiver.phone']}
        />
        <Field
          name="notes"
          label="Note for the rider (optional)"
          autoComplete="off"
          maxLength={200}
          placeholder="For example: ask for the parcel at reception"
          value={notes}
          onChange={setNotes}
        />
        <Choices
          name="payment"
          legend="Payment"
          options={[
            prepay
              ? { value: 'now', label: 'Pay before dispatch', detail: 'Arranged by phone' }
              : { value: 'now', label: 'Cash on delivery', detail: 'The receiver pays the rider' },
            { value: 'mpesa', label: 'M-Pesa', detail: 'Coming soon', disabled: true },
          ]}
          value="now"
          onChange={() => {}}
        />
        {prepay && (
          <p className="notice good">
            {prepay.message} {prepay.phone && <a href={`tel:${prepay.phone}`}>{prepay.phone}</a>}
          </p>
        )}
        <FormError message={errors.form || estimateError} />
      </div>

      <div className="order-bar">
        <div aria-live="polite">
          {estimate ? (
            <>
              <strong className="price">{formatMoney(estimate.price.total)}</strong>
              <span className="hint">
                {formatKm(estimate.distanceKm)} · {vehicleLabel(estimate.vehicleType)}
              </span>
            </>
          ) : (
            <span className="hint">{loading ? 'Working out the price…' : 'Choose both places to see the price'}</span>
          )}
        </div>
        <SubmitButton busy={busy} busyText="Placing order…">
          Confirm order
        </SubmitButton>
      </div>
    </form>
  );
}

/** Asks for the price whenever something that affects it changes. */
function useEstimate(pickup: Place | null, dropoff: Place | null, packageSize: PackageSize, chosen: VehicleType) {
  const [result, setResult] = useState<{ key: string; estimate: Estimate | null; error: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const ends = pickup && dropoff ? [pickup.lat, pickup.lng, dropoff.lat, dropoff.lng].join() : '';
  // Remembered per pair of places, so walking is offered again once they are closer together.
  const [farEnds, setFarEnds] = useState('');
  const footTooFar = !!ends && farEnds === ends;
  const vehicleType = footTooFar && chosen === 'foot' ? 'motorcycle' : chosen;
  // Coordinates only: a nicer name arriving for the same point must not ask for the price again.
  const key =
    pickup && dropoff
      ? JSON.stringify([pickup.lat, pickup.lng, dropoff.lat, dropoff.lng, packageSize, vehicleType, attempt])
      : '';

  useEffect(() => {
    if (!key) return;
    const [pLat, pLng, dLat, dLng, size, vehicle] = JSON.parse(key);
    let current = true;
    const isFar = () => setFarEnds([pLat, pLng, dLat, dLng].join());
    api
      .post<Estimate>('/orders/estimate', {
        pickup: { address: 'Pickup', lat: pLat, lng: pLng },
        dropoff: { address: 'Drop-off', lat: dLat, lng: dLng },
        packageSize: size,
        vehicleType: vehicle,
      })
      .then(
        (estimate) => {
          if (!current) return;
          if (estimate.distanceKm > FOOT_MAX_KM) isFar();
          setResult({ key, estimate, error: '' });
        },
        (err: Error) => {
          if (!current) return;
          if (err instanceof ApiError && err.code === 'TOO_FAR_ON_FOOT') isFar(); // asks again for a motorcycle
          else setResult({ key, estimate: null, error: err.message });
        },
      );
    return () => {
      current = false;
    };
  }, [key]);

  // A price for other places or another vehicle is never shown.
  const fresh = key && result?.key === key ? result : null;
  return {
    estimate: fresh?.estimate ?? null,
    error: fresh?.error ?? '',
    loading: !!key && !fresh,
    vehicleType,
    footTooFar,
    refresh: () => setAttempt((n) => n + 1),
  };
}

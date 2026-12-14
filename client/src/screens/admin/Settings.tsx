import { useState } from 'react';
import { Field, FormError, SubmitButton } from '../../components/form';
import { PushCard } from '../../components/PushCard';
import { vehicleLabel } from '../../components/VehicleChoice';
import type { AppSettings } from '../../lib/admin';
import { api, type VehicleType } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import { useLoad } from '../../lib/useLoad';
import { useSubmit } from '../../lib/useSubmit';
import { checks } from '../../lib/validate';
import { OutcomeMessage } from './parts';

export function Settings() {
  const { data, error } = useLoad<{ settings: AppSettings }>('/admin/settings');
  return (
    <>
      <title>Settings · Tumana Express</title>
      <h1>Settings</h1>
      <PushCard />
      {data ? (
        <SettingsForm initial={data.settings} />
      ) : error ? (
        <FormError message={error} />
      ) : (
        <p role="status" className="muted">
          Loading…
        </p>
      )}
    </>
  );
}

const VEHICLES: VehicleType[] = ['foot', 'motorcycle', 'car'];
/** Short enough for every vehicle, long enough to show what the rate per km does. */
const EXAMPLE_KM = 5;

/** Every input by its name, which is also how the server names it in an error. */
type Values = Record<string, string>;
const toValues = ({ pricing, minFare, codMaxKm, adminPhone }: AppSettings): Values => ({
  adminPhone,
  minFare: String(minFare),
  codMaxKm: String(codMaxKm),
  ...Object.fromEntries(
    VEHICLES.flatMap((v) => [
      [`pricing.${v}.baseFee`, String(pricing[v].baseFee)],
      [`pricing.${v}.perKm`, String(pricing[v].perKm)],
    ]),
  ),
});

const toNumber = (text = '') => {
  const plain = text.replace(/[\s,]/g, '');
  return /^\d+(\.\d{1,2})?$/.test(plain) ? Number(plain) : null;
};

function SettingsForm({ initial }: { initial: AppSettings }) {
  // What the server had when the form was filled in. Only differences are sent, so an admin
  // who changes a price does not undo what another admin just saved.
  const [saved, setSaved] = useState(() => toValues(initial));
  const [values, setValues] = useState(saved);
  const [done, setDone] = useState('');
  const { busy, errors, submit, clearEdited } = useSubmit();

  const field = (name: string) => ({
    name,
    value: values[name]!,
    onChange: (value: string) => setValues((now) => ({ ...now, [name]: value })),
    error: errors[name],
    autoComplete: 'off',
  });

  const changed = (name: string) => values[name]!.trim() !== saved[name];
  const save = () => {
    setDone('');
    const checked: Values = { adminPhone: values.adminPhone!.trim() && checks.phone(values.adminPhone!) };
    for (const [name, value] of Object.entries(values)) {
      if (name !== 'adminPhone') checked[name] = toNumber(value) === null ? 'Enter a number' : '';
    }
    return submit(checked, async () => {
      const vehicles = VEHICLES.filter((v) => changed(`pricing.${v}.baseFee`) || changed(`pricing.${v}.perKm`));
      const body = {
        ...(changed('adminPhone') && { adminPhone: values.adminPhone!.trim() }),
        ...(changed('minFare') && { minFare: toNumber(values.minFare) }),
        ...(changed('codMaxKm') && { codMaxKm: toNumber(values.codMaxKm) }),
        ...(vehicles.length > 0 && {
          pricing: Object.fromEntries(
            vehicles.map((v) => [
              v,
              { baseFee: toNumber(values[`pricing.${v}.baseFee`]), perKm: toNumber(values[`pricing.${v}.perKm`]) },
            ]),
          ),
        }),
      };
      if (Object.keys(body).length === 0) return setDone('Nothing was changed.');
      const { settings } = await api.patch<{ settings: AppSettings }>('/admin/settings', body);
      setSaved(toValues(settings));
      setValues(toValues(settings));
      setDone('Saved. New orders use these settings from now on.');
    });
  };

  return (
    <form
      className="settings"
      noValidate
      onChange={(e) => {
        setDone('');
        clearEdited(e);
      }}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <section className="panel stack" aria-labelledby="phone-title">
        <h2 id="phone-title">Your phone number</h2>
        <Field
          {...field('adminPhone')}
          label="Phone number customers and riders can call"
          type="tel"
          placeholder="0712 345 678"
          hint={
            values.adminPhone!.trim()
              ? 'Shown when a customer has to pay first, and to riders with a problem.'
              : 'Without it, customers with a long-distance order do not know how to pay.'
          }
        />
      </section>

      <section className="panel stack" aria-labelledby="prices-title">
        <h2 id="prices-title">Prices (KES)</h2>
        {VEHICLES.map((vehicle) => (
          <fieldset key={vehicle} className="rate">
            <legend className="legend">{vehicleLabel(vehicle)}</legend>
            <Field {...field(`pricing.${vehicle}.baseFee`)} label="Starting price" inputMode="decimal" />
            <Field {...field(`pricing.${vehicle}.perKm`)} label="Each km" inputMode="decimal" />
            <p className="hint">{example(values, vehicle)}</p>
          </fieldset>
        ))}
        <Field
          {...field('minFare')}
          label="Lowest price for any delivery"
          inputMode="decimal"
          hint="Short trips never cost less than this."
        />
      </section>

      <section className="panel stack" aria-labelledby="cash-limit-title">
        <h2 id="cash-limit-title">Cash on delivery</h2>
        <Field
          {...field('codMaxKm')}
          label="Longest trip paid in cash (km)"
          inputMode="decimal"
          hint="For longer trips the customer calls you and pays before we look for a rider."
        />
        <p className="muted">M-Pesa is coming soon.</p>
      </section>

      <div className="stack settings-save">
        <FormError message={errors.form} />
        <SubmitButton busy={busy} busyText="Saving…">
          Save settings
        </SubmitButton>
        <OutcomeMessage outcome={done ? { ok: true, message: done } : null} />
      </div>
    </form>
  );
}

function example(values: Values, vehicle: VehicleType): string {
  const baseFee = toNumber(values[`pricing.${vehicle}.baseFee`]);
  const perKm = toNumber(values[`pricing.${vehicle}.perKm`]);
  const minFare = toNumber(values.minFare);
  if (baseFee === null || perKm === null || minFare === null) return '';
  return `A ${EXAMPLE_KM} km trip costs ${formatMoney(Math.round(Math.max(minFare, baseFee + EXAMPLE_KM * perKm)))}.`;
}

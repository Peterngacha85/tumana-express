import { Star } from 'lucide-react';
import { useState } from 'react';
import { Field, FormError, SubmitButton } from '../../components/form';
import { api } from '../../lib/api';
import { useSubmit } from '../../lib/useSubmit';

const words = ['', 'Very bad', 'Bad', 'Okay', 'Good', 'Excellent'];

export function RateRider({ orderId, riderName, onRated }: { orderId: string; riderName: string; onRated: () => void }) {
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const { busy, errors, submit, clearEdited } = useSubmit();

  return (
    <form
      className="panel stack"
      noValidate
      onChange={clearEdited}
      onSubmit={(e) => {
        e.preventDefault();
        void submit({ stars: stars ? '' : 'Choose a number of stars' }, async () => {
          await api.post(`/orders/${orderId}/rating`, { stars, ...(comment.trim() && { comment }) });
          onRated();
        });
      }}
    >
      <fieldset className="choices">
        <legend>
          <h2>How was {riderName.split(' ')[0]}?</h2>
        </legend>
        <div className="stars">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className={n <= stars ? 'on' : ''}>
              <input
                type="radio"
                name="stars"
                checked={stars === n}
                onChange={() => setStars(n)}
                aria-invalid={!!errors.stars}
                aria-label={`${n} ${n === 1 ? 'star' : 'stars'}, ${words[n]}`}
              />
              <Star size={34} aria-hidden />
            </label>
          ))}
          <span className="muted">{words[stars]}</span>
        </div>
        {errors.stars && <p className="error">{errors.stars}</p>}
      </fieldset>
      <Field name="comment" label="Comment (optional)" maxLength={300} value={comment} onChange={setComment} />
      <FormError message={errors.form} />
      <SubmitButton busy={busy} busyText="Sending…">
        Send rating
      </SubmitButton>
    </form>
  );
}

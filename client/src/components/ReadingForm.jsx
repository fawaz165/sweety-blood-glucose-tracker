import { useState } from 'react';
import { api } from '../api.js';
import { SLOTS } from '../slots.js';
import { validateReadingInput } from '../validation.js';

/**
 * Add or edit one reading. The server does the validation, and its messages are shown as they are.
 * Slots that already have a reading for this date are disabled when adding.
 */
export default function ReadingForm({ token, date, editing, initialSlot, taken, onSaved, onCancel }) {
  const isEdit = Boolean(editing);
  const firstFreeSlot = SLOTS.find((s) => !taken[s.key])?.key ?? SLOTS[0].key;

  const [slot, setSlot] = useState(initialSlot ?? (isEdit ? editing.slot : firstFreeSlot));
  const [value, setValue] = useState(isEdit ? String(editing.value) : '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    const validationError = validateReadingInput({ reading_date: date, slot, value });
    if (validationError) {
      setError(validationError);
      return;
    }
    setBusy(true);
    try {
      const body = { reading_date: date, slot, value };
      if (isEdit) {
        await api(`/readings/${editing.id}`, { method: 'PUT', token, body });
      } else {
        await api('/readings', { method: 'POST', token, body });
      }
      setValue('');
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card reading-form" onSubmit={submit}>
      <h3>{isEdit ? 'Edit reading' : 'Add reading'}</h3>

      <label>
        Time slot
        <select value={slot} onChange={(e) => setSlot(e.target.value)} required>
          {SLOTS.map((s) => {
            const takenByOther = taken[s.key] && taken[s.key].id !== editing?.id;
            return (
              <option key={s.key} value={s.key} disabled={takenByOther}>
                {s.label}{takenByOther ? ' (already added)' : ''}
              </option>
            );
          })}
        </select>
      </label>

      <label>
        Glucose (mg/dl)
        <input
          type="number"
          inputMode="numeric"
          placeholder="e.g. 110"
          min="40"
          max="600"
          step="1"
          required
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </label>

      {error && <p role="alert" className="error">{error}</p>}

      <div className="form-actions">
        <button type="submit" disabled={busy}>
          {busy ? 'Saving…' : isEdit ? 'Save changes' : 'Add reading'}
        </button>
        {isEdit && <button type="button" className="secondary" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}

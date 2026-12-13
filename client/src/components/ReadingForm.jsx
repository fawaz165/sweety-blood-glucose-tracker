import { useEffect, useState } from 'react';
import { api, todayString } from '../api.js';
import { SLOTS } from '../slots.js';
import { validateReadingInput } from '../validation.js';

/**
 * Add or edit one reading. Frontend checks mirror server validation, and
 * slots that already have a reading for this date are disabled when adding
 * or when editing a different slot.
 */
export default function ReadingForm({
  token,
  date,
  editing = null,
  initialSlot,
  taken = {},
  onSaved,
  onCancel,
}) {
  const isEdit = Boolean(editing);
  const firstFreeSlot = SLOTS.find((s) => !taken[s.key] || taken[s.key].id === editing?.id)?.key ?? '';
  const allSlotsTaken = !isEdit && SLOTS.every((s) => Boolean(taken[s.key]));

  const [slot, setSlot] = useState(
    initialSlot !== undefined ? initialSlot : (isEdit ? editing.slot : firstFreeSlot),
  );
  const [value, setValue] = useState(isEdit ? String(editing.value) : '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Keep selected slot aligned with available slots if readings load or change after mount.
  useEffect(() => {
    if (isEdit) return;
    if (slot && taken[slot] && taken[slot].id !== editing?.id) {
      setSlot(firstFreeSlot);
    } else if (!slot && initialSlot === undefined && firstFreeSlot) {
      setSlot(firstFreeSlot);
    }
  }, [isEdit, slot, taken, editing?.id, firstFreeSlot, initialSlot]);

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setError('');

    if (allSlotsTaken) {
      setError('All four time slots already have readings for this date.');
      return;
    }

    const validationError = validateReadingInput(
      { reading_date: date, slot, value },
      todayString(),
      { taken, editingId: editing?.id ?? null },
    );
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
      onSaved({ mode: isEdit ? 'edit' : 'add', slot });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card reading-form" onSubmit={submit} noValidate>
      <h3>{isEdit ? 'Edit reading' : 'Add reading'}</h3>

      {allSlotsTaken && (
        <p className="muted form-notice">
          All four time slots for this date already have readings. Edit or delete a reading above to make changes.
        </p>
      )}

      <label>
        Time slot
        <select
          value={slot}
          onChange={(e) => {
            setSlot(e.target.value);
            if (error) setError('');
          }}
          disabled={busy || allSlotsTaken}
          required
        >
          {allSlotsTaken && <option value="">All slots recorded</option>}
          {SLOTS.map((s) => {
            const takenByOther = Boolean(taken[s.key] && taken[s.key].id !== editing?.id);
            return (
              <option key={s.key} value={s.key} disabled={takenByOther}>
                {s.label}{takenByOther ? ' (already added)' : ''}
              </option>
            );
          })}
        </select>
      </label>

      <div className="field-group">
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
            aria-describedby="glucose-hint"
            disabled={busy || allSlotsTaken}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              if (error) setError('');
            }}
          />
        </label>
        <span id="glucose-hint" className="field-hint">Whole number between 40 and 600 mg/dl.</span>
      </div>

      {error && <p role="alert" className="error">{error}</p>}

      <div className="form-actions">
        <button type="submit" disabled={busy || allSlotsTaken}>
          {busy ? 'Saving…' : isEdit ? 'Save changes' : 'Add reading'}
        </button>
        {isEdit && (
          <button type="button" className="secondary" disabled={busy} onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import ReadingForm from './ReadingForm.jsx';
import { SLOTS } from '../slots.js';

export default function ReadingsPage({ token, date }) {
  const [readings, setReadings] = useState([]);
  const [error, setError] = useState('');
  // null = nothing selected; { id, ... } = editing a reading; { slot } = adding to a slot
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    setError('');
    try {
      setReadings(await api(`/readings?date=${date}`, { token }));
    } catch (err) {
      setError(err.message);
    }
  }, [token, date]);

  useEffect(() => {
    setSelected(null);
    load();
  }, [load]);

  const bySlot = Object.fromEntries(readings.map((r) => [r.slot, r]));

  async function remove(reading) {
    if (!window.confirm(`Delete the ${reading.slot_label} reading (${reading.value} mg/dl)?`)) return;
    try {
      await api(`/readings/${reading.id}`, { method: 'DELETE', token });
      setSelected(null);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  const formKey = selected?.id ? `edit-${selected.id}` : `new-${selected?.slot ?? 'none'}`;

  return (
    <section className="readings-page">
      {error && <p role="alert" className="error">{error}</p>}

      <div className="card">
        <h2>Readings for {date}</h2>
        <ul className="slot-list">
          {SLOTS.map((slot) => {
            const reading = bySlot[slot.key];
            return (
              <li key={slot.key}>
                <span className="slot-name">{slot.label}</span>
                {reading ? (
                  <>
                    <span className="slot-value">{reading.value} mg/dl</span>
                    <button className="secondary" onClick={() => setSelected(reading)}>Edit</button>
                    <button className="danger" onClick={() => remove(reading)}>Delete</button>
                  </>
                ) : (
                  <>
                    <span className="muted slot-value">Not recorded</span>
                    <button className="secondary" onClick={() => setSelected({ slot: slot.key })}>Add</button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <ReadingForm
        key={formKey}
        token={token}
        date={date}
        editing={selected?.id ? selected : null}
        initialSlot={selected?.slot}
        taken={bySlot}
        onSaved={async () => {
          setSelected(null);
          await load();
        }}
        onCancel={() => setSelected(null)}
      />
    </section>
  );
}

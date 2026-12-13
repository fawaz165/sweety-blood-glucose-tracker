import { useEffect, useState } from 'react';
import { api, formatDisplayDate } from '../api.js';
import ReadingForm from './ReadingForm.jsx';
import { SLOTS } from '../slots.js';

const PAGE_LIMIT = 20;

export default function ReadingsPage({ token, date, onDateChange }) {
  const [readings, setReadings] = useState([]);
  const [history, setHistory] = useState(null);
  const [page, setPage] = useState(1);
  const [dayError, setDayError] = useState('');
  const [historyError, setHistoryError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [dayLoading, setDayLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [deletingId, setDeletingId] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  // null = nothing selected; { id, ... } = editing a reading; { slot } = adding to a slot
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    setSuccessMessage('');
  }, [date]);

  useEffect(() => {
    let cancelled = false;
    setSelected(null);
    setDayError('');
    setDayLoading(true);
    api(`/readings?date=${encodeURIComponent(date)}&page=1&limit=${PAGE_LIMIT}`, { token })
      .then((result) => !cancelled && setReadings(result.readings))
      .catch((err) => !cancelled && setDayError(err.message))
      .finally(() => !cancelled && setDayLoading(false));
    return () => {
      cancelled = true;
    };
  }, [date, token, refreshKey]);

  useEffect(() => {
    let cancelled = false;
    setHistoryError('');
    setHistoryLoading(true);
    api(`/readings?page=${page}&limit=${PAGE_LIMIT}`, { token })
      .then((result) => {
        if (cancelled) return;
        setHistory(result);
        if (page > Math.max(result.total_pages, 1)) setPage(Math.max(result.total_pages, 1));
      })
      .catch((err) => !cancelled && setHistoryError(err.message))
      .finally(() => !cancelled && setHistoryLoading(false));
    return () => {
      cancelled = true;
    };
  }, [page, token, refreshKey]);

  const bySlot = Object.fromEntries(readings.map((reading) => [reading.slot, reading]));

  async function remove(reading) {
    if (deletingId !== null) return;
    if (!window.confirm(`Delete the ${reading.slot_label} reading (${reading.value} mg/dl)?`)) return;
    setDayError('');
    setSuccessMessage('');
    setDeletingId(reading.id);
    try {
      await api(`/readings/${reading.id}`, { method: 'DELETE', token });
      setSelected(null);
      setSuccessMessage(`${reading.slot_label} reading deleted.`);
      setRefreshKey((key) => key + 1);
    } catch (err) {
      setDayError(err.message);
    } finally {
      setDeletingId(null);
    }
  }

  function handleSaved(info) {
    const slotLabel = SLOTS.find((s) => s.key === info?.slot)?.label;
    const action = info?.mode === 'edit' ? 'updated' : 'added';
    setDayError('');
    setSuccessMessage(slotLabel ? `${slotLabel} reading ${action}.` : `Reading ${action}.`);
    setSelected(null);
    setRefreshKey((key) => key + 1);
  }

  const formKey = selected?.id ? `edit-${selected.id}` : `new-${date}-${selected?.slot ?? 'none'}`;
  const formattedDate = date ? formatDisplayDate(date) : '';

  return (
    <section className="readings-page">
      {dayError && <p role="alert" className="error">{dayError}</p>}
      {successMessage && <p role="status" className="success">{successMessage}</p>}

      <div className="card">
        <h2>Readings for {formattedDate}</h2>
        {dayLoading && <p className="muted">Loading readings…</p>}
        <ul className="slot-list">
          {SLOTS.map((slot) => {
            const reading = bySlot[slot.key];
            const isDeleting = deletingId === reading?.id;
            return (
              <li key={slot.key}>
                <span className="slot-name">{slot.label}</span>
                {reading ? (
                  <>
                    <span className="slot-value">{reading.value} mg/dl</span>
                    <div className="slot-actions">
                      <button
                        type="button"
                        className="secondary"
                        disabled={deletingId !== null}
                        onClick={() => {
                          setSuccessMessage('');
                          setSelected(reading);
                        }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="danger"
                        disabled={deletingId !== null}
                        onClick={() => remove(reading)}
                      >
                        {isDeleting ? 'Deleting…' : 'Delete'}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <span className="muted slot-value">Not recorded</span>
                    <div className="slot-actions">
                      <button
                        type="button"
                        className="secondary"
                        disabled={deletingId !== null}
                        onClick={() => {
                          setSuccessMessage('');
                          setSelected({ slot: slot.key });
                        }}
                      >
                        Add
                      </button>
                    </div>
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
        onSaved={handleSaved}
        onCancel={() => setSelected(null)}
      />

      <div className="card reading-history">
        <h2>All readings</h2>
        {historyError && <p role="alert" className="error">{historyError}</p>}
        {historyLoading && !history && <p className="muted">Loading reading history…</p>}
        {history && history.total === 0 && !historyError && (
          <p className="empty-state">No readings recorded yet.</p>
        )}
        {history && history.total > 0 && (
          <>
            <p className="muted">{history.total} reading{history.total === 1 ? '' : 's'} in your history</p>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr><th>Date</th><th>Time slot</th><th>Glucose</th></tr>
                </thead>
                <tbody>
                  {history.readings.map((reading) => (
                    <tr key={reading.id}>
                      <td>
                        <button
                          type="button"
                          className="date-link"
                          onClick={() => onDateChange(reading.reading_date)}
                          aria-label={`View readings for ${formatDisplayDate(reading.reading_date)}`}
                        >
                          {formatDisplayDate(reading.reading_date)}
                        </button>
                      </td>
                      <td>{reading.slot_label}</td>
                      <td>{reading.value} mg/dl</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <nav className="pagination" aria-label="Reading history pages">
              <button
                type="button"
                className="secondary"
                disabled={page <= 1 || historyLoading}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                Previous
              </button>
              <span aria-live="polite">Page {page} of {history.total_pages}</span>
              <button
                type="button"
                className="secondary"
                disabled={page >= history.total_pages || historyLoading}
                onClick={() => setPage((current) => current + 1)}
              >
                Next
              </button>
            </nav>
          </>
        )}
      </div>
    </section>
  );
}

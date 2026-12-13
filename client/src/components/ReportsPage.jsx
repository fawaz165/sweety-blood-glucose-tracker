import { lazy, Suspense, useEffect, useState } from 'react';
import { api, formatDisplayDate } from '../api.js';

const MonthlyGlucoseChart = lazy(() => import('./MonthlyGlucoseChart.jsx'));

const REPORTS = [
  { key: 'daily', label: 'Daily' },
  { key: 'month-to-date', label: 'Month-to-date' },
  { key: 'monthly', label: 'Previous month' },
];

export default function ReportsPage({ token, date }) {
  const [type, setType] = useState('daily');
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setReport(null);
    setLoading(true);
    setError('');
    api(`/reports/${type}?date=${date}`, { token })
      .then((data) => !cancelled && setReport(data))
      .catch((err) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [type, date, token]);

  return (
    <section className="reports-page">
      <Suspense fallback={<p className="muted" role="status">Loading chart…</p>}>
        <MonthlyGlucoseChart token={token} date={date} />
      </Suspense>

      <div className="report-tabs" role="group" aria-label="Report period">
        {REPORTS.map((r) => (
          <button
            key={r.key}
            type="button"
            className={type === r.key ? 'tab active' : 'tab'}
            aria-pressed={type === r.key}
            onClick={() => setType(r.key)}
          >
            {r.label}
          </button>
        ))}
      </div>

      {error && <p role="alert" className="error">{error}</p>}
      {loading && !report && <p className="muted">Loading…</p>}

      {report && (
        <div className="card">
          <h2>
            {report.from === report.to
              ? formatDisplayDate(report.from)
              : `${formatDisplayDate(report.from)} – ${formatDisplayDate(report.to)}`}
          </h2>

          {report.count === 0 ? (
            <p className="empty-state">
              No readings for this period yet. Add a reading on the Readings tab and it will show up here.
            </p>
          ) : (
            <>
              <dl className="stats">
                <div><dt>Highest</dt><dd>{report.highest} mg/dl</dd></div>
                <div><dt>Lowest</dt><dd>{report.lowest} mg/dl</dd></div>
                <div><dt>Average</dt><dd>{report.average.toFixed(1)} mg/dl</dd></div>
                <div><dt>Readings</dt><dd>{report.count}</dd></div>
              </dl>

              {report.readings && (
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr><th>Time slot</th><th>Value</th></tr>
                    </thead>
                    <tbody>
                      {report.readings.map((r) => (
                        <tr key={r.id}>
                          <td>{r.slot_label}</td>
                          <td>{r.value} mg/dl</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}

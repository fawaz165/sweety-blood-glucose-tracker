import { useEffect, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, formatDisplayDate } from '../api.js';

const CHART_PAGE_LIMIT = 100;
const SLOT_ORDER = {
  fasting: 1,
  after_breakfast: 2,
  after_lunch: 3,
  after_dinner: 4,
};

function monthRange(date) {
  const [year, month] = date.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const from = `${year}-${String(month).padStart(2, '0')}-01`;
  const to = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return { from, to };
}

async function loadMonthReadings(token, from, to) {
  const readings = [];
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages) {
    const query = new URLSearchParams({ from, to, page: String(page), limit: String(CHART_PAGE_LIMIT) });
    const result = await api(`/readings?${query}`, { token });
    readings.push(...result.readings);
    totalPages = result.total_pages;
    page += 1;
  }

  return readings
    .sort((a, b) => a.reading_date.localeCompare(b.reading_date) || SLOT_ORDER[a.slot] - SLOT_ORDER[b.slot])
    .map((reading) => ({
      ...reading,
      xLabel: `${reading.reading_date}|${reading.slot}`,
    }));
}

function ReadingTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const reading = payload[0].payload;

  return (
    <div className="chart-tooltip">
      <strong>{formatDisplayDate(reading.reading_date)}</strong>
      <p>{reading.slot_label}</p>
      <p>{reading.value} mg/dl</p>
    </div>
  );
}

export default function MonthlyGlucoseChart({ token, date }) {
  const [readings, setReadings] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const { from, to } = monthRange(date);
  const monthLabel = new Date(`${from}T00:00:00Z`).toLocaleDateString('en', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    loadMonthReadings(token, from, to)
      .then((result) => !cancelled && setReadings(result))
      .catch((err) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [token, from, to]);

  return (
    <section className="card chart-card" aria-labelledby="monthly-chart-title">
      <h2 id="monthly-chart-title">Monthly glucose readings</h2>
      <p className="muted">{monthLabel}</p>
      {loading && <p className="muted">Loading chart…</p>}
      {error && <p role="alert" className="error">{error}</p>}
      {!loading && !error && readings.length === 0 && (
        <p className="empty-state">No readings for this month yet. Add readings to see your chart.</p>
      )}
      {!loading && !error && readings.length > 0 && (
        <div className="chart-container" role="img" aria-label={`Glucose readings chart for ${monthLabel}`}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={readings} margin={{ top: 8, right: 12, bottom: 20, left: 12 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis
                dataKey="xLabel"
                interval="preserveStartEnd"
                tickFormatter={(value) => value.split('|')[0].slice(-2).replace(/^0/, '')}
                label={{ value: 'Date', position: 'insideBottom', offset: -12 }}
                tick={{ fontSize: 12 }}
              />
              <YAxis
                domain={[0, 'dataMax + 20']}
                label={{ value: 'Glucose (mg/dl)', angle: -90, position: 'insideLeft' }}
                tick={{ fontSize: 12 }}
              />
              <Tooltip content={<ReadingTooltip />} />
              <Line
                type="linear"
                dataKey="value"
                name="Glucose"
                stroke="#1f7a8c"
                strokeWidth={2}
                dot={{ r: 4 }}
                activeDot={{ r: 6 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

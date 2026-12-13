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

export function monthRange(date) {
  const [year, month] = date.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const from = `${year}-${String(month).padStart(2, '0')}-01`;
  const to = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return { from, to };
}

export function formatChartAxisDate(text) {
  if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return String(text ?? '');
  const [year, month, day] = text.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

/**
 * Groups readings by calendar date, computes each day's average glucose (rounded to 1 decimal),
 * and returns one point per date sorted chronologically without inventing empty-day points.
 */
export function aggregateReadingsByDate(readings) {
  if (!Array.isArray(readings) || readings.length === 0) return [];

  const byDate = new Map();
  for (const reading of readings) {
    if (!reading?.reading_date) continue;
    const list = byDate.get(reading.reading_date) ?? [];
    list.push(reading);
    byDate.set(reading.reading_date, list);
  }

  return [...byDate.keys()]
    .sort((a, b) => a.localeCompare(b))
    .map((readingDate) => {
      const group = byDate
        .get(readingDate)
        .slice()
        .sort((a, b) => (SLOT_ORDER[a.slot] ?? 99) - (SLOT_ORDER[b.slot] ?? 99));
      const sum = group.reduce((total, r) => total + Number(r.value), 0);
      const average = Math.round((sum / group.length) * 10) / 10;

      return {
        reading_date: readingDate,
        value: average,
        count: group.length,
        readings: group,
      };
    });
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

  return aggregateReadingsByDate(readings);
}

function ReadingTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;

  return (
    <div className="chart-tooltip">
      <strong>{formatDisplayDate(point.reading_date)}</strong>
      <p>Average: {point.value.toFixed(1)} mg/dl</p>
      <p className="muted chart-tooltip-count">
        {point.count} {point.count === 1 ? 'reading' : 'readings'}
      </p>
    </div>
  );
}

export default function MonthlyGlucoseChart({ token, date }) {
  const [points, setPoints] = useState([]);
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
    setPoints([]);
    loadMonthReadings(token, from, to)
      .then((result) => !cancelled && setPoints(result))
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
      {!loading && !error && points.length === 0 && (
        <p className="empty-state">No readings for this month yet. Add readings to see your chart.</p>
      )}
      {!loading && !error && points.length > 0 && (
        <div className="chart-container" role="img" aria-label={`Monthly average glucose chart for ${monthLabel}`}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{ top: 12, right: 20, bottom: 28, left: 12 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis
                dataKey="reading_date"
                interval="preserveStartEnd"
                minTickGap={24}
                padding={{ left: 12, right: 12 }}
                tickFormatter={formatChartAxisDate}
                label={{ value: 'Date', position: 'insideBottom', offset: -16, fill: '#6b7785', fontSize: 12 }}
                tick={{ fontSize: 12 }}
              />
              <YAxis
                width={56}
                domain={[0, 'dataMax + 20']}
                label={{
                  value: 'Glucose (mg/dl)',
                  angle: -90,
                  position: 'insideLeft',
                  offset: 4,
                  style: { textAnchor: 'middle', fill: '#6b7785', fontSize: 12 },
                }}
                tick={{ fontSize: 12 }}
              />
              <Tooltip content={<ReadingTooltip />} />
              <Line
                type="linear"
                dataKey="value"
                name="Daily average glucose"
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

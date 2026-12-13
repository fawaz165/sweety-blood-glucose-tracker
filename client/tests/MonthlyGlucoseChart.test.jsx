import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import MonthlyGlucoseChart, {
  aggregateReadingsByDate,
  formatChartAxisDate,
} from '../src/components/MonthlyGlucoseChart.jsx';
import { api } from '../src/api.js';

vi.mock('../src/api.js', async () => {
  const actual = await vi.importActual('../src/api.js');
  return {
    ...actual,
    api: vi.fn(),
  };
});

// Render lightweight chart DOM in jsdom so we can verify exact aggregated points and X-axis tick output.
vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }) => <div data-testid="responsive-container">{children}</div>,
  CartesianGrid: () => null,
  Tooltip: () => null,
  YAxis: () => null,
  Line: ({ dataKey }) => <div data-testid="chart-line" data-key={dataKey} />,
  XAxis: ({ dataKey, tickFormatter }) => (
    <div data-testid="chart-xaxis" data-key={dataKey} data-sample-format={tickFormatter?.('2026-12-13')} />
  ),
  LineChart: ({ data, children }) => (
    <div data-testid="line-chart">
      <ul data-testid="chart-points">
        {data.map((point) => (
          <li key={point.reading_date} data-date={point.reading_date} data-value={point.value}>
            {formatChartAxisDate(point.reading_date)}:{point.value}
          </li>
        ))}
      </ul>
      {children}
    </div>
  ),
}));

describe('aggregateReadingsByDate', () => {
  it('returns an empty array for empty or missing datasets', () => {
    expect(aggregateReadingsByDate([])).toEqual([]);
    expect(aggregateReadingsByDate(null)).toEqual([]);
    expect(aggregateReadingsByDate(undefined)).toEqual([]);
  });

  it('groups multiple readings on the same date into one averaged point', () => {
    const result = aggregateReadingsByDate([
      { id: 2, reading_date: '2026-12-13', slot: 'after_lunch', value: 121 },
      { id: 1, reading_date: '2026-12-13', slot: 'fasting', value: 100 },
      { id: 3, reading_date: '2026-12-13', slot: 'after_breakfast', value: 130 },
    ]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      reading_date: '2026-12-13',
      value: 117,
      count: 3,
    });
    expect(result[0].readings.map((r) => r.slot)).toEqual([
      'fasting',
      'after_breakfast',
      'after_lunch',
    ]);
  });

  it('rounds daily averages to one decimal place and sorts dates chronologically without gaps', () => {
    const result = aggregateReadingsByDate([
      { id: 4, reading_date: '2026-12-15', slot: 'fasting', value: 100 },
      { id: 5, reading_date: '2026-12-15', slot: 'after_lunch', value: 100 },
      { id: 6, reading_date: '2026-12-15', slot: 'after_dinner', value: 101 },
      { id: 1, reading_date: '2026-12-03', slot: 'fasting', value: 98 },
      { id: 2, reading_date: '2026-12-10', slot: 'fasting', value: 110 },
      { id: 3, reading_date: '2026-12-10', slot: 'after_dinner', value: 121 },
    ]);

    expect(result.map((point) => point.reading_date)).toEqual([
      '2026-12-03',
      '2026-12-10',
      '2026-12-15',
    ]);
    expect(result.map((point) => point.value)).toEqual([98, 115.5, 100.3]);
    expect(result.map((point) => point.count)).toEqual([1, 2, 3]);
  });
});

describe('formatChartAxisDate', () => {
  it('formats ISO dates as short calendar dates rather than bare day numbers', () => {
    expect(formatChartAxisDate('2026-12-13')).toBe('13 Dec');
    expect(formatChartAxisDate('2026-01-05')).toBe('5 Jan');
  });
});

describe('MonthlyGlucoseChart', () => {
  beforeEach(() => {
    vi.mocked(api).mockReset();
  });

  afterEach(() => cleanup());

  it('renders an empty state when the selected month has no readings', async () => {
    vi.mocked(api).mockResolvedValueOnce({ readings: [], total_pages: 0 });

    render(<MonthlyGlucoseChart token="tok" date="2026-12-13" />);

    expect(await screen.findByText(/No readings for this month yet/i)).toBeInTheDocument();
    expect(screen.getByText('December 2026')).toBeInTheDocument();
  });

  it('renders one x-axis date per calendar day when multiple readings share a date', async () => {
    vi.mocked(api).mockResolvedValueOnce({
      readings: [
        { id: 1, reading_date: '2026-12-13', slot: 'fasting', slot_label: 'Morning (fasting)', value: 100 },
        { id: 2, reading_date: '2026-12-13', slot: 'after_breakfast', slot_label: 'After breakfast', value: 120 },
        { id: 3, reading_date: '2026-12-13', slot: 'after_lunch', slot_label: 'After lunch', value: 140 },
        { id: 4, reading_date: '2026-12-10', slot: 'fasting', slot_label: 'Morning (fasting)', value: 95 },
      ],
      total_pages: 1,
    });

    render(<MonthlyGlucoseChart token="tok" date="2026-12-13" />);

    expect(await screen.findByRole('img', { name: /December 2026/i })).toBeInTheDocument();

    const xaxis = screen.getByTestId('chart-xaxis');
    expect(xaxis).toHaveAttribute('data-key', 'reading_date');
    expect(xaxis).toHaveAttribute('data-sample-format', '13 Dec');

    const line = screen.getByTestId('chart-line');
    expect(line).toHaveAttribute('data-key', 'value');

    const pointItems = Array.from(screen.getByTestId('chart-points').querySelectorAll('li'));
    expect(pointItems.map((el) => el.textContent)).toEqual(['10 Dec:95', '13 Dec:120']);
  });

  it('reloads data when the selected month changes', async () => {
    vi.mocked(api)
      .mockResolvedValueOnce({
        readings: [{ id: 1, reading_date: '2026-12-05', slot: 'fasting', value: 105 }],
        total_pages: 1,
      })
      .mockResolvedValueOnce({
        readings: [{ id: 2, reading_date: '2026-11-18', slot: 'fasting', value: 112 }],
        total_pages: 1,
      });

    const { rerender } = render(<MonthlyGlucoseChart token="tok" date="2026-12-13" />);
    expect(await screen.findByRole('img', { name: /December 2026/i })).toBeInTheDocument();

    rerender(<MonthlyGlucoseChart token="tok" date="2026-11-20" />);

    await waitFor(() => {
      expect(api).toHaveBeenCalledWith(
        '/readings?from=2026-11-01&to=2026-11-30&page=1&limit=100',
        { token: 'tok' },
      );
    });
    expect(await screen.findByRole('img', { name: /November 2026/i })).toBeInTheDocument();
  });

  it('displays an alert when fetching chart data fails', async () => {
    vi.mocked(api).mockRejectedValueOnce(new Error('Failed to load chart data.'));

    render(<MonthlyGlucoseChart token="tok" date="2026-12-13" />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to load chart data.');
  });
});

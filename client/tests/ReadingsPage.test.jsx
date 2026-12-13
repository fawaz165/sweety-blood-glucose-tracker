import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ReadingsPage from '../src/components/ReadingsPage.jsx';
import { api } from '../src/api.js';

vi.mock('../src/api.js', async () => {
  const actual = await vi.importActual('../src/api.js');
  return {
    ...actual,
    api: vi.fn(),
  };
});

describe('ReadingsPage', () => {
  beforeEach(() => {
    vi.mocked(api).mockReset();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  it('shows success feedback and makes a deleted slot available again', async () => {
    const fastingReading = {
      id: 11,
      reading_date: '2026-12-13',
      slot: 'fasting',
      slot_label: 'Morning (fasting)',
      value: 108,
    };

    vi.mocked(api).mockImplementation(async (path, options = {}) => {
      if (path.startsWith('/readings?date=') && (!options.method || options.method === 'GET')) {
        return { readings: [fastingReading], total: 1, page: 1, limit: 20, total_pages: 1 };
      }
      if (path.startsWith('/readings?page=') && (!options.method || options.method === 'GET')) {
        return { readings: [fastingReading], total: 1, page: 1, limit: 20, total_pages: 1 };
      }
      if (path === '/readings/11' && options.method === 'DELETE') {
        return null;
      }
      return {};
    });

    render(<ReadingsPage token="tok" date="2026-12-13" onDateChange={vi.fn()} />);

    const matches = await screen.findAllByText('108 mg/dl');
    expect(matches.length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('option', { name: 'Morning (fasting) (already added)' })).toBeDisabled();

    // Update mock so subsequent GET requests reflect the deletion.
    vi.mocked(api).mockImplementation(async (path, options = {}) => {
      if (path === '/readings/11' && options.method === 'DELETE') return null;
      return { readings: [], total: 0, page: 1, limit: 20, total_pages: 0 };
    });

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Morning (fasting) reading deleted.');
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Morning (fasting)' })).toBeEnabled();
    });
  });

  it('supports adding, editing, and paginating through reading history', async () => {
    const page1Reading = {
      id: 21,
      reading_date: '2026-12-13',
      slot: 'after_lunch',
      slot_label: 'After lunch',
      value: 145,
    };
    const page2Reading = {
      id: 22,
      reading_date: '2026-12-01',
      slot: 'fasting',
      slot_label: 'Morning (fasting)',
      value: 98,
    };

    let dayReadings = [];
    vi.mocked(api).mockImplementation(async (path, options = {}) => {
      if (path.startsWith('/readings?date=') && (!options.method || options.method === 'GET')) {
        return { readings: dayReadings, total: dayReadings.length, page: 1, limit: 20, total_pages: 1 };
      }
      if (path.startsWith('/readings?page=1&limit=20')) {
        return { readings: [page1Reading], total: 21, page: 1, limit: 20, total_pages: 2 };
      }
      if (path.startsWith('/readings?page=2&limit=20')) {
        return { readings: [page2Reading], total: 21, page: 2, limit: 20, total_pages: 2 };
      }
      if (path === '/readings' && options.method === 'POST') {
        dayReadings = [{ ...page1Reading, id: 23, slot: 'fasting', slot_label: 'Morning (fasting)', value: 112 }];
        return dayReadings[0];
      }
      if (path === '/readings/23' && options.method === 'PUT') {
        dayReadings = [{ ...page1Reading, id: 23, slot: 'fasting', slot_label: 'Morning (fasting)', value: 118 }];
        return dayReadings[0];
      }
      return {};
    });

    render(<ReadingsPage token="tok" date="2026-12-13" onDateChange={vi.fn()} />);
    expect(await screen.findByText('Page 1 of 2')).toBeInTheDocument();

    // Add a reading
    fireEvent.change(screen.getByLabelText('Glucose (mg/dl)'), { target: { value: '112' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add reading' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Morning (fasting) reading added.');
    expect(await screen.findByText('112 mg/dl')).toBeInTheDocument();

    // Edit the reading
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByLabelText('Glucose (mg/dl)'), { target: { value: '118' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Morning (fasting) reading updated.');
    expect(await screen.findByText('118 mg/dl')).toBeInTheDocument();

    // Paginate to page 2 and back
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Page 2 of 2')).toBeInTheDocument();
    expect(screen.getByText('98 mg/dl')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    expect(await screen.findByText('Page 1 of 2')).toBeInTheDocument();
  });
});

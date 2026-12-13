import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ReadingForm from '../src/components/ReadingForm.jsx';
import { api } from '../src/api.js';

vi.mock('../src/api.js', () => ({
  api: vi.fn(),
  todayString: () => '2026-12-13',
}));

const defaultProps = {
  token: 'test-token',
  date: '2026-12-12',
  taken: {},
  onSaved: vi.fn(),
  onCancel: vi.fn(),
};

function renderForm(props = {}) {
  return render(<ReadingForm {...defaultProps} {...props} />);
}

function submitWithValue(value) {
  fireEvent.change(screen.getByLabelText('Glucose (mg/dl)'), { target: { value } });
  fireEvent.submit(screen.getByRole('button', { name: /add reading|save changes/i }).closest('form'));
}

describe('ReadingForm', () => {
  beforeEach(() => {
    vi.mocked(api).mockResolvedValue({});
    defaultProps.onSaved = vi.fn();
    defaultProps.onCancel = vi.fn();
  });

  afterEach(() => cleanup());

  it('renders the reading fields and available slots', () => {
    renderForm();

    expect(screen.getByRole('heading', { name: 'Add reading' })).toBeInTheDocument();
    expect(screen.getByLabelText('Time slot')).toBeRequired();
    expect(screen.getByLabelText('Glucose (mg/dl)')).toBeRequired();
    expect(screen.getByLabelText('Glucose (mg/dl)')).toHaveAttribute('min', '40');
    expect(screen.getByLabelText('Glucose (mg/dl)')).toHaveAttribute('max', '600');
    expect(screen.getByLabelText('Glucose (mg/dl)')).toHaveAttribute('step', '1');
    expect(screen.getByRole('option', { name: 'After dinner' })).toBeInTheDocument();
  });

  it('shows required-value validation without making an API request', () => {
    renderForm();
    fireEvent.submit(screen.getByRole('button', { name: 'Add reading' }).closest('form'));

    expect(screen.getByRole('alert')).toHaveTextContent('Please enter a glucose value.');
    expect(api).not.toHaveBeenCalled();
  });

  it.each(['39', '601', '120.5'])('rejects invalid glucose value %s', (value) => {
    renderForm();
    submitWithValue(value);

    expect(screen.getByRole('alert')).toHaveTextContent('Value must be between 40 and 600 mg/dl.');
    expect(api).not.toHaveBeenCalled();
  });

  it.each(['40', '600'])('submits the accepted boundary value %s', async (value) => {
    renderForm();
    submitWithValue(value);

    await waitFor(() => expect(api).toHaveBeenCalledWith('/readings', {
      method: 'POST',
      token: 'test-token',
      body: { reading_date: '2026-12-12', slot: 'fasting', value },
    }));
    expect(defaultProps.onSaved).toHaveBeenCalledOnce();
  });

  it('requires a date and a selected time slot', () => {
    renderForm({ date: '' });
    submitWithValue('120');
    expect(screen.getByRole('alert')).toHaveTextContent('Please choose a date.');
    cleanup();

    renderForm({ initialSlot: '' });
    submitWithValue('120');
    expect(screen.getByRole('alert')).toHaveTextContent('Please choose a time slot.');
    expect(api).not.toHaveBeenCalled();
  });

  it('shows an API error message', async () => {
    vi.mocked(api).mockRejectedValueOnce(new Error('This slot is already recorded.'));
    renderForm();
    submitWithValue('120');

    expect(await screen.findByRole('alert')).toHaveTextContent('This slot is already recorded.');
  });

  it('submits updates in edit mode with the existing reading values', async () => {
    const editing = { id: 42, slot: 'after_lunch', value: 150 };
    renderForm({ editing, taken: { after_lunch: editing } });
    expect(screen.getByRole('heading', { name: 'Edit reading' })).toBeInTheDocument();
    expect(screen.getByLabelText('Time slot')).toHaveValue('after_lunch');
    expect(screen.getByLabelText('Glucose (mg/dl)')).toHaveValue(150);

    submitWithValue('151');

    await waitFor(() => expect(api).toHaveBeenCalledWith('/readings/42', {
      method: 'PUT',
      token: 'test-token',
      body: { reading_date: '2026-12-12', slot: 'after_lunch', value: '151' },
    }));
    expect(defaultProps.onSaved).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  it('disables already-recorded slots and prevents duplicate submission', () => {
    const taken = {
      fasting: { id: 1, slot: 'fasting', value: 105 },
      after_lunch: { id: 2, slot: 'after_lunch', value: 145 },
    };

    renderForm({ taken, initialSlot: 'fasting' });

    expect(screen.getByRole('option', { name: 'Morning (fasting) (already added)' })).toBeDisabled();
    expect(screen.getByRole('option', { name: 'After breakfast' })).toBeEnabled();
    expect(screen.getByRole('option', { name: 'After lunch (already added)' })).toBeDisabled();
    expect(screen.getByLabelText('Time slot')).toHaveValue('after_breakfast');
  });

  it('updates selected slot automatically when taken slots load after mount', async () => {
    const { rerender } = renderForm({ taken: {} });
    expect(screen.getByLabelText('Time slot')).toHaveValue('fasting');

    rerender(
      <ReadingForm
        {...defaultProps}
        taken={{ fasting: { id: 1, slot: 'fasting', value: 102 } }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByLabelText('Time slot')).toHaveValue('after_breakfast');
    });
  });

  it('disables submission and explains when all four slots are already recorded', () => {
    const taken = {
      fasting: { id: 1, slot: 'fasting', value: 100 },
      after_breakfast: { id: 2, slot: 'after_breakfast', value: 120 },
      after_lunch: { id: 3, slot: 'after_lunch', value: 130 },
      after_dinner: { id: 4, slot: 'after_dinner', value: 140 },
    };

    renderForm({ taken });

    expect(screen.getByText(/All four time slots for this date already have readings/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add reading' })).toBeDisabled();
    expect(screen.getByLabelText('Glucose (mg/dl)')).toBeDisabled();
  });

  it('prevents repeated submissions while saving', async () => {
    let resolveRequest;
    vi.mocked(api).mockImplementationOnce(
      () => new Promise((resolve) => { resolveRequest = resolve; }),
    );
    renderForm();

    submitWithValue('115');
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled();

    fireEvent.submit(screen.getByRole('button', { name: 'Saving…' }).closest('form'));
    expect(api).toHaveBeenCalledTimes(1);

    resolveRequest({});
    await waitFor(() => expect(defaultProps.onSaved).toHaveBeenCalledOnce());
  });
});

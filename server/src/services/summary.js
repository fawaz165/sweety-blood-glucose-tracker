// Summary statistics for a list of glucose values. Pure function.

/**
 * Highest, lowest and average (rounded to 1 decimal) of the values.
 * With no values, everything is null and count is 0 (the UI shows an empty state).
 */
export function summarizeValues(values) {
  if (values.length === 0) {
    return { count: 0, highest: null, lowest: null, average: null };
  }
  const sum = values.reduce((total, v) => total + v, 0);
  return {
    count: values.length,
    highest: Math.max(...values),
    lowest: Math.min(...values),
    average: Math.round((sum / values.length) * 10) / 10,
  };
}

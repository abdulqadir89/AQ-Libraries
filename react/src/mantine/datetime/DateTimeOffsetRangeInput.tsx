import { Group, Input, Stack } from '@mantine/core';
import { DateTimePicker } from '@mantine/dates';
import type { DateTimeOffsetRangeDto } from '../../utils/DateTimeOffsetUtils';
import { toDateTimeOffsetString } from '../../utils/DateTimeOffsetUtils';
import { useAQLocale } from '../locale';
import { toValidDate } from './toValidDate';
import type { DateTimeRangeMessages } from '../locale';

function fmt(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function shifted(base: Date, ms: number): Date {
  return new Date(base.getTime() + ms);
}

const DAY = 86_400_000;
const WEEK = 7 * DAY;

function addMonths(d: Date, n: number): Date {
  const r = new Date(d);
  r.setMonth(r.getMonth() + n);
  return r;
}

function addYears(d: Date, n: number): Date {
  const r = new Date(d);
  r.setFullYear(r.getFullYear() + n);
  return r;
}

export interface DateTimePreset {
  /** Datetime string in 'YYYY-MM-DD HH:mm:ss' format, as expected by Mantine DateTimePicker */
  value: string;
  label: string;
}

function buildPresets(
  now: Date,
  minDate: Date | undefined,
  maxDate: Date | undefined,
  m: DateTimeRangeMessages
): DateTimePreset[] {
  const candidates: DateTimePreset[] = [
    { value: fmt(addYears(now, -1)), label: m.lastYear },
    { value: fmt(addMonths(now, -1)), label: m.lastMonth },
    { value: fmt(shifted(now, -WEEK)), label: m.lastWeek },
    { value: fmt(shifted(now, -DAY)), label: m.yesterday },
    { value: fmt(now), label: m.now },
    { value: fmt(shifted(now, DAY)), label: m.tomorrow },
    { value: fmt(shifted(now, WEEK)), label: m.nextWeek },
    { value: fmt(addMonths(now, 1)), label: m.nextMonth },
    { value: fmt(addYears(now, 1)), label: m.nextYear },
  ];

  return candidates.filter(({ value }) => {
    const d = new Date(value);
    if (minDate && d < minDate) return false;
    if (maxDate && d > maxDate) return false;
    return true;
  });
}

export interface DateTimeOffsetRangeInputProps {
  /** DateTimeOffsetRangeDto with start and end ISO strings */
  value?: DateTimeOffsetRangeDto | null;
  /** Called when start or end changes */
  onChange?: (value: DateTimeOffsetRangeDto) => void;
  label?: string;
  description?: string;
  error?: string | React.ReactNode;
  required?: boolean;
  disabled?: boolean;
  clearable?: boolean;
  /** Earliest selectable date for both pickers */
  minDate?: Date;
  /** Latest selectable date for both pickers */
  maxDate?: Date;
  /**
   * Presets for the Start picker. Defaults to common relative dates filtered by
   * minDate/maxDate. Pass an empty array to disable presets.
   */
  startPresets?: DateTimePreset[];
  /**
   * Presets for the End picker. Defaults to common relative dates filtered by
   * minDate/maxDate and the selected start. Pass an empty array to disable presets.
   */
  endPresets?: DateTimePreset[];
  /** Additional wrapper style */
  style?: React.CSSProperties;
  /** Start and end stacked (default) or side by side in one row */
  layout?: 'stacked' | 'inline';
}

/**
 * A simple form input for a DateTimeOffset range using two Mantine DateTimePickers.
 *
 * - DateTimePicker naturally handles browser's local timezone via JavaScript Date
 * - Stores times as ISO 8601 strings with user's LOCAL timezone offset (not UTC)
 * - Supports open-ended ranges (start only, end only, or both)
 * - End date is constrained to >= start date when a start is selected
 */
export function DateTimeOffsetRangeInput({
  value,
  onChange,
  label,
  description,
  error,
  required,
  disabled,
  clearable = true,
  minDate,
  maxDate,
  startPresets,
  endPresets,
  style,
  layout = 'stacked',
}: DateTimeOffsetRangeInputProps) {
  const { messages: aqMessages } = useAQLocale();
  const m = aqMessages.dateTimeRange;
  const startDate = toValidDate(value?.start);
  const endDate = toValidDate(value?.end);

  // End picker's lower bound is whichever is later: minDate or the chosen start.
  const endMinDate = startDate && (!minDate || startDate > minDate) ? startDate : minDate;

  const now = new Date();
  const resolvedStartPresets = startPresets ?? buildPresets(now, minDate, maxDate, m);
  const resolvedEndPresets = endPresets ?? buildPresets(now, endMinDate, maxDate, m);

  const handleStartChange = (date: unknown) => {
    const normalized = toValidDate(date);

    // Clear end if it would become before the new start.
    const currentEnd = toValidDate(value?.end);
    const end = normalized && currentEnd && currentEnd < normalized ? null : (value?.end ?? null);

    onChange?.({ start: toDateTimeOffsetString(normalized), end });
  };

  const handleEndChange = (date: unknown) => {
    const normalized = toValidDate(date);
    onChange?.({ start: value?.start ?? null, end: toDateTimeOffsetString(normalized) });
  };

  const pickers = (
    <>
        <DateTimePicker
          label={m.start}
          placeholder={m.pickStartDateTime}
          value={startDate}
          onChange={handleStartChange}
          clearable={clearable}
          disabled={disabled}
          size="sm"
          minDate={minDate}
          maxDate={maxDate}
          presets={resolvedStartPresets}
        />
        <DateTimePicker
          label={m.end}
          placeholder={m.pickEndDateTime}
          value={endDate}
          onChange={handleEndChange}
          clearable={clearable}
          disabled={disabled}
          size="sm"
          minDate={endMinDate}
          maxDate={maxDate}
          presets={resolvedEndPresets}
        />
    </>
  );

  return (
    <Input.Wrapper label={label} description={description} error={error} required={required} style={style}>
      {layout === 'inline' ? (
        <Group grow align="flex-start" gap="sm" mt={label ? 8 : 0}>{pickers}</Group>
      ) : (
        <Stack gap="sm" mt={label ? 8 : 0}>{pickers}</Stack>
      )}
    </Input.Wrapper>
  );
}

import * as React from 'react';
import { Calendar, ChevronLeft, ChevronRight, Close } from '@montionugera/joy-icons/react';
import { useOverlay } from './useOverlay.js';
import { trapFocus } from './overlay-utils.js';
import {
  MONTH_NAMES,
  WEEKDAYS,
  toWeeks,
  formatDate,
  getMonthMatrix,
  parseDate,
  isSameDay,
  checkDateDisabled,
  moveCalendarFocus,
  type DisabledDateFn,
  type DateRangeTuple
} from './calendar-utils.js';

const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ');

export interface DatePickerProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size' | 'onChange'> {
  value?: string;
  defaultValue?: string;
  min?: string;
  max?: string;
  placeholder?: string;
  disabled?: boolean;
  error?: boolean;
  size?: 'sm' | 'md' | 'lg';
  id?: string;
  className?: string;
  allowClear?: boolean;
  disabledDate?: (current: Date) => boolean;
  blackoutDates?: string[];
  blackoutRanges?: Array<[string, string]>;
  onChange?: (date: string) => void;
}

export const DatePicker = React.forwardRef<HTMLInputElement, DatePickerProps>(
  (
    {
      value: controlledValue,
      defaultValue = '',
      min,
      max,
      placeholder = 'Select date',
      disabled = false,
      error = false,
      size = 'md',
      id,
      className = '',
      style,
      allowClear = true,
      disabledDate,
      blackoutDates,
      blackoutRanges,
      onChange,
      ...rest
    },
    forwardedRef
  ) => {
    const isControlled = controlledValue !== undefined;
    const [internalValue, setInternalValue] = React.useState<string>(defaultValue);
    const [isOpen, setIsOpen] = React.useState(false);
    const dialogId = `${React.useId()}-dialog`;

    const currentValue = isControlled ? controlledValue : internalValue;
    const activeDate = parseDate(currentValue);

    const [viewDate, setViewDate] = React.useState<Date>(() => activeDate || new Date());

    React.useEffect(() => {
      if (activeDate) {
        setViewDate(new Date(activeDate.getFullYear(), activeDate.getMonth(), 1));
      }
    }, [currentValue]);

    const wrapperRef = React.useRef<HTMLDivElement>(null);
    const panelRef = React.useRef<HTMLDivElement>(null);
    const inputRef = React.useRef<HTMLInputElement>(null);

    React.useImperativeHandle(forwardedRef, () => inputRef.current!);

    const [focusedDate, setFocusedDate] = React.useState<Date | null>(null);
    const pendingFocus = React.useRef<string | null>(null);

    const close = () => {
      setIsOpen(false);
      inputRef.current?.focus();
    };

    useOverlay(isOpen, wrapperRef, panelRef, () => setIsOpen(false));

    const focusDay = (d: Date) => {
      setFocusedDate(d);
      setViewDate(prev =>
        prev.getFullYear() === d.getFullYear() && prev.getMonth() === d.getMonth()
          ? prev
          : new Date(d.getFullYear(), d.getMonth(), 1)
      );
      pendingFocus.current = formatDate(d);
    };

    React.useEffect(() => {
      if (!isOpen || !panelRef.current) return;
      const releaseTrap = trapFocus(panelRef.current);
      focusDay(activeDate ?? new Date());
      return releaseTrap;
    }, [isOpen]);

    React.useEffect(() => {
      const key = pendingFocus.current;
      if (!key) return;
      // The cell may belong to a month that renders on the next commit; keep the request until it exists.
      const cell = panelRef.current?.querySelector<HTMLElement>(`[data-date="${key}"]`);
      if (!cell) return;
      pendingFocus.current = null;
      cell.focus();
    });

    const handleCellKeyDown = (e: React.KeyboardEvent, from: Date) => {
      const next = moveCalendarFocus(from, e.key, e.shiftKey);
      if (!next) return;
      e.preventDefault();
      focusDay(next);
    };

    const handlePanelKeyDown = (e: React.KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      }
    };

    const isDateDisabled = (d: Date) => {
      return checkDateDisabled(d, {
        min,
        max,
        disabledDate,
        blackoutDates,
        blackoutRanges
      });
    };

    const handleSelect = (dateStr: string, d: Date) => {
      if (isDateDisabled(d)) return;
      if (!isControlled) {
        setInternalValue(dateStr);
      }
      onChange?.(dateStr);
      close();
    };

    const handleClear = (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!isControlled) {
        setInternalValue('');
      }
      onChange?.('');
      inputRef.current?.focus();
    };

    const handleToday = () => {
      const today = new Date();
      if (isDateDisabled(today)) return;
      const todayStr = formatDate(today);
      handleSelect(todayStr, today);
    };

    // The roving tab stop moves with the view, so Tab still reaches the grid after a month/year button.
    const shiftView = (e: React.MouseEvent, key: 'PageUp' | 'PageDown', byYear = false) => {
      e.stopPropagation();
      const next = moveCalendarFocus(focusedDate ?? viewDate, key, byYear) as Date;
      setFocusedDate(next);
      setViewDate(new Date(next.getFullYear(), next.getMonth(), 1));
    };
    const prevYear = (e: React.MouseEvent) => shiftView(e, 'PageUp', true);
    const nextYear = (e: React.MouseEvent) => shiftView(e, 'PageDown', true);
    const prevMonth = (e: React.MouseEvent) => shiftView(e, 'PageUp');
    const nextMonth = (e: React.MouseEvent) => shiftView(e, 'PageDown');

    const viewYear = viewDate.getFullYear();
    const viewMonth = viewDate.getMonth();
    const days = getMonthMatrix(viewYear, viewMonth);

    const handleKeyDown = (e: React.KeyboardEvent) => {
      if (disabled || (e.target as Element).closest('button')) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setIsOpen(prev => !prev);
      } else if (e.key === 'ArrowDown' && !isOpen) {
        e.preventDefault();
        setIsOpen(true);
      } else if (e.key === 'Escape' && isOpen) {
        e.preventDefault();
        setIsOpen(false);
      }
    };

    return (
      <div
        ref={wrapperRef}
        className={cx(
          'joy-date-picker',
          size && `joy-date-picker--${size}`,
          isOpen && 'joy-date-picker--open',
          disabled && 'joy-date-picker--disabled',
          error && 'joy-date-picker--error',
          className
        )}
        style={style}
        role="presentation"
        onClick={() => {
          if (!disabled) setIsOpen(prev => !prev);
        }}
        onKeyDown={handleKeyDown}
      >
        <input
          ref={inputRef}
          type="text"
          readOnly
          id={id}
          className="joy-date-picker__input"
          value={currentValue}
          placeholder={placeholder}
          disabled={disabled}
          tabIndex={disabled ? -1 : 0}
          role="combobox"
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          aria-controls={isOpen ? dialogId : undefined}
          {...rest}
        />

        <div className="joy-date-picker__actions">
          {allowClear && !!currentValue && !disabled && (
            <button
              type="button"
              className="joy-date-picker__clear"
              aria-label="Clear date"
              onClick={handleClear}
            >
              <Close size={14} />
            </button>
          )}
          <span className="joy-date-picker__icon" aria-hidden="true">
            <Calendar size={16} />
          </span>
        </div>

        {isOpen && (
          <div
            ref={panelRef}
            className="joy-calendar-overlay"
            id={dialogId}
            role="dialog"
            aria-modal="true"
            aria-label="Choose date"
            tabIndex={-1}
            onClick={e => e.stopPropagation()}
            onKeyDown={handlePanelKeyDown}
          >
            <div className="joy-calendar__pane">
              <div className="joy-calendar__header">
                <div style={{ display: 'flex', gap: '2px' }}>
                  <button
                    type="button"
                    className="joy-calendar__nav-btn"
                    title="Previous Year"
                    aria-label="Previous Year"
                    onClick={prevYear}
                  >
                    <span style={{ display: 'inline-flex', letterSpacing: '-6px' }}>
                      <ChevronLeft size={11} />
                      <ChevronLeft size={11} />
                    </span>
                  </button>
                  <button
                    type="button"
                    className="joy-calendar__nav-btn"
                    title="Previous Month"
                    aria-label="Previous Month"
                    onClick={prevMonth}
                  >
                    <ChevronLeft size={13} />
                  </button>
                </div>

                <div className="joy-calendar__title">
                  <span>{MONTH_NAMES[viewMonth]}</span>
                  <span>{viewYear}</span>
                </div>

                <div style={{ display: 'flex', gap: '2px' }}>
                  <button
                    type="button"
                    className="joy-calendar__nav-btn"
                    title="Next Month"
                    aria-label="Next Month"
                    onClick={nextMonth}
                  >
                    <ChevronRight size={13} />
                  </button>
                  <button
                    type="button"
                    className="joy-calendar__nav-btn"
                    title="Next Year"
                    aria-label="Next Year"
                    onClick={nextYear}
                  >
                    <span style={{ display: 'inline-flex', letterSpacing: '-6px' }}>
                      <ChevronRight size={11} />
                      <ChevronRight size={11} />
                    </span>
                  </button>
                </div>
              </div>

              <div className="joy-calendar__grid" role="grid">
                <div className="joy-calendar__row" role="row">
                  {WEEKDAYS.map(w => (
                    <div key={w} className="joy-calendar__weekday" role="columnheader">
                      {w}
                    </div>
                  ))}
                </div>

                {toWeeks(days).map(week => (
                  <div key={week[0].dateString} className="joy-calendar__row" role="row">
                    {week.map(day => {
                      const isSelected = isSameDay(activeDate, day.date);
                      const disabledDay = isDateDisabled(day.date);

                      return (
                        <button
                          key={day.dateString}
                          type="button"
                          role="gridcell"
                          aria-selected={isSelected}
                          aria-disabled={disabledDay}
                          tabIndex={isSameDay(focusedDate, day.date) ? 0 : -1}
                          data-date={day.dateString}
                          className={cx(
                            'joy-calendar__cell',
                            !day.isCurrentMonth && 'joy-calendar__cell--muted',
                            day.isToday && 'joy-calendar__cell--today',
                            isSelected && 'joy-calendar__cell--selected',
                            disabledDay && 'joy-calendar__cell--disabled'
                          )}
                          onClick={() => handleSelect(day.dateString, day.date)}
                          onKeyDown={e => handleCellKeyDown(e, day.date)}
                        >
                          {day.dayNumber}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>

              <div className="joy-calendar__footer">
                <button
                  type="button"
                  className="joy-calendar__action-btn"
                  onClick={handleToday}
                >
                  Today
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }
);

DatePicker.displayName = 'DatePicker';

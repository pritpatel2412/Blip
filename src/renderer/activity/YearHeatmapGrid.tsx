import React, { useRef, useState } from 'react';
import type { ActivityDaySummary, ActivityHeatmapMetric, YearInBlipsPalette } from '../../main/activity/types';
import strings from '../../strings/year-in-blips.en.json';

interface YearHeatmapGridProps {
  days: ActivityDaySummary[];
  metric: ActivityHeatmapMetric;
  palette: YearInBlipsPalette;
  selectedDate: string | null;
  bestDayDate: string | null;
  petId: string;
  onSelectDate: (dateStr: string) => void;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function formatFocusWords(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m > 0) return `${h} h ${m} m`;
  if (h > 0) return `${h} h`;
  return `${m} m`;
}

function buildAriaLabel(day: ActivityDaySummary): string {
  const [y, mo, da] = day.date.split('-').map(Number);
  const weekday = WEEKDAY_SHORT[day.weekdayIndex] || 'Mon';
  const dateLabel = `${weekday} ${da} ${MONTH_SHORT[(mo - 1) % 12]}`;
  if (day.isNoData) {
    return `${dateLabel}: ${strings.levels.noDataLabel}. ${strings.levels.noDataSub}`;
  }
  const focusWords = formatFocusWords(day.focusMinutes);
  return `${dateLabel}: ${focusWords} focus, ${day.goalsDone} of ${day.goalsPlanned} goals · ${day.levelName}`;
}

function buildTooltipText(day: ActivityDaySummary, metric: ActivityHeatmapMetric): string {
  const [y, mo, da] = day.date.split('-').map(Number);
  const weekday = WEEKDAY_SHORT[day.weekdayIndex] || 'Mon';
  const header = `${weekday} ${da} ${MONTH_SHORT[(mo - 1) % 12]} ${y}`;
  if (day.isNoData) {
    return `${header} — ${strings.levels.noDataLabel}. ${strings.levels.noDataSub}`;
  }
  const metricText =
    metric === 'goals_done'
      ? `${day.goalsDone} of ${day.goalsPlanned} goals done`
      : `${formatFocusWords(day.focusMinutes)} focus`;
  return `${header} — ${metricText} (${day.levelName})`;
}

export const YearHeatmapGrid: React.FC<YearHeatmapGridProps> = ({
  days,
  metric,
  palette,
  selectedDate,
  bestDayDate,
  petId,
  onSelectDate
}) => {
  const cellRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const firstVisibleIdx = days.findIndex((d) => !d.isFuture && !d.isBeforeFirstDay);
  const defaultFocusIdx = days.findIndex((d) => d.isToday && !d.isFuture && !d.isBeforeFirstDay);
  const [focusedIdx, setFocusedIdx] = useState<number>(
    defaultFocusIdx >= 0 ? defaultFocusIdx : Math.max(0, firstVisibleIdx)
  );
  const [hoveredDay, setHoveredDay] = useState<ActivityDaySummary | null>(null);

  const totalCols = Math.ceil(days.length / 7);
  const weeks: ActivityDaySummary[][] = [];
  for (let c = 0; c < totalCols; c++) {
    weeks.push(days.slice(c * 7, c * 7 + 7));
  }

  // Place month labels above columns containing the 1st of the month (with >= 3 columns spacing)
  const monthLabels: Array<{ col: number; label: string }> = [];
  let lastLabelCol = -4;
  for (let c = 0; c < weeks.length; c++) {
    const colDays = weeks[c];
    const hasVisible = colDays.some((d) => !d.isFuture && !d.isBeforeFirstDay);
    if (!hasVisible) continue;
    const firstOfMonth = colDays.find((d) => !d.isFuture && !d.isBeforeFirstDay && d.date.endsWith('-01'));
    const target = firstOfMonth || (monthLabels.length === 0 ? colDays.find((d) => !d.isFuture && !d.isBeforeFirstDay) : undefined);
    if (target && c - lastLabelCol >= 3) {
      const m = Number(target.date.slice(5, 7));
      monthLabels.push({ col: c, label: MONTH_SHORT[(m - 1) % 12] });
      lastLabelCol = c;
    }
  }

  const moveFocus = (nextIdx: number) => {
    let idx = Math.max(0, Math.min(days.length - 1, nextIdx));
    while (idx < days.length && (days[idx].isFuture || days[idx].isBeforeFirstDay)) {
      idx += nextIdx >= focusedIdx ? 1 : -1;
      if (idx < 0 || idx >= days.length) return;
    }
    setFocusedIdx(idx);
    cellRefs.current[idx]?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent, idx: number, day: ActivityDaySummary) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      moveFocus(idx + 7);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      moveFocus(idx - 7);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveFocus(idx + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveFocus(idx - 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      moveFocus(firstVisibleIdx >= 0 ? firstVisibleIdx : 0);
    } else if (e.key === 'End') {
      e.preventDefault();
      const last = [...days].reverse().findIndex((d) => !d.isFuture && !d.isBeforeFirstDay);
      if (last >= 0) moveFocus(days.length - 1 - last);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelectDate(day.date);
    }
  };

  const activeTooltip = hoveredDay || days[focusedIdx] || null;
  const levelEntries: Array<0 | 1 | 2 | 3 | 4> = [0, 1, 2, 3, 4];
  const levelNames = strings.levels.names as Record<string, string>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ overflowX: 'auto', paddingBottom: 4 }}>
        <div style={{ display: 'inline-flex', flexDirection: 'column', gap: 6, minWidth: 'max-content' }}>
          {/* Month Header Row */}
          <div style={{ display: 'flex', alignItems: 'center', paddingLeft: 32, position: 'relative', height: 16 }}>
            {monthLabels.map((m) => (
              <span
                key={`${m.col}-${m.label}`}
                className="caption-text"
                style={{
                  position: 'absolute',
                  left: 32 + m.col * 15,
                  fontSize: 11,
                  color: '#A1A1AA'
                }}
              >
                {m.label}
              </span>
            ))}
          </div>

          {/* Grid Body: Mon/Wed/Fri row labels + 53 week columns */}
          <div style={{ display: 'flex', gap: 6 }}>
            <div
              style={{
                display: 'grid',
                gridTemplateRows: 'repeat(7, 12px)',
                gap: 3,
                width: 26,
                flexShrink: 0
              }}
            >
              {[0, 1, 2, 3, 4, 5, 6].map((rowIdx) => (
                <span
                  key={rowIdx}
                  className="caption-text"
                  style={{ fontSize: 10, lineHeight: '12px', color: '#A1A1AA' }}
                >
                  {rowIdx === 0 ? 'Mon' : rowIdx === 2 ? 'Wed' : rowIdx === 4 ? 'Fri' : ''}
                </span>
              ))}
            </div>

            <div
              role="grid"
              aria-label="Yearly activity heatmap"
              style={{ display: 'flex', gap: 3 }}
            >
              {weeks.map((week, colIdx) => (
                <div key={colIdx} role="row" style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  {week.map((day, rowIdx) => {
                    const flatIdx = colIdx * 7 + rowIdx;
                    const isHidden = day.isFuture || day.isBeforeFirstDay;
                    const isBest = Boolean(bestDayDate && day.date === bestDayDate && !isHidden);
                    const isSelected = selectedDate === day.date;
                    const ariaLabel = buildAriaLabel(day);
                    const tooltip = buildTooltipText(day, metric);

                    const classes = [
                      'yb-square',
                      isHidden
                        ? 'yb-square--hidden'
                        : day.isNoData
                        ? 'yb-square--no-data'
                        : day.level === 0
                        ? 'yb-square--l0'
                        : '',
                      day.isToday && !isHidden ? 'yb-square--today' : '',
                      isSelected ? 'yb-square--selected' : ''
                    ]
                      .filter(Boolean)
                      .join(' ');

                    const bgStyle =
                      isHidden || day.isNoData ? undefined : { background: palette.levels[day.level] };

                    return (
                      <button
                        key={day.date}
                        ref={(el) => {
                          cellRefs.current[flatIdx] = el;
                        }}
                        type="button"
                        role="gridcell"
                        data-date={day.date}
                        data-level={day.level}
                        data-nodata={day.isNoData ? 'true' : 'false'}
                        disabled={isHidden}
                        tabIndex={isHidden ? -1 : flatIdx === focusedIdx ? 0 : -1}
                        aria-label={ariaLabel}
                        title={tooltip}
                        className={classes}
                        style={bgStyle}
                        onClick={() => {
                          setFocusedIdx(flatIdx);
                          onSelectDate(day.date);
                        }}
                        onFocus={() => setFocusedIdx(flatIdx)}
                        onMouseEnter={() => setHoveredDay(day)}
                        onMouseLeave={() => setHoveredDay(null)}
                        onKeyDown={(e) => handleKeyDown(e, flatIdx, day)}
                      >
                        {isBest && (
                          <span className="yb-best-crown" title={`Best day (${petId})`}>
                            ★
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Live non-color status readout + Legend */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          borderTop: '1px solid rgba(255, 255, 255, 0.06)',
          paddingTop: 10
        }}
      >
        <div
          className="caption-text"
          data-testid="yb-active-readout"
          style={{ color: '#F6F3EE', minHeight: 16 }}
        >
          {activeTooltip && !activeTooltip.isFuture && !activeTooltip.isBeforeFirstDay
            ? buildTooltipText(activeTooltip, metric)
            : ''}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <span className="caption-text" style={{ fontSize: 11, color: '#A1A1AA' }}>
              {strings.levels.lessLabel}
            </span>
            {levelEntries.map((lvl) => (
              <span
                key={lvl}
                title={`${levelNames[String(lvl)]} (Level ${lvl})`}
                aria-label={`${levelNames[String(lvl)]}`}
                className={`yb-square ${lvl === 0 ? 'yb-square--l0' : ''}`}
                style={{
                  background: palette.levels[lvl],
                  cursor: 'default'
                }}
              />
            ))}
            <span className="caption-text" style={{ fontSize: 11, color: '#A1A1AA' }}>
              {strings.levels.moreLabel}
            </span>
          </div>

          <span style={{ fontSize: 11, color: '#A1A1AA', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span className="yb-square yb-square--no-data" style={{ cursor: 'default' }} />
            <span>{strings.levels.noDataLabel}</span>
          </span>
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import { X, Clock, Target, Award } from 'lucide-react';
import type { ActivityDayDetail } from '../../main/activity/types';
import strings from '../../strings/year-in-blips.en.json';

interface DayDetailPanelProps {
  detail: ActivityDayDetail | null;
  loading: boolean;
  accentColor: string;
  onClose: () => void;
}

function formatReadableDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return utc.toLocaleDateString('en-US', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC'
  });
}

function formatMinutesLabel(mins: number): string {
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem > 0 ? `${h} h ${rem} m` : `${h} h`;
  }
  return `${mins} m`;
}

export const DayDetailPanel: React.FC<DayDetailPanelProps> = ({ detail, loading, accentColor, onClose }) => {
  if (!detail && !loading) {
    return (
      <div className="yb-card" data-testid="yb-day-panel-empty" style={{ padding: 18 }}>
        <p className="caption-text" style={{ color: '#A1A1AA' }}>
          {strings.dayPanel.selectPrompt}
        </p>
      </div>
    );
  }

  if (loading && !detail) {
    return (
      <div className="yb-card" data-testid="yb-day-panel" style={{ padding: 18 }}>
        <p className="caption-text" style={{ color: '#A1A1AA' }}>
          Loading day summary...
        </p>
      </div>
    );
  }

  if (!detail) return null;

  const maxHourMins = Math.max(1, ...detail.hourlyFocusMinutes.map((h) => h.focusMinutes));
  const activeHours = detail.hourlyFocusMinutes.filter((h) => h.focusMinutes > 0 || (h.hour >= 8 && h.hour <= 22));

  return (
    <aside
      className="yb-card"
      data-testid="yb-day-panel"
      aria-label={`Details for ${detail.date}`}
      style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <div>
          <h3 className="headline-sm" style={{ color: '#F6F3EE' }}>
            {formatReadableDate(detail.date)}
          </h3>
          <div className="caption-text" style={{ color: '#A1A1AA', marginTop: 2 }}>
            {detail.isNoData
              ? strings.dayPanel.noActivityHeading
              : `${formatMinutesLabel(detail.focusMinutes)} on-goal focus · ${formatMinutesLabel(detail.totalActiveMinutes)} total active`}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="btn-icon-circle"
          aria-label={strings.dayPanel.closeLabel}
          title={strings.dayPanel.closeLabel}
        >
          <X size={14} />
        </button>
      </div>

      {detail.isNoData ? (
        <div
          style={{
            background: '#050507',
            border: '1px dashed rgba(246, 243, 238, 0.25)',
            borderRadius: 12,
            padding: 16,
            color: '#A1A1AA',
            fontSize: 13
          }}
        >
          <strong style={{ color: '#F6F3EE', display: 'block', marginBottom: 4 }}>
            {strings.dayPanel.noActivityHeading}
          </strong>
          <span>{strings.dayPanel.noActivityBody}</span>
        </div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
            <div style={{ background: '#050507', padding: 12, borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
              <div className="caption-text" style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#A1A1AA' }}>
                <Clock size={12} /> Focus
              </div>
              <div className="tnum" style={{ fontSize: 18, fontWeight: 600, color: accentColor, marginTop: 4 }}>
                {formatMinutesLabel(detail.focusMinutes)}
              </div>
            </div>

            <div style={{ background: '#050507', padding: 12, borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
              <div className="caption-text" style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#A1A1AA' }}>
                <Award size={12} /> {strings.dayPanel.focusScoreLabel}
              </div>
              <div className="tnum" style={{ fontSize: 18, fontWeight: 600, color: '#F6F3EE', marginTop: 4 }}>
                {detail.focusScore} / 100
              </div>
            </div>

            <div style={{ background: '#050507', padding: 12, borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
              <div className="caption-text" style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#A1A1AA' }}>
                <Target size={12} /> {strings.dayPanel.goalsLabel}
              </div>
              <div className="tnum" style={{ fontSize: 18, fontWeight: 600, color: '#F6F3EE', marginTop: 4 }}>
                {detail.goalsDone} / {detail.goalsPlanned}
              </div>
            </div>
          </div>

          <div>
            <div className="caption-text" style={{ color: '#A1A1AA', marginBottom: 8 }}>
              {strings.dayPanel.hourlyTitle}
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 68, padding: '6px 4px', background: '#050507', borderRadius: 10 }}>
              {activeHours.map((h) => {
                const heightPct = h.focusMinutes > 0 ? Math.max(12, Math.round((h.focusMinutes / maxHourMins) * 100)) : 4;
                return (
                  <div
                    key={h.hour}
                    title={`${h.hour}:00 — ${h.focusMinutes}m`}
                    style={{
                      flex: 1,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      height: '100%'
                    }}
                  >
                    <div
                      style={{
                        width: '100%',
                        maxWidth: 14,
                        height: `${heightPct}%`,
                        borderRadius: 3,
                        background: h.focusMinutes > 0 ? accentColor : '#1A1A22'
                      }}
                    />
                    <span className="tnum" style={{ fontSize: 9, color: '#A1A1AA', marginTop: 3 }}>
                      {h.hour}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <div className="caption-text" style={{ color: '#A1A1AA', marginBottom: 6 }}>
              {strings.dayPanel.recapTitle}
            </div>
            {detail.nightlyRecap ? (
              <div style={{ background: '#050507', padding: 14, borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#F6F3EE', marginBottom: 6 }}>
                  {detail.nightlyRecap.headline}
                </div>
                {detail.nightlyRecap.wins.length > 0 && (
                  <ul style={{ paddingLeft: 18, fontSize: 12, color: '#A1A1AA', display: 'flex', flexDirection: 'column', gap: 3 }}>
                    {detail.nightlyRecap.wins.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <div className="caption-text" style={{ color: '#A1A1AA' }}>
                {strings.dayPanel.noRecap}
              </div>
            )}
          </div>
        </>
      )}
    </aside>
  );
};

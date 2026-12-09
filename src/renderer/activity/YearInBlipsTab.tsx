import React, { useEffect, useState } from 'react';
import { HelpCircle, ImageDown, X, Flame, Trophy, Star, Clock, Calendar, Zap } from 'lucide-react';
import type {
  ActivityDayDetail,
  ActivityHeatmapMetric,
  ActivityHeatmapResponse,
  ShareCardSaveResult
} from '../../main/activity/types';
import { getLocalDateString } from '../../shared/date';
import { YearHeatmapGrid } from './YearHeatmapGrid';
import { DayDetailPanel } from './DayDetailPanel';
import strings from '../../strings/year-in-blips.en.json';
import './yearInBlips.css';

function hexToRgbTuple(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '255, 107, 74';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}

function formatHourLabel(hour: number | null): string {
  if (hour === null || hour < 0 || hour > 23) return '—';
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12} ${suffix}`;
}

function formatBestDay(dateStr: string | null, mins: number): string {
  if (!dateStr || mins <= 0) return '—';
  const [y, m, d] = dateStr.split('-').map(Number);
  const label = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC'
  });
  return `${label} (${(mins / 60).toFixed(1)}h)`;
}

export const YearInBlipsTab: React.FC = () => {
  const [metric, setMetric] = useState<ActivityHeatmapMetric>('focus_minutes');
  const [data, setData] = useState<ActivityHeatmapResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [showHowCounted, setShowHowCounted] = useState<boolean>(false);

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [dayDetail, setDayDetail] = useState<ActivityDayDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);

  const [savingShare, setSavingShare] = useState<boolean>(false);
  const [shareMessage, setShareMessage] = useState<string>('');
  const [celebratingMilestone, setCelebratingMilestone] = useState<7 | 14 | 30 | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    window.electronAPI
      .yearInBlips({
        action: 'summary',
        metric,
        localToday: getLocalDateString()
      })
      .then((res: ActivityHeatmapResponse) => {
        if (!active || !res) return;
        setData(res);
        if (res.pet?.milestoneReached) {
          setCelebratingMilestone(res.pet.milestoneReached);
          void window.electronAPI.yearInBlips({
            action: 'dismissMilestone',
            milestone: res.pet.milestoneReached
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [metric]);

  const handleSelectDate = async (dateStr: string) => {
    setSelectedDate(dateStr);
    setDetailLoading(true);
    try {
      const detail = (await window.electronAPI.yearInBlips({
        action: 'dayDetail',
        dateStr
      })) as ActivityDayDetail;
      setDayDetail(detail);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSaveShareImage = async () => {
    setSavingShare(true);
    setShareMessage('');
    try {
      const res = (await window.electronAPI.yearInBlips({
        action: 'saveShareImage',
        metric,
        localToday: getLocalDateString()
      })) as ShareCardSaveResult;
      if (res?.saved) {
        setShareMessage(strings.share.saved);
      }
    } finally {
      setSavingShare(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="yb-root" data-testid="year-in-blips-loading">
        <div className="yb-card" style={{ padding: 36, textAlign: 'center', color: '#A1A1AA' }}>
          Loading Year in Blips...
        </div>
      </div>
    );
  }

  if (!data) return null;

  const activePose = celebratingMilestone ? 'celebrate' : data.pet.pose;

  // Empty state for brand-new users: pet sprite + friendly copy, no empty grid of blanks
  if (!data.hasAnyData) {
    return (
      <div className="yb-root" data-testid="year-in-blips-empty">
        <div className="yb-card" style={{ padding: '48px 28px', textAlign: 'center' }}>
          <img
            src={`./assets/pets/${data.pet.petId}/idle.png`}
            alt={data.pet.name}
            style={{ width: 84, height: 84, imageRendering: 'pixelated', marginBottom: 14 }}
          />
          <h2 className="display-md" style={{ fontSize: 26, color: '#F6F3EE' }}>
            {strings.emptyTitle}
          </h2>
          <p className="body-text" style={{ color: '#A1A1AA', maxWidth: 420, margin: '8px auto 0' }}>
            {strings.emptyBody}
          </p>
        </div>
      </div>
    );
  }

  const accent = data.palette.accent;
  const accentSoft = data.palette.levels[4];
  const rootStyle = {
    '--yb-accent': accent,
    '--yb-pulse-rgb': hexToRgbTuple(accent)
  } as React.CSSProperties;

  return (
    <div className="yb-root" data-testid="year-in-blips-tab" data-pet-id={data.pet.petId} style={rootStyle}>
      {/* Header Row: Pet Banner + Controls */}
      <div className="yb-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <img
            src={`./assets/pets/${data.pet.petId}/${activePose}.png`}
            alt={data.pet.name}
            data-testid="yb-pet-sprite"
            data-pose={activePose}
            style={{ width: 52, height: 52, imageRendering: 'pixelated', flexShrink: 0 }}
          />
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h2 className="headline-sm" style={{ color: '#F6F3EE' }}>
                {strings.title}
              </h2>
              {celebratingMilestone && (
                <span
                  data-testid="yb-milestone-badge"
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    padding: '2px 8px',
                    borderRadius: 100,
                    background: accent,
                    color: '#1F1A17'
                  }}
                >
                  {celebratingMilestone}-day streak milestone!
                </span>
              )}
            </div>
            <p className="body-text" data-testid="yb-pet-message" style={{ color: accentSoft, marginTop: 3 }}>
              {data.pet.message}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div className="yb-segmented" role="tablist" aria-label="Activity heatmap metric">
            <button
              type="button"
              role="tab"
              aria-selected={metric === 'focus_minutes'}
              className={`yb-segmented-btn ${metric === 'focus_minutes' ? 'yb-segmented-btn--active' : ''}`}
              onClick={() => setMetric('focus_minutes')}
            >
              {strings.metrics.focusMinutes}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={metric === 'goals_done'}
              className={`yb-segmented-btn ${metric === 'goals_done' ? 'yb-segmented-btn--active' : ''}`}
              onClick={() => setMetric('goals_done')}
            >
              {strings.metrics.goalsDone}
            </button>
          </div>

          <button
            type="button"
            className="btn-secondary"
            aria-expanded={showHowCounted}
            onClick={() => setShowHowCounted((prev) => !prev)}
            style={{ fontSize: 12, padding: '7px 12px' }}
          >
            <HelpCircle size={13} /> {strings.howCounted.button}
          </button>

          <button
            type="button"
            className="btn-primary"
            disabled={savingShare}
            onClick={() => void handleSaveShareImage()}
            data-testid="yb-save-share"
            style={{ fontSize: 12, padding: '8px 14px', background: accent, color: '#1F1A17' }}
          >
            <ImageDown size={13} /> {savingShare ? strings.share.saving : strings.share.button}
          </button>
        </div>
      </div>

      {shareMessage && (
        <div
          data-testid="yb-share-status"
          className="yb-card"
          style={{ padding: '10px 16px', fontSize: 12, color: accentSoft, borderColor: accent }}
        >
          {shareMessage} — {strings.share.privacyHint}
        </div>
      )}

      {/* "How is this counted?" Popover */}
      {showHowCounted && (
        <div className="yb-card" data-testid="yb-how-counted-popover" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 className="headline-sm" style={{ fontSize: 15, color: '#F6F3EE' }}>
              {strings.howCounted.title}
            </h3>
            <button
              type="button"
              className="btn-icon-circle"
              onClick={() => setShowHowCounted(false)}
              aria-label="Close explanation"
            >
              <X size={13} />
            </button>
          </div>
          <p className="body-text" style={{ fontSize: 12, color: '#A1A1AA' }}>
            • <strong style={{ color: '#F6F3EE' }}>{strings.metrics.focusMinutes}:</strong> {strings.howCounted.focusRule}
          </p>
          <p className="body-text" style={{ fontSize: 12, color: '#A1A1AA' }}>
            • <strong style={{ color: '#F6F3EE' }}>{strings.metrics.goalsDone}:</strong> {strings.howCounted.goalsRule}
          </p>
          <p className="body-text" style={{ fontSize: 12, color: '#A1A1AA' }}>
            • <strong style={{ color: '#F6F3EE' }}>Levels:</strong> {strings.howCounted.levelsRule}
          </p>
          <p className="body-text" style={{ fontSize: 12, color: '#A1A1AA' }}>
            • <strong style={{ color: '#F6F3EE' }}>Empty days:</strong> {strings.howCounted.emptyDaysRule}
          </p>
          <p className="caption-text" style={{ color: accentSoft, marginTop: 2 }}>
            {strings.howCounted.privacyNote}
          </p>
        </div>
      )}

      {/* Stats Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: 10 }}>
        <div className="yb-card" style={{ padding: 14 }}>
          <div className="caption-text" style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#A1A1AA' }}>
            <Flame size={12} color={accent} /> {strings.stats.currentStreak}
          </div>
          <div className="tnum" data-testid="yb-stat-current-streak" style={{ fontSize: 20, fontWeight: 600, marginTop: 4 }}>
            {data.stats.currentStreak}
            {strings.stats.daysUnit}
          </div>
        </div>

        <div className="yb-card" style={{ padding: 14 }}>
          <div className="caption-text" style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#A1A1AA' }}>
            <Trophy size={12} color={accentSoft} /> {strings.stats.longestStreak}
          </div>
          <div className="tnum" data-testid="yb-stat-longest-streak" style={{ fontSize: 20, fontWeight: 600, marginTop: 4 }}>
            {data.stats.longestStreak}
            {strings.stats.daysUnit}
          </div>
        </div>

        <div className="yb-card" style={{ padding: 14 }}>
          <div className="caption-text" style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#A1A1AA' }}>
            <Star size={12} color={accent} /> {strings.stats.bestDay}
          </div>
          <div className="tnum" data-testid="yb-stat-best-day" style={{ fontSize: 15, fontWeight: 600, marginTop: 6 }}>
            {formatBestDay(data.stats.bestDayDate, data.stats.bestDayMinutes)}
          </div>
        </div>

        <div className="yb-card" style={{ padding: 14 }}>
          <div className="caption-text" style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#A1A1AA' }}>
            <Clock size={12} color={accent} /> {strings.stats.totalHours}
          </div>
          <div className="tnum" data-testid="yb-stat-total-hours" style={{ fontSize: 20, fontWeight: 600, marginTop: 4 }}>
            {data.stats.totalFocusHours}
            {strings.stats.hoursUnit}
          </div>
        </div>

        <div className="yb-card" style={{ padding: 14 }}>
          <div className="caption-text" style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#A1A1AA' }}>
            <Calendar size={12} color={accentSoft} /> {strings.stats.bestWeekday}
          </div>
          <div data-testid="yb-stat-best-weekday" style={{ fontSize: 15, fontWeight: 600, marginTop: 6 }}>
            {data.stats.bestWeekday || '—'}
          </div>
        </div>

        <div className="yb-card" style={{ padding: 14 }}>
          <div className="caption-text" style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#A1A1AA' }}>
            <Zap size={12} color={accent} /> {strings.stats.busiestHour}
          </div>
          <div className="tnum" data-testid="yb-stat-busiest-hour" style={{ fontSize: 18, fontWeight: 600, marginTop: 5 }}>
            {formatHourLabel(data.stats.busiestHour)}
          </div>
        </div>
      </div>

      {/* Main Heatmap Grid */}
      <div className="yb-card">
        <YearHeatmapGrid
          days={data.days}
          metric={metric}
          palette={data.palette}
          selectedDate={selectedDate}
          bestDayDate={data.stats.bestDayDate}
          petId={data.pet.petId}
          onSelectDate={(d) => void handleSelectDate(d)}
        />
      </div>

      {/* Clicked Day Detail Side/Bottom Panel */}
      <DayDetailPanel
        detail={dayDetail}
        loading={detailLoading}
        accentColor={accent}
        onClose={() => {
          setSelectedDate(null);
          setDayDetail(null);
        }}
      />
    </div>
  );
};

export default YearInBlipsTab;

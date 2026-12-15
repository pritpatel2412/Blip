import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Clock } from 'lucide-react';
import type { ActivityCategory, ActivitySegment, PetProfile, PetState } from '../../shared/types';
import type { ApplyCorrectionResult, UserRuleVerdict } from '../../shared/learn/types';

const RuleCorrectionModal = lazy(() =>
  import('../learn/RuleCorrectionModal').then((m) => ({ default: m.RuleCorrectionModal }))
);

interface DayReplayTabProps {
  petProfile: PetProfile;
  onDataCorrected?: () => void;
}

const REPLAY_CATEGORY_COLORS: Record<string, string> = {
  coding: '#a855f7',
  learning: '#0099ff',
  writing: '#22c55e',
  communication: '#e2e8f0',
  meeting: '#38bdf8',
  entertainment: '#fb923c',
  social: '#f43f5e',
  admin: '#737373',
  idle: '#3f3f46',
  'browsing-unknown': '#64748b',
  unknown: '#52525b'
};

const PLAYBACK_DURATION_MS = 20_000;
const ROW_HEIGHT_PX = 46;
const VIEWPORT_HEIGHT_PX = 380;
const OVERSCAN_ROWS = 2;
const ROW_ACTION_PRIMARY_STYLE: React.CSSProperties = {
  padding: '3px 10px',
  fontSize: 11,
  fontWeight: 500,
  borderRadius: 'var(--rounded-pill)',
  background: 'var(--surface-2)',
  color: 'var(--ink)',
  border: '1px solid var(--hairline-soft)',
  cursor: 'pointer'
};
const ROW_ACTION_MUTED_STYLE: React.CSSProperties = {
  padding: '3px 10px',
  fontSize: 11,
  fontWeight: 500,
  borderRadius: 'var(--rounded-pill)',
  background: 'var(--canvas)',
  color: 'var(--ink-muted)',
  border: '1px solid var(--hairline-soft)',
  cursor: 'pointer'
};

function formatClock(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatDurationMin(startTs: number, endTs: number): string {
  const mins = Math.max(1, Math.round((endTs - startTs) / 60000));
  if (mins >= 60) {
    return `${Math.floor(mins / 60)}h ${mins % 60}m`;
  }
  return `${mins}m`;
}

function inferPetPoseForSegment(
  seg: ActivitySegment | null,
  goalCategories: readonly ActivityCategory[]
): PetState {
  if (!seg) return 'idle';
  if (seg.category === 'idle') return 'sleepy';
  if (seg.category === 'meeting' || seg.category === 'communication' || seg.category === 'admin') {
    return 'idle';
  }
  if (goalCategories.includes(seg.category)) return 'focused';
  if (seg.category === 'entertainment' || seg.category === 'social') return 'distracted';
  return 'idle';
}

function findSegmentIndexAtTime(segments: readonly ActivitySegment[], ts: number): number {
  if (segments.length === 0) return -1;
  let lo = 0;
  let hi = segments.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const seg = segments[mid];
    if (ts < seg.start_ts) {
      hi = mid - 1;
    } else if (ts > seg.end_ts) {
      lo = mid + 1;
    } else {
      return mid;
    }
  }
  return Math.max(0, Math.min(segments.length - 1, lo));
}

const ReplayRow = React.memo<{
  seg: ActivitySegment;
  isSelected: boolean;
  onSelect: (seg: ActivitySegment, verdict?: UserRuleVerdict) => void;
}>(({ seg, isSelected, onSelect }) => (
  <div
    data-testid="replay-segment-row"
    data-segment-id={seg.id || `${seg.start_ts}`}
    onClick={() => onSelect(seg)}
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '0 10px',
      height: ROW_HEIGHT_PX,
      boxSizing: 'border-box',
      borderRadius: 'var(--rounded-md)',
      background: isSelected ? 'var(--surface-2)' : 'transparent',
      borderBottom: '1px solid var(--hairline-soft)',
      gap: 12,
      cursor: 'pointer'
    }}
  >
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}>
      <span
        aria-hidden
        style={{
          width: 8,
          height: 8,
          borderRadius: '50%',
          background: REPLAY_CATEGORY_COLORS[seg.category] || '#64748b',
          flexShrink: 0
        }}
      />
      <span
        style={{
          fontSize: 11,
          fontWeight: 500,
          padding: '3px 9px',
          borderRadius: 'var(--rounded-pill)',
          background: 'var(--surface-2)',
          color: 'var(--ink)',
          textTransform: 'capitalize',
          flexShrink: 0
        }}
      >
        {seg.category}
      </span>
      <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)', flexShrink: 0 }}>
        {seg.app}
      </span>
      <span
        className="caption-text"
        style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
      >
        {seg.title || seg.label}
      </span>
    </div>

    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
      {seg.category !== 'idle' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(seg, 'on-goal');
            }}
            style={ROW_ACTION_PRIMARY_STYLE}
          >
            On-goal
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(seg, 'drift');
            }}
            style={ROW_ACTION_MUTED_STYLE}
          >
            Off-goal
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(seg, 'meeting');
            }}
            style={ROW_ACTION_MUTED_STYLE}
          >
            Meeting
          </button>
        </div>
      )}
      <span className="tnum" style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)', minWidth: 34, textAlign: 'right' }}>
        {formatDurationMin(seg.start_ts, seg.end_ts)}
      </span>
      <span className="tnum caption-text" style={{ minWidth: 40, textAlign: 'right' }}>
        {formatClock(seg.start_ts)}
      </span>
    </div>
  </div>
));

export const DayReplayTab: React.FC<DayReplayTabProps> = ({ petProfile, onDataCorrected }) => {
  const [segments, setSegments] = useState<ActivitySegment[]>([]);
  const [goalCategories, setGoalCategories] = useState<ActivityCategory[]>(['coding', 'learning', 'writing']);
  const [focusScore, setFocusScore] = useState<number>(0);
  const [activeMinutes, setActiveMinutes] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [cursorTs, setCursorTs] = useState<number>(0);
  const [scrollTop, setScrollTop] = useState<number>(0);
  const [correctionTarget, setCorrectionTarget] = useState<{
    seg: ActivitySegment;
    verdict: UserRuleVerdict;
  } | null>(null);
  const [undoToast, setUndoToast] = useState<{ token: string; text: string } | null>(null);

  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadReplay = useCallback(async () => {
    try {
      const data = await window.electronAPI.getTodayReplaySegments();
      if (data) {
        const list = Array.isArray(data.segments) ? data.segments : [];
        setSegments(list);
        setGoalCategories(Array.isArray(data.goalCategories) && data.goalCategories.length ? data.goalCategories : ['coding', 'learning', 'writing']);
        setFocusScore(data.focusScore || 0);
        setActiveMinutes(data.activeMinutes || 0);
        if (list.length > 0) {
          setCursorTs((prev) => {
            const first = list[0].start_ts;
            const last = list[list.length - 1].end_ts;
            if (prev < first || prev > last) return first;
            return prev;
          });
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReplay();
  }, [loadReplay]);

  const { dayStartTs, dayEndTs, totalSpanMs } = useMemo(() => {
    if (segments.length === 0) return { dayStartTs: 0, dayEndTs: 0, totalSpanMs: 0 };
    const s = segments[0].start_ts;
    const e = segments[segments.length - 1].end_ts;
    return { dayStartTs: s, dayEndTs: e, totalSpanMs: Math.max(1000, e - s) };
  }, [segments]);

  useEffect(() => {
    if (!isPlaying || totalSpanMs <= 0) return;

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      setCursorTs(dayEndTs);
      setIsPlaying(false);
      return;
    }

    let lastWall = performance.now();
    const rate = totalSpanMs / PLAYBACK_DURATION_MS;

    const step = (nowWall: number) => {
      if (document.hidden) {
        setIsPlaying(false);
        return;
      }
      const dt = Math.max(0, Math.min(100, nowWall - lastWall));
      lastWall = nowWall;
      let finished = false;
      setCursorTs((prev) => {
        const next = prev + dt * rate;
        if (next >= dayEndTs) {
          finished = true;
          return dayEndTs;
        }
        return next;
      });
      if (finished) {
        setIsPlaying(false);
      } else {
        rafRef.current = requestAnimationFrame(step);
      }
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
  }, [isPlaying, dayEndTs, totalSpanMs]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  // Coalesce contiguous identical-category spans into <= 72 clean bar blocks so even 720+ segments paint in < 3ms
  const timelineBlocks = useMemo(() => {
    if (segments.length === 0 || totalSpanMs <= 0) return [];
    const maxBlocks = 72;
    const out: Array<{ start: number; end: number; category: ActivityCategory; app: string; seg: ActivitySegment }> = [];
    for (const seg of segments) {
      const prev = out[out.length - 1];
      if (prev && prev.category === seg.category && seg.start_ts - prev.end <= 5000) {
        prev.end = Math.max(prev.end, seg.end_ts);
      } else {
        out.push({
          start: seg.start_ts,
          end: Math.max(seg.start_ts + 1000, seg.end_ts),
          category: seg.category,
          app: seg.app,
          seg
        });
      }
    }
    if (out.length <= maxBlocks) return out;

    const bucketSize = Math.ceil(out.length / maxBlocks);
    const downsampled: typeof out = [];
    for (let i = 0; i < out.length; i += bucketSize) {
      const slice = out.slice(i, i + bucketSize);
      let rep = slice[0];
      for (const b of slice) {
        if (b.end - b.start > rep.end - rep.start) rep = b;
      }
      downsampled.push({
        start: slice[0].start,
        end: slice[slice.length - 1].end,
        category: rep.category,
        app: rep.app,
        seg: rep.seg
      });
    }
    return downsampled;
  }, [segments, totalSpanMs]);

  const activeIdx = useMemo(() => findSegmentIndexAtTime(segments, cursorTs), [segments, cursorTs]);
  const activeSeg = activeIdx >= 0 ? segments[activeIdx] : null;
  const petPose = useMemo(() => inferPetPoseForSegment(activeSeg, goalCategories), [activeSeg, goalCategories]);
  const progressPct = totalSpanMs > 0 ? Math.max(0, Math.min(100, ((cursorTs - dayStartTs) / totalSpanMs) * 100)) : 0;

  const { visibleStartIdx, visibleRows, totalListHeight } = useMemo(() => {
    const start = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT_PX) - OVERSCAN_ROWS);
    const countInView = Math.ceil(VIEWPORT_HEIGHT_PX / ROW_HEIGHT_PX) + OVERSCAN_ROWS * 2;
    const end = Math.min(segments.length, start + countInView);
    return {
      visibleStartIdx: start,
      visibleRows: segments.slice(start, end),
      totalListHeight: segments.length * ROW_HEIGHT_PX
    };
  }, [segments, scrollTop]);

  const handleOpenCorrection = useCallback((seg: ActivitySegment, verdict?: UserRuleVerdict) => {
    setIsPlaying(false);
    setCursorTs(seg.start_ts);
    if (seg.category === 'idle') return;
    const defaultVerdict: UserRuleVerdict =
      verdict || (seg.category === 'meeting' ? 'meeting' : goalCategories.includes(seg.category) ? 'drift' : 'on-goal');
    setCorrectionTarget({ seg, verdict: defaultVerdict });
  }, [goalCategories]);

  const handleQuickUndo = async () => {
    if (!undoToast) return;
    const tok = undoToast.token;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoToast(null);
    await window.electronAPI.undoCorrection(tok);
    await loadReplay();
    onDataCorrected?.();
  };

  if (loading) {
    return (
      <div className="framer-card" style={{ padding: 36, textAlign: 'center', color: 'var(--ink-muted)' }}>
        Loading Day Replay...
      </div>
    );
  }

  if (segments.length === 0) {
    return (
      <div
        data-testid="day-replay-empty"
        className="framer-card"
        style={{ padding: 48, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}
      >
        <img
          src={`./assets/pets/${petProfile.petId || 'cat'}/idle.png`}
          alt={petProfile.name}
          style={{ width: 64, height: 64, imageRendering: 'pixelated' }}
        />
        <h3 className="headline-sm">Nothing recorded today yet</h3>
        <p className="caption-text" style={{ maxWidth: 420, lineHeight: 1.5 }}>
          Your Day Replay scrubber will appear as soon as today&apos;s activity timeline records your first windows.
        </p>
      </div>
    );
  }

  return (
    <div data-testid="day-replay-root" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Hero Spotlight Scrubber Card */}
      <div className="framer-card-featured" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: 'var(--rounded-md)',
                background: 'var(--canvas)',
                border: '1px solid var(--hairline-soft)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <img
                data-testid="replay-pet-sprite"
                data-pose={petPose}
                src={`./assets/pets/${petProfile.petId || 'cat'}/${petPose}.png`}
                alt={`${petProfile.name} ${petPose}`}
                style={{ width: 46, height: 46, imageRendering: 'pixelated' }}
              />
            </div>

            <div>
              <div className="caption-text tnum" style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <Clock size={12} />
                <span data-testid="replay-cursor-clock">
                  {activeSeg ? `${formatClock(activeSeg.start_ts)} – ${formatClock(activeSeg.end_ts)}` : formatClock(cursorTs)}
                </span>
                <span>&middot;</span>
                <span>Score {focusScore}/100</span>
                <span>&middot;</span>
                <span>{activeMinutes}m active</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className="headline-sm" data-testid="replay-current-app">
                  {activeSeg?.app || 'Idle'}
                </span>
                {activeSeg && (
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 500,
                      padding: '3px 10px',
                      borderRadius: 'var(--rounded-pill)',
                      background: 'var(--canvas)',
                      border: '1px solid var(--hairline-soft)',
                      color: 'var(--ink)',
                      textTransform: 'capitalize'
                    }}
                  >
                    {activeSeg.category}
                  </span>
                )}
              </div>
              {activeSeg?.title && (
                <div className="caption-text" style={{ marginTop: 3, maxWidth: 520, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {activeSeg.title}
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              data-testid="replay-play-btn"
              onClick={() => {
                if (!isPlaying && cursorTs >= dayEndTs - 500) {
                  setCursorTs(dayStartTs);
                }
                setIsPlaying((p) => !p);
              }}
              className="btn-primary"
              style={{ fontSize: 12, padding: '8px 16px' }}
            >
              {isPlaying ? <Pause size={13} /> : <Play size={13} />}
              {isPlaying ? 'Pause' : 'Play (20s)'}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setCursorTs(dayStartTs);
              }}
              className="btn-secondary"
              style={{ fontSize: 12, padding: '8px 12px' }}
              title="Reset to start of day"
            >
              <RotateCcw size={13} />
            </button>
          </div>
        </div>

        {/* Visual Color Timeline Strip */}
        <div style={{ position: 'relative' }}>
          <div
            data-testid="replay-timeline-strip"
            style={{
              display: 'flex',
              height: 22,
              borderRadius: 'var(--rounded-md)',
              overflow: 'hidden',
              background: 'var(--canvas)',
              border: '1px solid var(--hairline-soft)',
              gap: 1
            }}
          >
            {timelineBlocks.map((b, idx) => {
              const span = Math.max(1, b.end - b.start);
              const pct = Math.max(0.5, (span / totalSpanMs) * 100);
              return (
                <button
                  key={`${b.start}-${idx}`}
                  type="button"
                  title={`${formatClock(b.start)} · ${b.app} (${b.category})`}
                  onClick={() => handleOpenCorrection(b.seg)}
                  style={{
                    width: `${pct}%`,
                    height: '100%',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    background: REPLAY_CATEGORY_COLORS[b.category] || '#64748b'
                  }}
                />
              );
            })}
          </div>
          <div
            aria-hidden
            style={{
              position: 'absolute',
              top: -2,
              bottom: -2,
              left: `${progressPct}%`,
              width: 2,
              background: '#ffffff',
              boxShadow: '0 0 0 1px rgba(0,0,0,0.6)',
              pointerEvents: 'none'
            }}
          />
        </div>

        <input
          type="range"
          data-testid="replay-scrubber"
          aria-label="Scrub through today's timeline"
          min={dayStartTs}
          max={dayEndTs}
          value={Math.max(dayStartTs, Math.min(dayEndTs, Math.round(cursorTs)))}
          onChange={(e) => {
            setIsPlaying(false);
            setCursorTs(Number(e.target.value));
          }}
          style={{ width: '100%', accentColor: 'var(--accent-blue)', cursor: 'pointer' }}
        />
        <div
          className="caption-text tnum"
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: -10 }}
        >
          <span>{formatClock(dayStartTs)}</span>
          <span>Click any bar or row below to adjust</span>
          <span>{formatClock(dayEndTs)}</span>
        </div>

        {activeSeg && activeSeg.category !== 'idle' && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              paddingTop: 10,
              borderTop: '1px solid var(--hairline-soft)',
              flexWrap: 'wrap'
            }}
          >
            <span className="caption-text">
              Teach Blip how to classify <strong style={{ color: 'var(--ink)' }}>{activeSeg.app}</strong>:
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                data-testid="replay-quick-on-goal"
                className="btn-secondary"
                onClick={() => handleOpenCorrection(activeSeg, 'on-goal')}
                style={{ fontSize: 12, padding: '5px 11px' }}
              >
                This was On-goal
              </button>
              <button
                type="button"
                data-testid="replay-quick-off-goal"
                className="btn-secondary"
                onClick={() => handleOpenCorrection(activeSeg, 'drift')}
                style={{ fontSize: 12, padding: '5px 11px' }}
              >
                Off-goal
              </button>
              <button
                type="button"
                data-testid="replay-quick-meeting"
                className="btn-secondary"
                onClick={() => handleOpenCorrection(activeSeg, 'meeting')}
                style={{ fontSize: 12, padding: '5px 11px' }}
              >
                Meeting
              </button>
            </div>
          </div>
        )}
      </div>

      {undoToast && (
        <div
          role="status"
          className="framer-card"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            border: '1px solid var(--hairline)'
          }}
        >
          <span style={{ fontSize: 13 }}>{undoToast.text}</span>
          <button
            type="button"
            className="btn-primary"
            onClick={() => void handleQuickUndo()}
            style={{ padding: '6px 14px', fontSize: 12 }}
          >
            Undo
          </button>
        </div>
      )}

      {/* Chronological Segment Stream (windowed fixed-height virtual list for zero-jank 12h/720+ segments) */}
      <div className="framer-card" style={{ padding: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 className="headline-sm">Chronological Timeline</h3>
          <span className="caption-text tnum">{segments.length} segments</span>
        </div>
        <div
          ref={listScrollRef}
          onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
          style={{ height: VIEWPORT_HEIGHT_PX, overflowY: 'auto', position: 'relative' }}
        >
          <div style={{ height: totalListHeight, position: 'relative' }}>
            <div style={{ position: 'absolute', top: visibleStartIdx * ROW_HEIGHT_PX, left: 0, right: 0 }}>
              {visibleRows.map((seg, offset) => {
                const realIdx = visibleStartIdx + offset;
                return (
                  <ReplayRow
                    key={seg.id || `${seg.start_ts}-${realIdx}`}
                    seg={seg}
                    isSelected={realIdx === activeIdx}
                    onSelect={handleOpenCorrection}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {correctionTarget && (
        <Suspense fallback={null}>
          <RuleCorrectionModal
            app={correctionTarget.seg.app}
            title={correctionTarget.seg.title || correctionTarget.seg.label || ''}
            initialVerdict={correctionTarget.verdict}
            onClose={() => setCorrectionTarget(null)}
            onApplied={(res: ApplyCorrectionResult, previewText: string) => {
              setCorrectionTarget(null);
              if (res.undoToken) {
                if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
                setUndoToast({ token: res.undoToken, text: previewText });
                undoTimerRef.current = setTimeout(() => setUndoToast(null), 10000);
              }
              void loadReplay();
              onDataCorrected?.();
            }}
          />
        </Suspense>
      )}
    </div>
  );
};

export default DayReplayTab;

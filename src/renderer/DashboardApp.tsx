import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  Pause,
  Play,
  Settings,
  Check,
  Plus,
  X,
  Zap,
  Sparkles,
  Clock,
  Target,
  TrendingUp,
  Download,
  Keyboard
} from 'lucide-react';
import {
  ActivitySegment,
  DailySummaryData,
  WeeklyReviewData,
  Goal,
  PetProfile,
  PetState,
  ActivityCategory,
  HourlyFocusPoint,
  CategoryBreakdownItem,
  DemoModeState,
  UpdateStatus
} from '../shared/types';
import type { ApplyCorrectionResult, UserRuleVerdict } from '../shared/learn/types';
import { GOAL_TEMPLATES, GoalTemplateId } from '../shared/learn/goalTemplates';
import { getLocalDateString } from '../shared/date';
import ybStrings from '../strings/year-in-blips.en.json';
import learnStrings from '../strings/blip-learns.en.json';

const YearInBlipsTab = React.lazy(() => import('./activity/YearInBlipsTab'));
const DayReplayTab = React.lazy(() => import('./replay/DayReplayTab'));
const OpenUiRecapView = lazy(() => import('./openui/OpenUiRecapView'));
const RuleCorrectionModal = lazy(() =>
  import('./learn/RuleCorrectionModal').then((m) => ({ default: m.RuleCorrectionModal }))
);
const LearnedSummaryCard = lazy(() =>
  import('./learn/LearnedSummaryCard').then((m) => ({ default: m.LearnedSummaryCard }))
);

interface DashboardProps {
  onOpenSettings: () => void;
}

const GOAL_CATEGORY_OPTIONS: ActivityCategory[] = ['coding', 'writing', 'learning', 'communication', 'admin'];

const formatDuration = (startMs: number, endMs: number) => {
  const mins = Math.max(1, Math.round((endMs - startMs) / 60000));
  if (mins >= 60) {
    return `${Math.floor(mins / 60)}h ${mins % 60}m`;
  }
  return `${mins}m`;
};

const formatClockHHMM = (ts: number) => {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const formatMs = (ms: number) => {
  const mins = Math.max(1, Math.round(ms / 60000));
  if (mins >= 60) return `${Math.floor(mins / 60)}h ${mins % 60}m`;
  return `${mins}m`;
};

const CATEGORY_COLORS: Record<string, string> = {
  coding: '#a855f7',
  learning: '#0099ff',
  writing: '#22c55e',
  communication: '#e2e8f0',
  meeting: '#38bdf8',
  entertainment: '#fb923c',
  social: '#f43f5e',
  admin: '#737373',
  idle: '#404040'
};

const getCategoryColor = (cat: string) => CATEGORY_COLORS[cat] || '#666666';

const DASHBOARD_TABS = [
  { id: 'timeline', label: 'Today' },
  { id: 'replay', label: 'Replay' },
  { id: 'goals', label: 'Goals & Focus' },
  { id: 'summary', label: 'Nightly' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'year', label: ybStrings.tabLabel }
] as const;

const ROW_STYLE: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '12px 4px',
  borderBottom: '1px solid var(--hairline-soft)',
  gap: 16,
  contentVisibility: 'auto',
  containIntrinsicSize: '0 45px'
};

const ROW_LEFT_STYLE: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  overflow: 'hidden',
  flex: 1
};

const ROW_RIGHT_STYLE: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 14,
  flexShrink: 0
};

const SegmentRow = React.memo<{
  seg: ActivitySegment;
  canCorrect: boolean;
  onCorrect?: (seg: ActivitySegment, verdict: UserRuleVerdict) => void;
}>(({ seg, canCorrect, onCorrect }) => (
  <div className="activity-segment-row" style={ROW_STYLE}>
    <div style={ROW_LEFT_STYLE}>
      <span
        style={{
          width: 8,
          height: 8,
          borderRadius: '50%',
          background: getCategoryColor(seg.category),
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
      <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)', flexShrink: 0 }}>{seg.app}</span>
      <span
        className="caption-text"
        style={{
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis'
        }}
      >
        {seg.title || seg.label}
      </span>
    </div>

    <div style={ROW_RIGHT_STYLE}>
      {canCorrect && onCorrect && seg.category !== 'idle' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            onClick={() => onCorrect(seg, 'on-goal')}
            style={{
              background: 'var(--surface-2)',
              border: '1px solid var(--hairline-soft)',
              color: 'var(--ink)',
              borderRadius: 'var(--rounded-pill)',
              padding: '3px 10px',
              fontSize: 11,
              fontWeight: 500,
              cursor: 'pointer'
            }}
          >
            {learnStrings.corrections.onGoalLabel}
          </button>
          <button
            type="button"
            onClick={() => onCorrect(seg, 'drift')}
            style={{
              background: 'var(--canvas)',
              border: '1px solid var(--hairline-soft)',
              color: 'var(--ink-muted)',
              borderRadius: 'var(--rounded-pill)',
              padding: '3px 10px',
              fontSize: 11,
              fontWeight: 500,
              cursor: 'pointer'
            }}
          >
            {learnStrings.corrections.driftLabel}
          </button>
        </div>
      )}
      <span className="tnum" style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)' }}>
        {formatDuration(seg.start_ts, seg.end_ts)}
      </span>
      <span className="tnum caption-text">{formatClockHHMM(seg.start_ts)}</span>
    </div>
  </div>
));

export const DashboardApp: React.FC<DashboardProps> = ({ onOpenSettings }) => {
  const [activeTab, setActiveTab] = useState<'timeline' | 'replay' | 'goals' | 'summary' | 'weekly' | 'year'>('timeline');
  const [showYearTab, setShowYearTab] = useState<boolean>(true);

  const [timeline, setTimeline] = useState<{
    date: string;
    segments: ActivitySegment[];
    focusScore: number;
    activeMinutes: number;
    switchCount: number;
    hourlyFocus: HourlyFocusPoint[];
    categoryBreakdown: CategoryBreakdownItem[];
  }>({
    date: getLocalDateString(),
    segments: [],
    focusScore: 0,
    activeMinutes: 0,
    switchCount: 0,
    hourlyFocus: [],
    categoryBreakdown: []
  });

  const [goals, setGoals] = useState<Goal[]>([]);
  const [newGoalText, setNewGoalText] = useState('');
  const [newGoalCategories, setNewGoalCategories] = useState<ActivityCategory[]>(['coding']);
  const [newGoalApps, setNewGoalApps] = useState('');
  const [goalError, setGoalError] = useState<string | null>(null);
  const [isAddingGoal, setIsAddingGoal] = useState(false);
  const goalInputRef = useRef<HTMLInputElement>(null);
  const [focusSession, setFocusSession] = useState<any>(null);
  const [remainingText, setRemainingText] = useState('');

  const [dailySummary, setDailySummary] = useState<DailySummaryData | null>(null);
  const [weeklyReview, setWeeklyReview] = useState<WeeklyReviewData | null>(null);

  const [petProfile, setPetProfile] = useState<PetProfile>({
    id: 'pet_default',
    petId: 'cat',
    name: 'Mochi',
    level: 1,
    mood: 80,
    xp: 0
  });
  const [petState, setPetState] = useState<PetState>('idle');
  const [isPaused, setIsPaused] = useState(false);
  const [segmentRenderLimit, setSegmentRenderLimit] = useState(40);
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus | null>(null);
  const [canCorrectRows, setCanCorrectRows] = useState<boolean>(true);
  const [demoStatus, setDemoStatus] = useState<DemoModeState>({ active: false });
  const [correctionTarget, setCorrectionTarget] = useState<{
    seg: ActivitySegment;
    verdict: UserRuleVerdict;
  } | null>(null);
  const [undoToast, setUndoToast] = useState<{ token: string; text: string } | null>(null);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mountAtRef = useRef(performance.now());
  const firstDataLoadLogged = useRef(false);
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;

  useEffect(() => {
    const visibleTabs = DASHBOARD_TABS.filter((tab) => tab.id !== 'year' || showYearTab);
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if (e.key === 'Escape') {
        setShowShortcutsModal(false);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === ',') {
        e.preventDefault();
        onOpenSettings();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && /^[1-6]$/.test(e.key)) {
        const idx = Number(e.key) - 1;
        if (visibleTabs[idx]) {
          e.preventDefault();
          setActiveTab(visibleTabs[idx].id);
        }
        return;
      }
      if (!inEditable && e.key === '?') {
        e.preventDefault();
        setShowShortcutsModal((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onOpenSettings, showYearTab]);
  const sigRef = useRef({ timeline: '', goals: '', focus: '', summary: '', weekly: '', paused: '' });

  const loadData = async (forceTabData: boolean = false) => {
    const startedAt = performance.now();
    try {
      const tab = activeTabRef.current;
      const needSummary = (forceTabData && tab === 'summary') || tab === 'summary';
      const needWeekly = (forceTabData && tab === 'weekly') || tab === 'weekly';

      const [tl, g, cap, foc, p, sum, wk] = await Promise.all([
        window.electronAPI.getTodayTimeline(),
        window.electronAPI.getTodayGoals(),
        window.electronAPI.getCaptureStatus(),
        window.electronAPI.getFocusSession(),
        !firstDataLoadLogged.current ? window.electronAPI.getPetState() : Promise.resolve(null),
        needSummary ? window.electronAPI.getDailySummary() : Promise.resolve(null),
        needWeekly ? window.electronAPI.getWeeklyReview() : Promise.resolve(null)
      ]);

      if (tl) {
        const lastSeg = tl.segments?.[0];
        const tlSig = `${tl.date}|${tl.segments?.length || 0}|${lastSeg?.id || 0}|${lastSeg?.end_ts || 0}|${lastSeg?.category || ''}|${tl.focusScore}|${tl.activeMinutes}|${tl.switchCount}`;
        if (tlSig !== sigRef.current.timeline) {
          sigRef.current.timeline = tlSig;
          setTimeline(tl);
        }
      }
      if (g) {
        const gSig = g.map((item) => `${item.id}:${item.done ? 1 : 0}:${item.text}`).join('|');
        if (gSig !== sigRef.current.goals) {
          sigRef.current.goals = gSig;
          setGoals(g);
        }
      }
      if (needSummary && sum) {
        const sSig = `${sum.date}|${sum.headline}|${sum.is_catchup ? 1 : 0}|${sum.openui?.generatedAtTs || 0}|${sum.openui?.status || ''}`;
        if (sSig !== sigRef.current.summary) {
          sigRef.current.summary = sSig;
          setDailySummary(sum);
        }
      }
      if (needWeekly && wk) {
        const wSig = `${wk.this_week?.total_active_hours}|${wk.this_week?.avg_focus_score}|${wk.last_week?.total_active_hours}`;
        if (wSig !== sigRef.current.weekly) {
          sigRef.current.weekly = wSig;
          setWeeklyReview(wk);
        }
      }
      if (p) {
        setPetProfile(p.profile);
        setPetState(p.state);
      }
      if (cap) {
        const pSig = cap.isPaused ? '1' : '0';
        if (pSig !== sigRef.current.paused) {
          sigRef.current.paused = pSig;
          setIsPaused(cap.isPaused);
        }
      }
      const fSig = foc ? `${foc.isActive ? 1 : 0}|${foc.startTime}|${foc.durationMinutes}` : 'none';
      if (fSig !== sigRef.current.focus) {
        sigRef.current.focus = fSig;
        setFocusSession(foc || null);
      }
      if (!firstDataLoadLogged.current) {
        firstDataLoadLogged.current = true;
        window.electronAPI?.perfLog?.(
          'dashboard-data-ready',
          Math.round(performance.now() - mountAtRef.current),
          `${Math.round(performance.now() - startedAt)}ms-ipc`
        );
      }
    } catch (e) {
      console.error('Failed to load dashboard data:', e);
    }
  };

  useEffect(() => {
    void loadData();
    const timer = setInterval(() => {
      if (!document.hidden) {
        void loadData();
      }
    }, 5000);

    const onVisibility = () => {
      if (!document.hidden) void loadData(true);
    };
    document.addEventListener('visibilitychange', onVisibility);

    const unsubPet = window.electronAPI.onPetStateChange((p) => {
      setPetState((prev) => (prev === p.state ? prev : p.state));
      setPetProfile((prev) =>
        prev.petId === p.profile.petId &&
        prev.name === p.profile.name &&
        prev.level === p.profile.level &&
        prev.mood === p.profile.mood &&
        prev.xp === p.profile.xp
          ? prev
          : p.profile
      );
    });

    window.electronAPI.getSettings?.().then((s) => {
      if (s?.yearInBlips?.enabled === false) {
        setShowYearTab(false);
        setActiveTab((prev) => (prev === 'year' ? 'timeline' : prev));
      }
    });

    window.electronAPI.getLearnSettings?.().then((ls) => {
      if (ls) setCanCorrectRows(Boolean(ls.masterEnabled && ls.toggles.userRules));
    });
    const unsubLearn = window.electronAPI.onLearnSettingsChange?.((ls) => {
      setCanCorrectRows(Boolean(ls.masterEnabled && ls.toggles.userRules));
    });

    window.electronAPI.getUpdateStatus?.().then((s) => {
      if (s) setUpdateStatus(s);
    });
    const unsubUpdate = window.electronAPI.onUpdateStatusChange?.((s) => {
      setUpdateStatus(s);
    });

    window.electronAPI.getDemoStatus?.().then((ds) => {
      if (ds) setDemoStatus(ds);
    });
    const unsubDemo = window.electronAPI.onDemoModeChange?.((ds) => {
      setDemoStatus(ds);
      sigRef.current = { timeline: '', goals: '', focus: '', summary: '', weekly: '', paused: '' };
      firstDataLoadLogged.current = false;
      void loadData(true);
    });

    // Perf instrumentation: report long tasks + first data-ready time
    let longTaskObs: PerformanceObserver | null = null;
    try {
      longTaskObs = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          window.electronAPI?.perfLog?.('longtask', Math.round(entry.duration), 'dashboard');
        }
      });
      longTaskObs.observe({ type: 'longtask', buffered: true });
    } catch {
      longTaskObs = null;
    }

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      unsubPet();
      if (unsubUpdate) unsubUpdate();
      if (unsubLearn) unsubLearn();
      if (unsubDemo) unsubDemo();
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      if (longTaskObs) longTaskObs.disconnect();
    };
  }, []);

  useEffect(() => {
    if (activeTab === 'summary' || activeTab === 'weekly') {
      void loadData(true);
    }
  }, [activeTab]);

  // Incrementally hydrate long Today lists across frames to prevent >50ms main-thread commits on mount
  useEffect(() => {
    if (segmentRenderLimit >= timeline.segments.length) return;
    const t = setTimeout(() => {
      setSegmentRenderLimit((prev) => prev + 45);
    }, 24);
    return () => clearTimeout(t);
  }, [segmentRenderLimit, timeline.segments.length]);

  useEffect(() => {
    if (!focusSession?.isActive) {
      setRemainingText('');
      return;
    }
    const updateCountdown = () => {
      const endMs = focusSession.startTime + focusSession.durationMinutes * 60000;
      const leftMs = Math.max(0, endMs - Date.now());
      const mins = Math.floor(leftMs / 60000);
      const secs = Math.floor((leftMs % 60000) / 1000);
      setRemainingText(`${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`);
    };
    updateCountdown();
    const t = setInterval(updateCountdown, 1000);
    return () => clearInterval(t);
  }, [focusSession]);

  const toggleGoalCategory = (cat: ActivityCategory) => {
    setNewGoalCategories((prev) =>
      prev.includes(cat) ? (prev.length > 1 ? prev.filter((c) => c !== cat) : prev) : [...prev, cat]
    );
  };

  const handleAddGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newGoalText.trim();
    if (!trimmed) {
      setGoalError(
        newGoalApps.trim()
          ? 'Enter a goal title in the first box (the second box is only for optional app keywords like code, figma).'
          : 'Please enter a goal title first.'
      );
      goalInputRef.current?.focus();
      return;
    }

    setGoalError(null);
    setIsAddingGoal(true);
    try {
      const apps = newGoalApps
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await window.electronAPI.addGoal(trimmed, newGoalCategories, apps);
      setNewGoalText('');
      setNewGoalApps('');
      const updated = await window.electronAPI.getTodayGoals();
      setGoals(updated);
    } catch (err: any) {
      setGoalError(err?.message || 'Could not save goal. Please try again.');
    } finally {
      setIsAddingGoal(false);
    }
  };

  const handleToggleGoal = async (id: number) => {
    await window.electronAPI.toggleGoalDone(id);
    const updated = await window.electronAPI.getTodayGoals();
    setGoals(updated);
  };

  const handleDeleteGoal = async (id: number) => {
    await window.electronAPI.deleteGoal(id);
    const updated = await window.electronAPI.getTodayGoals();
    setGoals(updated);
  };

  const handleStartFocus = async (mins: number) => {
    const res = await window.electronAPI.startFocusSession(mins, 'Focus Sprint');
    setFocusSession(res);
  };

  const handleStopFocus = async () => {
    await window.electronAPI.stopFocusSession();
    setFocusSession(null);
  };

  useEffect(() => {
    if (activeTab === 'summary' || activeTab === 'weekly') {
      void loadData(true);
    }
  }, [activeTab]);

  const togglePause = async () => {
    const res = await window.electronAPI.setCapturePaused(!isPaused);
    setIsPaused(res.isPaused);
  };

  const activeHours = Math.floor(timeline.activeMinutes / 60);
  const activeRemMins = timeline.activeMinutes % 60;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100vw',
        height: '100vh',
        background: 'var(--canvas)',
        color: 'var(--ink)',
        overflow: 'hidden'
      }}
    >
      {/* Top Sticky Nav (60px Framer bar, responsive at 150%-200% scaling) */}
      <header className="framer-dashboard-header">
        {/* Left: Blip Brand & Companion Identity */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
          <img
            src="./assets/brand/blip-logo.png"
            alt="Blip"
            title="Blip — Your tiny workday buddy"
            style={{ width: 28, height: 28, borderRadius: 7, flexShrink: 0 }}
          />
          <div style={{ width: 1, height: 20, background: 'var(--hairline-soft)', flexShrink: 0 }} />
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 'var(--rounded-md)',
              background: 'var(--surface-1)',
              border: '1px solid var(--hairline)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              flexShrink: 0
            }}
          >
            <img
              src={`./assets/pets/${petProfile.petId || 'cat'}/${petState}.png`}
              alt={petState}
              style={{ width: 30, height: 30, imageRendering: 'pixelated' }}
            />
          </div>

          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' }}>
              <span style={{ fontWeight: 600, fontSize: 14, letterSpacing: '-0.02em' }}>{petProfile.name}</span>
              <span
                className="tnum"
                style={{
                  fontSize: 11,
                  fontWeight: 500,
                  background: 'var(--surface-2)',
                  color: 'var(--ink)',
                  padding: '2px 8px',
                  borderRadius: 'var(--rounded-pill)',
                  border: '1px solid var(--hairline-soft)',
                  whiteSpace: 'nowrap',
                  flexShrink: 0
                }}
              >
                Lv.{petProfile.level} · {petProfile.xp} XP
              </span>
              <span className="caption-text" style={{ textTransform: 'capitalize', flexShrink: 0 }}>
                {petState}
              </span>
            </div>
          </div>
        </div>

        {/* Center: Framer Pill Tab Switcher (Surface lift = selected) */}
        <nav className="framer-dashboard-nav">
          {DASHBOARD_TABS.filter((tab) => tab.id !== 'year' || showYearTab).map((tab, idx) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                title={`${tab.label} (Ctrl+${idx + 1})`}
                style={{
                  background: selected ? 'var(--surface-2)' : 'transparent',
                  color: selected ? 'var(--ink)' : 'var(--ink-muted)',
                  border: 'none',
                  borderRadius: 'var(--rounded-pill)',
                  padding: '7px 14px',
                  fontSize: 13,
                  fontWeight: 500,
                  letterSpacing: '-0.01em',
                  whiteSpace: 'nowrap',
                  cursor: 'pointer',
                  transition: 'background 0.15s ease, color 0.15s ease'
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Right: Pill CTAs */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <button
            onClick={togglePause}
            className="btn-secondary"
            title={isPaused ? 'Resume activity tracking (Ctrl+Alt+P)' : 'Pause activity tracking (Ctrl+Alt+P)'}
            style={{
              padding: '8px 14px',
              borderColor: isPaused ? 'rgba(244, 63, 94, 0.5)' : 'var(--hairline-soft)',
              color: isPaused ? '#fb7185' : 'var(--ink)'
            }}
          >
            {isPaused ? <Play size={13} /> : <Pause size={13} />}
            {isPaused ? 'Resume' : 'Pause'}
          </button>

          <button
            onClick={() => setShowShortcutsModal(true)}
            className="btn-icon-circle"
            title="Keyboard Shortcuts (?)"
            aria-label="Keyboard Shortcuts"
          >
            <Keyboard size={15} />
          </button>

          <button onClick={onOpenSettings} className="btn-icon-circle" title="Settings & Privacy (Ctrl+,)">
            <Settings size={15} />
          </button>
        </div>
      </header>

      {/* Live Progress Status Hairline (Update download or active focus sprint) */}
      {(() => {
        const isDownloading = updateStatus?.state === 'downloading';
        const isFocusing = Boolean(focusSession?.isActive && focusSession?.durationMinutes > 0);
        if (!isDownloading && !isFocusing) return null;
        const pct = isDownloading
          ? Math.max(3, Math.min(100, updateStatus?.progressPercent ?? 0))
          : Math.max(
              3,
              Math.min(100, ((Date.now() - focusSession.startTime) / (focusSession.durationMinutes * 60_000)) * 100)
            );
        return (
          <div
            title={isDownloading ? `Downloading update: ${Math.round(pct)}%` : `Focus sprint progress: ${Math.round(pct)}%`}
            style={{ height: 3, width: '100%', background: 'var(--surface-1)', flexShrink: 0, overflow: 'hidden' }}
          >
            <div
              style={{
                height: '100%',
                width: `${pct}%`,
                background: isDownloading ? 'var(--accent-blue)' : 'var(--semantic-success)',
                transition: 'width 0.4s ease'
              }}
            />
          </div>
        );
      })()}

      {/* Main Scrollable Artboard */}
      <main style={{ flex: 1, overflowY: 'auto', padding: '28px 30px' }}>
        <div style={{ maxWidth: 1080, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
          {updateStatus?.state === 'downloaded' && (
            <div
              className="framer-card"
              style={{
                padding: '12px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                borderColor: 'rgba(0, 153, 255, 0.35)',
                background: 'rgba(0, 153, 255, 0.08)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
                <Download size={15} color="var(--accent-blue)" />
                <span>
                  <strong style={{ color: 'var(--ink)' }}>
                    Blip v{updateStatus.availableVersion || 'Update'}
                  </strong>{' '}
                  is downloaded and ready to install.
                </span>
              </div>
              <button
                type="button"
                onClick={() => void window.electronAPI.installUpdate?.()}
                className="btn-primary"
                style={{ padding: '7px 14px', fontSize: 12, flexShrink: 0 }}
              >
                Restart &amp; Update
              </button>
            </div>
          )}

          {/* TAB 1: TODAY */}
          {activeTab === 'timeline' && (
            <>
              {/* Hero Band: Spotlight Focus Card + 2 Stacked Surface-1 Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: 15 }}>
                {/* Signature Violet Spotlight Card */}
                <div
                  className="framer-spotlight-violet"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    minHeight: 190
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 500,
                        letterSpacing: '-0.01em',
                        color: 'rgba(255,255,255,0.78)',
                        marginBottom: 10
                      }}
                    >
                      Today’s Focus Score
                    </div>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                      <span className="display-xl tnum" style={{ fontSize: 68 }}>
                        {timeline.focusScore}
                      </span>
                      <span className="display-md tnum" style={{ color: 'rgba(255,255,255,0.55)' }}>
                        /100
                      </span>
                    </div>
                    <div
                      style={{
                        fontSize: 13,
                        color: 'rgba(255,255,255,0.85)',
                        marginTop: 12,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10
                      }}
                    >
                      <span>Mood {petProfile.mood}%</span>
                      <span style={{ opacity: 0.45 }}>•</span>
                      <span>
                        {goals.length === 0 ? (
                          <span
                            onClick={() => setActiveTab('goals')}
                            style={{ textDecoration: 'underline', cursor: 'pointer' }}
                          >
                            Set today’s goals →
                          </span>
                        ) : (
                          `${goals.filter((g) => g.done).length}/${goals.length} goals completed`
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Live Pet Showcase in Spotlight */}
                  <div
                    style={{
                      width: 112,
                      height: 112,
                      borderRadius: 'var(--rounded-xl)',
                      background: 'rgba(5, 5, 7, 0.25)',
                      border: '1px solid rgba(255, 255, 255, 0.16)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}
                  >
                    <img
                      src={`./assets/pets/${petProfile.petId || 'cat'}/${petState}.png`}
                      alt={petState}
                      style={{ width: 92, height: 92, imageRendering: 'pixelated' }}
                    />
                  </div>
                </div>

                {/* Right Stacked Metrics */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
                  <div className="framer-card" style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div className="caption-text">Total Active Time</div>
                    <div className="display-lg tnum" style={{ marginTop: 6 }}>
                      {activeHours}h {activeRemMins}m
                    </div>
                    <div className="caption-text" style={{ marginTop: 6 }}>
                      Excludes idle and blocklisted windows
                    </div>
                  </div>

                  <div className="framer-card" style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div className="caption-text">Context Switches</div>
                    <div className="display-lg tnum" style={{ marginTop: 6 }}>
                      {timeline.switchCount}
                    </div>
                    <div className="caption-text" style={{ marginTop: 6 }}>
                      Window transitions recorded today
                    </div>
                  </div>
                </div>
              </div>

              {/* Analytical Band: Category Breakdown + Hourly Focus */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 15 }}>
                <div className="framer-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                    <h3 className="headline-sm">Category Breakdown</h3>
                    <span className="caption-text">Time share</span>
                  </div>

                  {timeline.categoryBreakdown.length === 0 ? (
                    <div className="caption-text" style={{ padding: '20px 0' }}>
                      No active categories captured yet today.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                      <div
                        style={{
                          display: 'flex',
                          height: 8,
                          borderRadius: 'var(--rounded-pill)',
                          overflow: 'hidden',
                          background: 'var(--canvas)',
                          gap: 2
                        }}
                      >
                        {timeline.categoryBreakdown.map((item) => (
                          <div
                            key={item.category}
                            title={`${item.category}: ${item.percentage}%`}
                            style={{
                              width: `${Math.max(item.percentage, 3)}%`,
                              background: getCategoryColor(item.category),
                              borderRadius: 'var(--rounded-pill)'
                            }}
                          />
                        ))}
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        {timeline.categoryBreakdown.slice(0, 6).map((item) => (
                          <div
                            key={item.category}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '8px 0',
                              borderBottom: '1px solid var(--hairline-soft)',
                              fontSize: 13
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              <span
                                style={{
                                  width: 8,
                                  height: 8,
                                  borderRadius: '50%',
                                  background: getCategoryColor(item.category)
                                }}
                              />
                              <span style={{ textTransform: 'capitalize', fontWeight: 500 }}>{item.category}</span>
                            </div>
                            <span className="tnum caption-text">
                              {formatMs(item.durationMs)} · {item.percentage}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="framer-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                    <h3 className="headline-sm">Hourly Focus Cadence</h3>
                    <span className="caption-text">Score per hour</span>
                  </div>

                  {timeline.hourlyFocus.length === 0 ? (
                    <div className="caption-text" style={{ padding: '20px 0' }}>
                      Hourly bars appear as segments accumulate.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: 150, paddingTop: 18 }}>
                      {timeline.hourlyFocus.map((pt) => (
                        <div
                          key={pt.hour}
                          title={`${pt.hour}:00 — Focus ${pt.focusScore}/100 (${pt.activeMinutes}m, ${pt.switchCount} switches)`}
                          style={{
                            flex: 1,
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: 6
                          }}
                        >
                          <span className="tnum" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                            {pt.focusScore}
                          </span>
                          <div
                            style={{
                              width: '100%',
                              maxWidth: 28,
                              height: `${Math.max(10, Math.round((pt.focusScore / 100) * 95))}px`,
                              background:
                                pt.focusScore >= 70
                                  ? 'var(--ink)'
                                  : pt.focusScore >= 40
                                  ? 'rgba(255,255,255,0.45)'
                                  : 'rgba(255,255,255,0.2)',
                              borderRadius: '6px 6px 2px 2px',
                              transition: 'height 0.3s ease'
                            }}
                          />
                          <span className="tnum caption-text">{pt.hour}h</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Activity Stream (Comparison-row hairline aesthetic) */}
              <div className="framer-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <h3 className="headline-sm">Live Activity Stream</h3>
                  <span className="caption-text tnum">{timeline.segments.length} segments</span>
                </div>

                {undoToast && (
                  <div
                    role="status"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '10px 14px',
                      marginBottom: 12,
                      borderRadius: 'var(--rounded-md)',
                      background: 'var(--surface-2)',
                      border: '1px solid var(--hairline)',
                      fontSize: 12,
                      color: 'var(--ink)'
                    }}
                  >
                    <span>{undoToast.text}</span>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={async () => {
                        const tok = undoToast.token;
                        if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
                        setUndoToast(null);
                        await window.electronAPI.undoCorrection(tok);
                        sigRef.current.timeline = '';
                        void loadData(true);
                      }}
                      style={{ padding: '6px 14px', fontSize: 12 }}
                    >
                      {learnStrings.rules.undoLabel}
                    </button>
                  </div>
                )}

                {timeline.segments.length === 0 ? (
                  <div className="caption-text" style={{ textAlign: 'center', padding: '32px 0' }}>
                    Observing quietly — activity segments will appear here within seconds.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    {timeline.segments.slice(0, segmentRenderLimit).map((seg, i) => (
                      <SegmentRow
                        key={seg.id || i}
                        seg={seg}
                        canCorrect={canCorrectRows}
                        onCorrect={(targetSeg, v) => setCorrectionTarget({ seg: targetSeg, verdict: v })}
                      />
                    ))}
                  </div>
                )}
              </div>

              {correctionTarget && (
                <Suspense fallback={null}>
                  <RuleCorrectionModal
                    app={correctionTarget.seg.app}
                    title={correctionTarget.seg.title || ''}
                    initialVerdict={correctionTarget.verdict}
                    onClose={() => setCorrectionTarget(null)}
                    onApplied={(res: ApplyCorrectionResult, previewText: string) => {
                      setCorrectionTarget(null);
                      if (res.undoToken) {
                        if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
                        setUndoToast({ token: res.undoToken, text: previewText });
                        undoTimerRef.current = setTimeout(() => setUndoToast(null), 10000);
                      }
                      sigRef.current.timeline = '';
                      void loadData(true);
                    }}
                  />
                </Suspense>
              )}

              <Suspense fallback={null}>
                <LearnedSummaryCard refreshToken={timeline.segments.length} />
              </Suspense>
            </>
          )}

          {/* TAB 2: GOALS & FOCUS */}
          {activeTab === 'goals' && (
            <>
              {/* Signature Orange Spotlight Card for Focus Sprint */}
              <div
                className="framer-spotlight-orange"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 20
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 500,
                      color: 'rgba(255,255,255,0.8)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      marginBottom: 8
                    }}
                  >
                    <Clock size={13} /> Focus Sprint Mode
                  </div>
                  <h2 className="display-md" style={{ fontSize: 30 }}>
                    {focusSession?.isActive ? 'Deep Focus Active' : 'Lock in for 25 or 50 minutes'}
                  </h2>
                  <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.82)', marginTop: 6 }}>
                    Your pet stays quiet unless drift occurs, then celebrates when your sprint finishes.
                  </p>
                </div>

                {focusSession?.isActive ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    <span className="display-xl tnum" style={{ fontSize: 48 }}>
                      {remainingText}
                    </span>
                    <button onClick={handleStopFocus} className="btn-primary">
                      End Sprint
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: 10, flexShrink: 0 }}>
                    <button onClick={() => handleStartFocus(25)} className="btn-primary">
                      Start 25m Sprint
                    </button>
                    <button onClick={() => handleStartFocus(50)} className="btn-translucent">
                      Start 50m Sprint
                    </button>
                  </div>
                )}
              </div>

              {/* Morning Ritual Goals Card */}
              <div className="framer-card" style={{ padding: 24 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <h3 className="headline-sm" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Target size={16} /> Today’s Top 1–3 Goals
                  </h3>
                  <span className="caption-text">Morning ritual</span>
                </div>
                <p className="caption-text" style={{ marginBottom: 18 }}>
                  Define what counts as on-goal work. Drift nudges trigger gently if off-goal work exceeds your threshold.
                </p>

                <form onSubmit={handleAddGoal} style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 22 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="caption-text">Templates:</span>
                    {GOAL_TEMPLATES.map((tpl) => {
                      const activeTpl =
                        newGoalApps.trim() === tpl.apps.join(', ') &&
                        tpl.categories.length === newGoalCategories.length &&
                        tpl.categories.every((c) => newGoalCategories.includes(c));
                      return (
                        <button
                          type="button"
                          key={tpl.id}
                          data-testid={`goal-template-${tpl.id}`}
                          onClick={() => {
                            setNewGoalCategories([...tpl.categories]);
                            setNewGoalApps(tpl.apps.join(', '));
                          }}
                          style={{
                            padding: '6px 12px',
                            borderRadius: 'var(--rounded-pill)',
                            border: activeTpl ? '1px solid var(--hairline)' : '1px solid var(--hairline-soft)',
                            background: activeTpl ? 'var(--surface-2)' : 'var(--canvas)',
                            color: activeTpl ? 'var(--ink)' : 'var(--ink-muted)',
                            fontSize: 12,
                            fontWeight: 500,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5
                          }}
                        >
                          {activeTpl && <Check size={12} color="var(--semantic-success)" />}
                          {learnStrings.templates[tpl.id as GoalTemplateId]}
                        </button>
                      );
                    })}
                  </div>

                  <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: 240 }}>
                      <label htmlFor="goal-title-input" className="caption-text" style={{ display: 'block', marginBottom: 6 }}>
                        Goal title (required)
                      </label>
                      <input
                        id="goal-title-input"
                        ref={goalInputRef}
                        type="text"
                        className="framer-input"
                        placeholder="e.g., Ship authentication flow or write thesis chapter"
                        value={newGoalText}
                        onChange={(e) => {
                          setNewGoalText(e.target.value);
                          if (goalError) setGoalError(null);
                        }}
                      />
                    </div>
                    <div style={{ width: 210 }}>
                      <label htmlFor="goal-apps-input" className="caption-text" style={{ display: 'block', marginBottom: 6 }}>
                        Optional app keywords
                      </label>
                      <input
                        id="goal-apps-input"
                        type="text"
                        className="framer-input"
                        placeholder="e.g., code, figma"
                        value={newGoalApps}
                        onChange={(e) => setNewGoalApps(e.target.value)}
                      />
                    </div>
                    <button type="submit" disabled={isAddingGoal} className="btn-primary" style={{ flexShrink: 0, height: 38 }}>
                      <Plus size={14} /> {isAddingGoal ? 'Adding...' : 'Add Goal'}
                    </button>
                  </div>

                  {goalError && (
                    <div
                      role="alert"
                      style={{
                        fontSize: 12,
                        color: 'var(--semantic-danger)',
                        background: 'rgba(239, 68, 68, 0.08)',
                        border: '1px solid rgba(239, 68, 68, 0.25)',
                        borderRadius: 8,
                        padding: '8px 10px'
                      }}
                    >
                      {goalError}
                    </div>
                  )}

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="caption-text">On-goal categories:</span>
                    {GOAL_CATEGORY_OPTIONS.map((cat) => {
                      const selected = newGoalCategories.includes(cat);
                      return (
                        <button
                          type="button"
                          key={cat}
                          onClick={() => toggleGoalCategory(cat)}
                          style={{
                            padding: '6px 12px',
                            borderRadius: 'var(--rounded-pill)',
                            border: '1px solid var(--hairline-soft)',
                            background: selected ? 'var(--surface-2)' : 'var(--canvas)',
                            color: selected ? 'var(--ink)' : 'var(--ink-muted)',
                            fontSize: 12,
                            fontWeight: 500,
                            cursor: 'pointer',
                            textTransform: 'capitalize',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5
                          }}
                        >
                          {selected && <Check size={12} color="var(--semantic-success)" />}
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                </form>

                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  {goals.length === 0 ? (
                    <div className="caption-text" style={{ padding: '16px 0' }}>
                      No goals set yet today. Add 1–3 goals above to activate drift guidance.
                    </div>
                  ) : (
                    goals.map((g) => (
                      <div
                        key={g.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '12px 4px',
                          borderBottom: '1px solid var(--hairline-soft)'
                        }}
                      >
                        <div
                          style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', flexWrap: 'wrap' }}
                          onClick={() => g.id && handleToggleGoal(g.id)}
                        >
                          <div
                            style={{
                              width: 20,
                              height: 20,
                              borderRadius: 6,
                              border: g.done ? 'none' : '1px solid var(--hairline)',
                              background: g.done ? 'var(--surface-2)' : 'var(--canvas)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center'
                            }}
                          >
                            {g.done && <Check size={13} color="var(--semantic-success)" />}
                          </div>
                          <span
                            style={{
                              fontSize: 14,
                              fontWeight: 500,
                              textDecoration: g.done ? 'line-through' : 'none',
                              color: g.done ? 'var(--ink-muted)' : 'var(--ink)'
                            }}
                          >
                            {g.text}
                          </span>
                          <span
                            style={{
                              fontSize: 11,
                              background: 'var(--surface-2)',
                              color: 'var(--ink-muted)',
                              padding: '3px 9px',
                              borderRadius: 'var(--rounded-pill)'
                            }}
                          >
                            {g.categories.join(', ')}
                            {g.apps && g.apps.length > 0 ? ` · ${g.apps.join(', ')}` : ''}
                          </span>
                        </div>

                        <button
                          onClick={() => g.id && handleDeleteGoal(g.id)}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--ink-muted)',
                            cursor: 'pointer',
                            padding: 4
                          }}
                          title="Delete goal"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}

          {/* TAB 3: NIGHTLY SUMMARY (lazy OpenUI Recap) */}
          {activeTab === 'summary' && (
            <Suspense
              fallback={
                <div className="framer-card" style={{ padding: 32, textAlign: 'center', color: 'var(--ink-muted)' }}>
                  Loading Nightly Recap...
                </div>
              }
            >
              <OpenUiRecapView
                dailySummary={dailySummary}
                petProfile={petProfile}
                isDemoMode={demoStatus.active}
                onSummaryUpdated={(next) => {
                  sigRef.current.summary = `${next.date}|${next.headline}|${next.is_catchup ? 1 : 0}|${next.openui?.generatedAtTs || 0}|${next.openui?.status || ''}`;
                  setDailySummary(next);
                }}
              />
            </Suspense>
          )}

          {/* TAB 4: WEEKLY REVIEW */}
          {activeTab === 'weekly' && (
            <>
              <div>
                <h2 className="display-md" style={{ fontSize: 32 }}>
                  Weekly Trajectory
                </h2>
                <p className="caption-text" style={{ marginTop: 4 }}>
                  7-day momentum compared against the previous week.
                </p>
              </div>

              {weeklyReview && (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 15 }}>
                    <div className="framer-card-featured">
                      <div className="caption-text" style={{ color: 'var(--ink)' }}>
                        This Week
                      </div>
                      <div className="display-xl tnum" style={{ fontSize: 48, marginTop: 10 }}>
                        {weeklyReview.this_week.total_active_hours}h
                      </div>
                      <div style={{ display: 'flex', gap: 18, marginTop: 14, fontSize: 13 }}>
                        <span className="tnum">
                          Focus Depth: <strong>{weeklyReview.this_week.avg_focus_score}%</strong>
                        </span>
                        <span className="caption-text" style={{ textTransform: 'capitalize' }}>
                          Top: {weeklyReview.this_week.top_category}
                        </span>
                      </div>
                    </div>

                    <div className="framer-card" style={{ padding: 24 }}>
                      <div className="caption-text">Last Week</div>
                      <div className="display-xl tnum" style={{ fontSize: 48, marginTop: 10, color: 'var(--ink-muted)' }}>
                        {weeklyReview.last_week.total_active_hours}h
                      </div>
                      <div style={{ display: 'flex', gap: 18, marginTop: 14, fontSize: 13, color: 'var(--ink-muted)' }}>
                        <span className="tnum">
                          Focus Depth: <strong>{weeklyReview.last_week.avg_focus_score}%</strong>
                        </span>
                        <span style={{ textTransform: 'capitalize' }}>Top: {weeklyReview.last_week.top_category}</span>
                      </div>
                    </div>
                  </div>

                  <div className="framer-card" style={{ padding: 24 }}>
                    <h4 className="headline-sm" style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <TrendingUp size={15} /> Observed Patterns
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      {weeklyReview.insights.map((ins, i) => (
                        <div
                          key={i}
                          style={{
                            padding: '12px 0',
                            borderBottom: i < weeklyReview.insights.length - 1 ? '1px solid var(--hairline-soft)' : 'none',
                            fontSize: 14,
                            color: 'var(--ink)'
                          }}
                        >
                          {ins}
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </>
          )}
          {/* TAB 1B: DAY REPLAY (lazy loaded) */}
          {activeTab === 'replay' && (
            <React.Suspense
              fallback={
                <div className="framer-card" style={{ padding: 32, textAlign: 'center', color: 'var(--ink-muted)' }}>
                  Loading Day Replay...
                </div>
              }
            >
              <DayReplayTab
                petProfile={petProfile}
                onDataCorrected={() => {
                  sigRef.current.timeline = '';
                  sigRef.current.summary = '';
                  void loadData(true);
                }}
              />
            </React.Suspense>
          )}

          {/* TAB 5: YEAR IN BLIPS (lazy loaded) */}
          {activeTab === 'year' && showYearTab && (
            <React.Suspense
              fallback={
                <div className="framer-card" style={{ padding: 32, textAlign: 'center', color: 'var(--ink-muted)' }}>
                  Loading {ybStrings.tabLabel}...
                </div>
              }
            >
              <YearInBlipsTab />
            </React.Suspense>
          )}
        </div>
      </main>
      {demoStatus.active ? (
        <footer
          data-testid="demo-mode-footer"
          style={{
            height: 34,
            flexShrink: 0,
            padding: '0 24px',
            background: 'var(--surface-1)',
            borderTop: '1px solid var(--hairline-soft)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            fontSize: 12,
            color: 'var(--ink-muted)'
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span
              aria-hidden
              style={{ width: 7, height: 7, borderRadius: '50%', background: '#FF6B4A', flexShrink: 0 }}
            />
            <strong style={{ color: 'var(--ink)', fontWeight: 600 }}>Demo data</strong>
            <span>&middot; Synthetic workday loaded in memory (real database untouched)</span>
          </span>
          <button
            type="button"
            data-testid="exit-demo-btn"
            onClick={() => void window.electronAPI.setDemoMode?.(false)}
            className="btn-secondary"
            style={{ fontSize: 11, padding: '3px 10px' }}
          >
            Exit Demo
          </button>
        </footer>
      ) : null}

      {/* Keyboard Shortcuts Cheat-Sheet Modal */}
      {showShortcutsModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(5, 5, 7, 0.82)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            zIndex: 120
          }}
        >
          <div className="framer-card-featured" style={{ width: '100%', maxWidth: 440, padding: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h4 className="headline-sm" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Keyboard size={16} color="var(--accent-blue)" /> Keyboard Shortcuts
              </h4>
              <button
                type="button"
                onClick={() => setShowShortcutsModal(false)}
                className="btn-icon-circle"
                title="Close (Esc)"
              >
                ✕
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[
                ['Ctrl + 1 … 6', 'Switch dashboard tabs'],
                ['Ctrl + ,', 'Open Settings & Privacy'],
                ['Ctrl + Alt + P', 'Pause / Resume tracking (global)'],
                ['Ctrl + Alt + R', 'Reset pet to taskbar (global)'],
                ['?', 'Toggle this shortcuts guide'],
                ['Esc', 'Close open dialog / modal']
              ].map(([keys, desc]) => (
                <div
                  key={keys}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '7px 10px',
                    borderRadius: 'var(--rounded-md)',
                    background: 'var(--surface-1)',
                    border: '1px solid var(--hairline-soft)',
                    fontSize: 12
                  }}
                >
                  <span style={{ color: 'var(--ink-muted)' }}>{desc}</span>
                  <kbd
                    className="tnum"
                    style={{
                      fontFamily: 'monospace',
                      fontSize: 11,
                      padding: '2px 7px',
                      borderRadius: 6,
                      background: 'var(--surface-2)',
                      color: 'var(--ink)',
                      border: '1px solid var(--hairline)'
                    }}
                  >
                    {keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

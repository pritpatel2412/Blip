import React, { useEffect, useState } from 'react';
import {
  ActivitySegment,
  DailySummaryData,
  WeeklyReviewData,
  Goal,
  PetProfile,
  PetState,
  ActivityCategory,
  HourlyFocusPoint,
  CategoryBreakdownItem
} from '../shared/types';

interface DashboardProps {
  onOpenSettings: () => void;
}

const GOAL_CATEGORY_OPTIONS: ActivityCategory[] = ['coding', 'writing', 'learning', 'communication', 'admin'];

export const DashboardApp: React.FC<DashboardProps> = ({ onOpenSettings }) => {
  const [activeTab, setActiveTab] = useState<'timeline' | 'goals' | 'summary' | 'weekly'>('timeline');

  const [timeline, setTimeline] = useState<{
    date: string;
    segments: ActivitySegment[];
    focusScore: number;
    activeMinutes: number;
    switchCount: number;
    hourlyFocus: HourlyFocusPoint[];
    categoryBreakdown: CategoryBreakdownItem[];
  }>({
    date: new Date().toISOString().slice(0, 10),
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
  const [focusSession, setFocusSession] = useState<any>(null);
  const [remainingText, setRemainingText] = useState('');

  const [dailySummary, setDailySummary] = useState<DailySummaryData | null>(null);
  const [weeklyReview, setWeeklyReview] = useState<WeeklyReviewData | null>(null);
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);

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

  const loadData = async () => {
    try {
      const [tl, g, sum, wk, p, cap, foc] = await Promise.all([
        window.electronAPI.getTodayTimeline(),
        window.electronAPI.getTodayGoals(),
        window.electronAPI.getDailySummary(),
        window.electronAPI.getWeeklyReview(),
        window.electronAPI.getPetState(),
        window.electronAPI.getCaptureStatus(),
        window.electronAPI.getFocusSession()
      ]);

      if (tl) setTimeline(tl);
      if (g) setGoals(g);
      if (sum) setDailySummary(sum);
      if (wk) setWeeklyReview(wk);
      if (p) {
        setPetProfile(p.profile);
        setPetState(p.state);
      }
      if (cap) setIsPaused(cap.isPaused);
      setFocusSession(foc || null);
    } catch (e) {
      console.error('Failed to load dashboard data:', e);
    }
  };

  useEffect(() => {
    loadData();
    const timer = setInterval(loadData, 5000);

    const unsubPet = window.electronAPI.onPetStateChange((p) => {
      setPetState(p.state);
      setPetProfile(p.profile);
    });

    const unsubCap = window.electronAPI.onSegmentUpdate(() => {
      loadData();
    });

    return () => {
      clearInterval(timer);
      unsubPet();
      unsubCap();
    };
  }, []);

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
    if (!newGoalText.trim()) return;
    const apps = newGoalApps
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    await window.electronAPI.addGoal(newGoalText.trim(), newGoalCategories, apps);
    setNewGoalText('');
    setNewGoalApps('');
    const updated = await window.electronAPI.getTodayGoals();
    setGoals(updated);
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

  const handleGenerateSummary = async () => {
    setIsGeneratingSummary(true);
    try {
      const res = await window.electronAPI.generateDailySummary();
      setDailySummary(res);
    } finally {
      setIsGeneratingSummary(false);
    }
  };

  const togglePause = async () => {
    const res = await window.electronAPI.setCapturePaused(!isPaused);
    setIsPaused(res.isPaused);
  };

  const formatDuration = (startMs: number, endMs: number) => {
    const mins = Math.max(1, Math.round((endMs - startMs) / 60000));
    if (mins >= 60) {
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      return `${h}h ${m}m`;
    }
    return `${mins}m`;
  };

  const formatMs = (ms: number) => {
    const mins = Math.max(1, Math.round(ms / 60000));
    if (mins >= 60) return `${Math.floor(mins / 60)}h ${mins % 60}m`;
    return `${mins}m`;
  };

  const getCategoryColor = (cat: string) => {
    switch (cat) {
      case 'coding':
        return '#3b82f6';
      case 'learning':
        return '#10b981';
      case 'writing':
        return '#8b5cf6';
      case 'communication':
        return '#06b6d4';
      case 'entertainment':
        return '#f59e0b';
      case 'social':
        return '#ec4899';
      case 'admin':
        return '#64748b';
      case 'idle':
        return '#475569';
      default:
        return '#94a3b8';
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100vw',
        height: '100vh',
        background: '#0f172a',
        color: '#f8fafc',
        fontFamily: 'inherit',
        overflow: 'hidden'
      }}
    >
      {/* Top Header Bar */}
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 24px',
          background: '#1e293b',
          borderBottom: '1px solid #334155'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              background: '#334155',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              boxShadow: '0 2px 8px rgba(0,0,0,0.3)'
            }}
          >
            <img
              src={`./assets/pets/${petProfile.petId || 'cat'}/${petState}.png`}
              alt={petState}
              style={{ width: 34, height: 34, imageRendering: 'auto' }}
            />
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontWeight: 700, fontSize: 16 }}>{petProfile.name}</span>
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  background: '#3b82f6',
                  color: 'white',
                  padding: '2px 7px',
                  borderRadius: 12
                }}
              >
                LVL {petProfile.level} • {petProfile.xp} XP
              </span>
              <span style={{ fontSize: 11, color: '#94a3b8', textTransform: 'capitalize' }}>({petState})</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
              <span style={{ fontSize: 11, color: '#94a3b8' }}>Mood:</span>
              <div style={{ width: 88, height: 6, background: '#334155', borderRadius: 3, overflow: 'hidden' }}>
                <div
                  style={{
                    width: `${petProfile.mood}%`,
                    height: '100%',
                    background: petProfile.mood > 50 ? '#10b981' : '#f59e0b',
                    transition: 'width 0.4s ease'
                  }}
                />
              </div>
              <span style={{ fontSize: 11, fontWeight: 600, color: '#e2e8f0' }}>{petProfile.mood}%</span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {goals.length === 0 && (
            <button
              onClick={() => setActiveTab('goals')}
              style={{
                background: 'rgba(16, 185, 129, 0.15)',
                border: '1px solid #10b981',
                color: '#34d399',
                padding: '6px 12px',
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              ☀️ Set Morning Goals
            </button>
          )}

          <button
            onClick={togglePause}
            style={{
              background: isPaused ? '#ef4444' : '#334155',
              color: 'white',
              border: 'none',
              padding: '6px 12px',
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            {isPaused ? '▶ Resume' : '⏸ Pause'}
          </button>

          <button
            onClick={onOpenSettings}
            style={{
              background: '#334155',
              color: '#f8fafc',
              border: 'none',
              padding: '6px 12px',
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            ⚙ Settings
          </button>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav
        style={{
          display: 'flex',
          gap: 4,
          padding: '8px 24px',
          background: '#0f172a',
          borderBottom: '1px solid #1e293b'
        }}
      >
        <button onClick={() => setActiveTab('timeline')} style={navTabStyle(activeTab === 'timeline')}>
          📅 Today Timeline
        </button>
        <button onClick={() => setActiveTab('goals')} style={navTabStyle(activeTab === 'goals')}>
          🎯 Goals & Focus
        </button>
        <button onClick={() => setActiveTab('summary')} style={navTabStyle(activeTab === 'summary')}>
          🌙 Nightly Summary
        </button>
        <button onClick={() => setActiveTab('weekly')} style={navTabStyle(activeTab === 'weekly')}>
          📈 Weekly Review
        </button>
      </nav>

      {/* Main Content */}
      <main style={{ flex: 1, overflowY: 'auto', padding: 24 }}>
        {/* TAB 1: TODAY TIMELINE */}
        {activeTab === 'timeline' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16 }}>
              <div style={cardStyle}>
                <div style={{ fontSize: 12, color: '#94a3b8' }}>Today's Focus Score</div>
                <div style={{ fontSize: 30, fontWeight: 800, color: '#38bdf8', marginTop: 4 }}>
                  {timeline.focusScore}/100
                </div>
                <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                  Goal-aligned share minus switch penalties
                </div>
              </div>

              <div style={cardStyle}>
                <div style={{ fontSize: 12, color: '#94a3b8' }}>Total Active Time</div>
                <div style={{ fontSize: 30, fontWeight: 800, color: '#10b981', marginTop: 4 }}>
                  {Math.floor(timeline.activeMinutes / 60)}h {timeline.activeMinutes % 60}m
                </div>
                <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>Excluding system idle time</div>
              </div>

              <div style={cardStyle}>
                <div style={{ fontSize: 12, color: '#94a3b8' }}>Context Switches</div>
                <div style={{ fontSize: 30, fontWeight: 800, color: '#f59e0b', marginTop: 4 }}>
                  {timeline.switchCount}
                </div>
                <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>Window & app transitions</div>
              </div>
            </div>

            {/* Category Breakdown + Hourly Focus Chart */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              <div style={cardStyle}>
                <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>Category Breakdown</h3>
                {timeline.categoryBreakdown.length === 0 ? (
                  <div style={{ color: '#64748b', fontSize: 12 }}>No active categories recorded yet today.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {/* Stacked Bar */}
                    <div style={{ display: 'flex', height: 12, borderRadius: 6, overflow: 'hidden', background: '#0f172a' }}>
                      {timeline.categoryBreakdown.map((item) => (
                        <div
                          key={item.category}
                          title={`${item.category}: ${item.percentage}%`}
                          style={{
                            width: `${Math.max(item.percentage, 2)}%`,
                            background: getCategoryColor(item.category)
                          }}
                        />
                      ))}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 4 }}>
                      {timeline.categoryBreakdown.map((item) => (
                        <div key={item.category} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
                          <span
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: '50%',
                              background: getCategoryColor(item.category)
                            }}
                          />
                          <span style={{ color: '#e2e8f0', textTransform: 'capitalize' }}>{item.category}</span>
                          <span style={{ color: '#94a3b8' }}>
                            ({formatMs(item.durationMs)} • {item.percentage}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div style={cardStyle}>
                <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>Hourly Focus Score</h3>
                {timeline.hourlyFocus.length === 0 ? (
                  <div style={{ color: '#64748b', fontSize: 12 }}>Hourly focus bars appear as you work.</div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 84, paddingTop: 10 }}>
                    {timeline.hourlyFocus.map((pt) => (
                      <div
                        key={pt.hour}
                        title={`${pt.hour}:00 — Focus ${pt.focusScore}/100 (${pt.activeMinutes}m, ${pt.switchCount} switches)`}
                        style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}
                      >
                        <span style={{ fontSize: 10, color: '#94a3b8' }}>{pt.focusScore}</span>
                        <div
                          style={{
                            width: '100%',
                            maxWidth: 26,
                            height: `${Math.max(8, Math.round((pt.focusScore / 100) * 48))}px`,
                            background: pt.focusScore >= 70 ? '#10b981' : pt.focusScore >= 40 ? '#38bdf8' : '#f59e0b',
                            borderRadius: '4px 4px 0 0'
                          }}
                        />
                        <span style={{ fontSize: 10, color: '#64748b' }}>{pt.hour}h</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Timeline Segment List */}
            <div style={cardStyle}>
              <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 14 }}>Live Activity Stream</h3>
              {timeline.segments.length === 0 ? (
                <div style={{ color: '#64748b', fontSize: 13, textAlign: 'center', padding: '30px 0' }}>
                  No activity recorded yet today. Keep working — PET is observing quietly!
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {timeline.segments.map((seg, i) => (
                    <div
                      key={seg.id || i}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '10px 14px',
                        background: '#0f172a',
                        borderRadius: 8,
                        borderLeft: `4px solid ${getCategoryColor(seg.category)}`
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, overflow: 'hidden' }}>
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '3px 8px',
                            borderRadius: 6,
                            background: `${getCategoryColor(seg.category)}22`,
                            color: getCategoryColor(seg.category),
                            textTransform: 'uppercase'
                          }}
                        >
                          {seg.category}
                        </span>
                        <div style={{ overflow: 'hidden' }}>
                          <div style={{ fontWeight: 600, fontSize: 13, color: '#f1f5f9' }}>{seg.app}</div>
                          <div
                            style={{
                              fontSize: 11,
                              color: '#94a3b8',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              maxWidth: 550
                            }}
                          >
                            {seg.title || seg.label}
                          </div>
                        </div>
                      </div>

                      <div style={{ textAlign: 'right', minWidth: 90 }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: '#e2e8f0' }}>
                          {formatDuration(seg.start_ts, seg.end_ts)}
                        </div>
                        <div style={{ fontSize: 10, color: '#64748b' }}>
                          {new Date(seg.start_ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: GOALS & FOCUS */}
        {activeTab === 'goals' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div style={{ ...cardStyle, background: 'linear-gradient(135deg, #1e293b, #0f172a)', border: '1px solid #3b82f6' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h3 style={{ fontSize: 16, fontWeight: 700, color: '#38bdf8' }}>Focus Sprint</h3>
                  <p style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>
                    The pet stays quiet unless drift occurs. Celebrate when your sprint finishes!
                  </p>
                </div>
                {focusSession?.isActive ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <span style={{ fontSize: 18, fontWeight: 800, color: '#10b981', fontFamily: 'monospace' }}>
                      {remainingText}
                    </span>
                    <button
                      onClick={handleStopFocus}
                      style={{
                        background: '#ef4444',
                        color: 'white',
                        border: 'none',
                        padding: '6px 14px',
                        borderRadius: 6,
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                    >
                      Stop Sprint
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: 10 }}>
                    <button
                      onClick={() => handleStartFocus(25)}
                      style={{
                        background: '#2563eb',
                        color: 'white',
                        border: 'none',
                        padding: '8px 16px',
                        borderRadius: 8,
                        fontWeight: 700,
                        fontSize: 12,
                        cursor: 'pointer'
                      }}
                    >
                      Start 25m Sprint
                    </button>
                    <button
                      onClick={() => handleStartFocus(50)}
                      style={{
                        background: '#4f46e5',
                        color: 'white',
                        border: 'none',
                        padding: '8px 16px',
                        borderRadius: 8,
                        fontWeight: 700,
                        fontSize: 12,
                        cursor: 'pointer'
                      }}
                    >
                      Start 50m Sprint
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div style={cardStyle}>
              <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 6 }}>Today's Top 1-3 Goals (Morning Ritual)</h3>
              <p style={{ fontSize: 12, color: '#94a3b8', marginBottom: 14 }}>
                Pick which categories and optional app names count as on-goal.
              </p>

              <form onSubmit={handleAddGoal} style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 18 }}>
                <div style={{ display: 'flex', gap: 10 }}>
                  <input
                    type="text"
                    placeholder="e.g., Finish quarterly report or ship auth refactor"
                    value={newGoalText}
                    onChange={(e) => setNewGoalText(e.target.value)}
                    style={{
                      flex: 1,
                      background: '#0f172a',
                      border: '1px solid #334155',
                      borderRadius: 8,
                      padding: '8px 14px',
                      color: 'white',
                      fontSize: 13,
                      outline: 'none'
                    }}
                  />
                  <input
                    type="text"
                    placeholder="Optional apps (e.g., code, figma)"
                    value={newGoalApps}
                    onChange={(e) => setNewGoalApps(e.target.value)}
                    style={{
                      width: 210,
                      background: '#0f172a',
                      border: '1px solid #334155',
                      borderRadius: 8,
                      padding: '8px 12px',
                      color: 'white',
                      fontSize: 12,
                      outline: 'none'
                    }}
                  />
                  <button
                    type="submit"
                    style={{
                      background: '#10b981',
                      color: 'white',
                      border: 'none',
                      borderRadius: 8,
                      padding: '8px 16px',
                      fontWeight: 700,
                      fontSize: 12,
                      cursor: 'pointer'
                    }}
                  >
                    + Add Goal
                  </button>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 11, color: '#94a3b8' }}>On-goal categories:</span>
                  {GOAL_CATEGORY_OPTIONS.map((cat) => {
                    const selected = newGoalCategories.includes(cat);
                    return (
                      <button
                        type="button"
                        key={cat}
                        onClick={() => toggleGoalCategory(cat)}
                        style={{
                          padding: '4px 10px',
                          borderRadius: 14,
                          border: selected ? '1px solid #38bdf8' : '1px solid #334155',
                          background: selected ? 'rgba(56, 189, 248, 0.2)' : '#0f172a',
                          color: selected ? '#38bdf8' : '#94a3b8',
                          fontSize: 11,
                          fontWeight: 600,
                          cursor: 'pointer',
                          textTransform: 'capitalize'
                        }}
                      >
                        {selected ? '✓ ' : ''}
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </form>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {goals.length === 0 ? (
                  <div style={{ color: '#64748b', fontSize: 12, padding: '12px 0' }}>
                    No goals set yet today. Add your top 1-3 goals above to activate drift guidance!
                  </div>
                ) : (
                  goals.map((g) => (
                    <div
                      key={g.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '10px 14px',
                        background: '#0f172a',
                        borderRadius: 8,
                        border: '1px solid #334155'
                      }}
                    >
                      <div
                        style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', flexWrap: 'wrap' }}
                        onClick={() => g.id && handleToggleGoal(g.id)}
                      >
                        <input
                          type="checkbox"
                          checked={g.done}
                          onChange={() => g.id && handleToggleGoal(g.id)}
                          style={{ width: 18, height: 18, accentColor: '#10b981', cursor: 'pointer' }}
                        />
                        <span
                          style={{
                            fontSize: 13,
                            fontWeight: 600,
                            textDecoration: g.done ? 'line-through' : 'none',
                            color: g.done ? '#64748b' : '#f1f5f9'
                          }}
                        >
                          {g.text}
                        </span>
                        <span
                          style={{
                            fontSize: 10,
                            background: '#1e293b',
                            color: '#94a3b8',
                            padding: '2px 6px',
                            borderRadius: 4
                          }}
                        >
                          {g.categories.join(', ')}
                          {g.apps && g.apps.length > 0 ? ` • apps: ${g.apps.join(', ')}` : ''}
                        </span>
                      </div>

                      <button
                        onClick={() => g.id && handleDeleteGoal(g.id)}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: '#64748b',
                          cursor: 'pointer',
                          fontSize: 13
                        }}
                      >
                        ✕
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: NIGHTLY SUMMARY */}
        {activeTab === 'summary' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 700 }}>Nightly Review</h3>
                <p style={{ fontSize: 12, color: '#94a3b8' }}>
                  Aggregates are compiled locally. Prompt sends only high-level stats & 10 activity labels — never raw OCR.
                </p>
              </div>
              <button
                onClick={handleGenerateSummary}
                disabled={isGeneratingSummary}
                style={{
                  background: isGeneratingSummary ? '#64748b' : '#3b82f6',
                  color: 'white',
                  border: 'none',
                  padding: '8px 16px',
                  borderRadius: 8,
                  fontWeight: 700,
                  fontSize: 12,
                  cursor: isGeneratingSummary ? 'not-allowed' : 'pointer'
                }}
              >
                {isGeneratingSummary ? 'Generating...' : '⚡ Generate Summary Now'}
              </button>
            </div>

            {dailySummary ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {dailySummary.is_catchup && (
                  <div
                    style={{
                      background: 'rgba(59, 130, 246, 0.15)',
                      border: '1px solid #3b82f6',
                      padding: '10px 14px',
                      borderRadius: 8,
                      fontSize: 12,
                      color: '#93c5fd'
                    }}
                  >
                    ⏰ Catch-up Summary: Laptop was off/asleep during scheduled summary time.
                  </div>
                )}

                <div style={{ ...cardStyle, background: 'linear-gradient(135deg, #1e293b, #0f172a)' }}>
                  <div style={{ fontSize: 11, color: '#38bdf8', fontWeight: 700, textTransform: 'uppercase' }}>
                    {dailySummary.date}
                  </div>
                  <h2 style={{ fontSize: 20, fontWeight: 800, marginTop: 4, color: '#f8fafc' }}>
                    {dailySummary.headline}
                  </h2>
                  <div
                    style={{
                      marginTop: 12,
                      padding: 12,
                      background: '#1e293b',
                      borderRadius: 8,
                      borderLeft: '4px solid #10b981',
                      fontSize: 13,
                      fontStyle: 'italic',
                      color: '#e2e8f0'
                    }}
                  >
                    "{dailySummary.pet_message}" — {petProfile.name}
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                  <div style={cardStyle}>
                    <h4 style={{ fontSize: 14, fontWeight: 700, color: '#34d399', marginBottom: 10 }}>✨ Daily Wins</h4>
                    <ul style={{ paddingLeft: 18, fontSize: 13, color: '#e2e8f0', lineHeight: 1.6 }}>
                      {dailySummary.wins.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>

                  <div style={cardStyle}>
                    <h4 style={{ fontSize: 14, fontWeight: 700, color: '#f87171', marginBottom: 10 }}>
                      ⚠️ Attention Traps
                    </h4>
                    <ul style={{ paddingLeft: 18, fontSize: 13, color: '#e2e8f0', lineHeight: 1.6 }}>
                      {dailySummary.time_sinks.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div style={{ ...cardStyle, borderLeft: '4px solid #8b5cf6' }}>
                  <h4 style={{ fontSize: 13, fontWeight: 700, color: '#a78bfa', textTransform: 'uppercase' }}>
                    🔬 One Experiment for Tomorrow
                  </h4>
                  <p style={{ fontSize: 14, fontWeight: 600, color: '#f1f5f9', marginTop: 4 }}>
                    {dailySummary.one_experiment_for_tomorrow}
                  </p>
                </div>
              </div>
            ) : (
              <div style={{ ...cardStyle, textAlign: 'center', padding: '50px 0' }}>
                <p style={{ color: '#94a3b8', fontSize: 13 }}>
                  No nightly summary generated yet for today. Summaries run automatically at your configured time, or
                  click "Generate Summary Now".
                </p>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: WEEKLY REVIEW */}
        {activeTab === 'weekly' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div>
              <h3 style={{ fontSize: 16, fontWeight: 700 }}>Weekly Review & Habit Trends</h3>
              <p style={{ fontSize: 12, color: '#94a3b8' }}>
                Compares the last 7 days against the previous 7 days to surface productivity patterns.
              </p>
            </div>

            {weeklyReview && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                  <div style={cardStyle}>
                    <div style={{ fontSize: 12, color: '#38bdf8', fontWeight: 700 }}>THIS WEEK</div>
                    <div style={{ fontSize: 26, fontWeight: 800, marginTop: 4 }}>
                      {weeklyReview.this_week.total_active_hours}h active
                    </div>
                    <div style={{ fontSize: 13, color: '#94a3b8', marginTop: 4 }}>
                      Avg Focus Depth: <strong>{weeklyReview.this_week.avg_focus_score}%</strong>
                    </div>
                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                      Dominant Category: {weeklyReview.this_week.top_category}
                    </div>
                  </div>

                  <div style={cardStyle}>
                    <div style={{ fontSize: 12, color: '#94a3b8', fontWeight: 700 }}>LAST WEEK</div>
                    <div style={{ fontSize: 26, fontWeight: 800, marginTop: 4 }}>
                      {weeklyReview.last_week.total_active_hours}h active
                    </div>
                    <div style={{ fontSize: 13, color: '#94a3b8', marginTop: 4 }}>
                      Avg Focus Depth: <strong>{weeklyReview.last_week.avg_focus_score}%</strong>
                    </div>
                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                      Dominant Category: {weeklyReview.last_week.top_category}
                    </div>
                  </div>
                </div>

                <div style={cardStyle}>
                  <h4 style={{ fontSize: 14, fontWeight: 700, color: '#f59e0b', marginBottom: 10 }}>
                    💡 Behavioral Insights & Patterns
                  </h4>
                  <ul style={{ paddingLeft: 18, fontSize: 13, color: '#e2e8f0', lineHeight: 1.7 }}>
                    {weeklyReview.insights.map((ins, i) => (
                      <li key={i}>{ins}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};

const navTabStyle = (active: boolean): React.CSSProperties => ({
  background: active ? '#1e293b' : 'transparent',
  color: active ? '#38bdf8' : '#94a3b8',
  border: 'none',
  borderBottom: active ? '2px solid #38bdf8' : '2px solid transparent',
  padding: '8px 14px',
  fontWeight: active ? 700 : 500,
  fontSize: 13,
  cursor: 'pointer',
  borderRadius: '6px 6px 0 0'
});

const cardStyle: React.CSSProperties = {
  background: '#1e293b',
  borderRadius: 10,
  padding: 16,
  border: '1px solid #334155'
};

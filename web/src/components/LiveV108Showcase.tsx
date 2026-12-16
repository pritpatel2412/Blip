import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, Code2, PhoneCall, Play, Sparkles } from 'lucide-react';
import type { CompanionInfo } from '../data/companions';
import type { WebRoute } from './Navbar';
import { ScrollReveal } from './Motion';

interface LiveV108ShowcaseProps {
  companion: CompanionInfo;
  onNavigate: (route: WebRoute) => void;
}

type RecapProfileId = 'deep-focus' | 'meetings' | 'offline';
type DemoTab = 'openui' | 'replay';

interface RecapSampleProfile {
  id: RecapProfileId;
  label: string;
  badge: string;
  headline: string;
  focusScore: number;
  focusedMin: number;
  streakMin: number;
  meetingMin: number;
  meetingCount: number;
  bars: Array<{ label: string; category: string; pct: number; color: string; min: number }>;
  petLine: string;
  nextStep: string;
  dsl: string;
}

const RECAP_PROFILES: RecapSampleProfile[] = [
  {
    id: 'deep-focus',
    label: 'Deep Focus Day',
    badge: 'valid',
    headline: 'Deep Morning Flow & Sharp Execution',
    focusScore: 89,
    focusedMin: 187,
    streakMin: 95,
    meetingMin: 25,
    meetingCount: 1,
    bars: [
      { label: 'VS Code', category: 'Coding', pct: 64, color: '#a855f7', min: 145 },
      { label: 'Docs & Specs', category: 'Learning', pct: 20, color: '#0099ff', min: 42 },
      { label: 'Standup', category: 'Meeting', pct: 16, color: '#38bdf8', min: 25 }
    ],
    petLine: 'Sharp work today — 95 minutes locked in with minimal switching.',
    nextStep: 'Start tomorrow with one uninterrupted coding block before chat.',
    dsl: `root = RecapLayout(hdr, [s1, s2, s3], [tl1, c1, p1, n1])
hdr = RecapHeader($petName, "Thriving", "2026-12-15")
s1 = StatTile("Focus Score", $focusScore, "/100")
s2 = StatTile("Focused Time", $focusMinutes, "min")
s3 = StatTile("Best Streak", $longestStreakMin, "min")
tl1 = FocusTimeline($timelineSegments)
c1 = Callout("win", "Protected a 95m deep coding block.")
p1 = PetSays("Sharp work today — 95m locked in.")
n1 = NextStepCard("Start tomorrow with one coding block.", "Set as tomorrow's first step", @SetFirstStep("Uninterrupted coding block"))`
  },
  {
    id: 'meetings',
    label: 'Call-Heavy Day',
    badge: 'valid',
    headline: 'Three Syncs Balanced Around Steady Shipping',
    focusScore: 76,
    focusedMin: 112,
    streakMin: 58,
    meetingMin: 94,
    meetingCount: 3,
    bars: [
      { label: 'VS Code / Figma', category: 'Coding', pct: 49, color: '#a855f7', min: 112 },
      { label: 'Google Meet & Teams', category: 'Meeting', pct: 41, color: '#38bdf8', min: 94 },
      { label: 'Pull Requests', category: 'Writing', pct: 10, color: '#22c55e', min: 22 }
    ],
    petLine: 'Three synced calls stayed neutral — drift alerts held back cleanly.',
    nextStep: 'Batch afternoon syncs after 15:00 to guard your morning block.',
    dsl: `root = RecapLayout(hdr, [s1, s2, s3], [tl1, c1, p1, n1])
hdr = RecapHeader($petName, "Steady", "2026-12-15")
s1 = StatTile("Focus Score", $focusScore, "/100")
s2 = StatTile("Focused Time", $focusMinutes, "min")
s3 = StatTile("Meetings", $meetingMinutes, "min")
tl1 = FocusTimeline($timelineSegments)
c1 = Callout("neutral", "3 calls kept neutral via HKCU ConsentStore.")
p1 = PetSays("Calls suppressed nudges cleanly today!")
n1 = NextStepCard("Batch afternoon syncs after 15:00.", "Set as tomorrow's first step", @SetFirstStep("Batch afternoon syncs after 15:00"))`
  },
  {
    id: 'offline',
    label: 'Offline Template',
    badge: 'fallback used',
    headline: 'Productive Day Compiled 100% Offline',
    focusScore: 68,
    focusedMin: 120,
    streakMin: 60,
    meetingMin: 0,
    meetingCount: 0,
    bars: [
      { label: 'Terminal & IDE', category: 'Coding', pct: 70, color: '#a855f7', min: 95 },
      { label: 'Docs', category: 'Learning', pct: 19, color: '#0099ff', min: 25 },
      { label: 'Planning', category: 'Writing', pct: 11, color: '#22c55e', min: 15 }
    ],
    petLine: 'Zero API key or network needed — deterministic template validated locally.',
    nextStep: 'Keep goals pinned to 2 focused blocks tomorrow.',
    dsl: `root = RecapLayout(hdr, [s1, s2, s3], [tl1, c1, p1, n1])
hdr = RecapHeader($petName, "Thriving", "2026-12-15")
s1 = StatTile("Focus Score", $focusScore, "/100")
s2 = StatTile("Focused Time", $focusMinutes, "min")
s3 = StatTile("Best Streak", $longestStreakMin, "min")
tl1 = FocusTimeline($timelineSegments)
c1 = Callout("win", "Deterministic OpenUI template active offline.")
p1 = PetSays("Zero network needed — numbers bound to SQLite.")
n1 = NextStepCard("Pin 2 focused blocks tomorrow.", "Set as tomorrow's first step", @SetFirstStep("Pin 2 focused blocks tomorrow"))`
  }
];

interface ReplaySegmentDemo {
  id: string;
  timeLabel: string;
  app: string;
  title: string;
  baseCategory: 'Coding' | 'Meeting' | 'Design' | 'Entertainment';
  minutes: number;
  isCall?: boolean;
}

const REPLAY_BLOCKS: ReplaySegmentDemo[] = [
  { id: 'r1', timeLabel: '09:00', app: 'Code.exe', title: 'validator.ts — MeetBlip', baseCategory: 'Coding', minutes: 95 },
  { id: 'r2', timeLabel: '10:35', app: 'chrome.exe', title: 'Meet - Design Architecture Sync', baseCategory: 'Meeting', minutes: 40, isCall: true },
  { id: 'r3', timeLabel: '11:15', app: 'Figma.exe', title: 'Desktop Cards — Framer Dark UI', baseCategory: 'Design', minutes: 55 },
  { id: 'r4', timeLabel: '12:10', app: 'chrome.exe', title: 'YouTube — Benchmark Clips', baseCategory: 'Entertainment', minutes: 18 }
];

export const LiveV108Showcase: React.FC<LiveV108ShowcaseProps> = ({ companion, onNavigate }) => {
  const [activeTab, setActiveTab] = useState<DemoTab>('openui');
  const [profileId, setProfileId] = useState<RecapProfileId>('deep-focus');
  const [underHoodOpen, setUnderHoodOpen] = useState<boolean>(true);
  const [savedStep, setSavedStep] = useState<string | null>(null);

  const [replayIndex, setReplayIndex] = useState<number>(1);
  const [callAwarenessOn, setCallAwarenessOn] = useState<boolean>(true);
  const [overrides, setOverrides] = useState<Record<string, 'On-goal' | 'Off-goal' | 'Meeting'>>({});

  const profile = RECAP_PROFILES.find((p) => p.id === profileId) || RECAP_PROFILES[0];
  const currentBlock = REPLAY_BLOCKS[replayIndex] || REPLAY_BLOCKS[0];

  const effectiveStatus = useMemo(() => {
    const manual = overrides[currentBlock.id];
    if (manual) return manual;
    if (currentBlock.isCall) {
      return callAwarenessOn ? 'Meeting (Call shield ON · nudges muted)' : 'Communication / Drift risk (Call shield OFF)';
    }
    if (currentBlock.baseCategory === 'Entertainment') return 'Off-goal / Drift';
    return 'On-goal focus';
  }, [currentBlock, callAwarenessOn, overrides]);

  const replayPose = useMemo(() => {
    if (effectiveStatus.startsWith('Off-goal') || effectiveStatus.includes('Drift')) return 'distracted';
    if (effectiveStatus.startsWith('Meeting')) return 'idle';
    return 'focused';
  }, [effectiveStatus]);

  return (
    <section aria-labelledby="v108-showcase-heading" style={{ padding: '16px 0 48px' }}>
      <div className="web-container">
        <ScrollReveal>
          <div className="framer-card" style={{ padding: 28, borderRadius: 'var(--rounded-xxl)', border: '1px solid var(--hairline-soft)' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, marginBottom: 22 }}>
              <div>
                <div className="caption-text tnum" style={{ color: 'var(--accent-blue)', fontWeight: 600, fontSize: 12, marginBottom: 8 }}>
                  NEW IN v1.0.8 · INTERACTIVE WORKSPACE PREVIEW
                </div>
                <h2 id="v108-showcase-heading" className="display-xl" style={{ fontSize: 'clamp(28px, 3.8vw, 40px)', marginBottom: 8 }}>
                  OpenUI Nightly Recaps &amp; Day Replay.
                </h2>
                <p className="caption-text" style={{ maxWidth: 640, fontSize: 14 }}>
                  Click through interactive sample data matching Blip&apos;s real desktop renderer: inspect validated
                  OpenUI Lang code side-by-side or scrub Day Replay with local HKCU Call Awareness.
                </p>
              </div>

              <div
                role="tablist"
                aria-label="Preview v1.0.8 features"
                style={{
                  display: 'inline-flex',
                  padding: 4,
                  borderRadius: 'var(--rounded-pill)',
                  background: 'var(--canvas)',
                  border: '1px solid var(--hairline-soft)',
                  gap: 4
                }}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'openui'}
                  onClick={() => setActiveTab('openui')}
                  style={{
                    padding: '8px 14px',
                    borderRadius: 'var(--rounded-pill)',
                    border: 'none',
                    background: activeTab === 'openui' ? 'var(--surface-2)' : 'transparent',
                    color: activeTab === 'openui' ? 'var(--ink)' : 'var(--ink-muted)',
                    fontSize: 13,
                    fontWeight: 500,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6
                  }}
                >
                  <Sparkles size={13} /> OpenUI Nightly Recap
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'replay'}
                  onClick={() => setActiveTab('replay')}
                  style={{
                    padding: '8px 14px',
                    borderRadius: 'var(--rounded-pill)',
                    border: 'none',
                    background: activeTab === 'replay' ? 'var(--surface-2)' : 'transparent',
                    color: activeTab === 'replay' ? 'var(--ink)' : 'var(--ink-muted)',
                    fontSize: 13,
                    fontWeight: 500,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6
                  }}
                >
                  <Play size={13} /> Day Replay &amp; Calls
                </button>
              </div>
            </div>

            {activeTab === 'openui' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* Mode Bar */}
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {RECAP_PROFILES.map((item) => {
                      const active = item.id === profileId;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setProfileId(item.id);
                            setSavedStep(null);
                          }}
                          style={{
                            padding: '6px 12px',
                            borderRadius: 'var(--rounded-pill)',
                            border: active ? '1px solid var(--ink)' : '1px solid var(--hairline-soft)',
                            background: active ? 'var(--ink)' : 'var(--canvas)',
                            color: active ? 'var(--canvas)' : 'var(--ink-muted)',
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: 'pointer'
                          }}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setUnderHoodOpen((v) => !v)}
                    className="btn-secondary"
                    style={{ padding: '7px 14px', fontSize: 12 }}
                  >
                    <Code2 size={13} /> {underHoodOpen ? 'Hide Under the hood DSL' : 'Open Under the hood DSL'}
                  </button>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: underHoodOpen ? 'repeat(auto-fit, minmax(290px, 1fr))' : '1fr',
                    gap: 16,
                    alignItems: 'stretch'
                  }}
                >
                  {underHoodOpen && (
                    <div
                      style={{
                        background: 'var(--canvas)',
                        border: '1px solid var(--hairline-soft)',
                        borderRadius: 'var(--rounded-xl)',
                        padding: 18,
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: 12
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--hairline-soft)', paddingBottom: 10 }}>
                        <span style={{ fontSize: 13, fontWeight: 600 }}>OpenUI Lang · AST Verified</span>
                        <span
                          style={{
                            fontSize: 12,
                            fontWeight: 600,
                            padding: '3px 9px',
                            borderRadius: 'var(--rounded-pill)',
                            background: 'var(--surface-2)',
                            color: profile.badge === 'valid' ? 'var(--semantic-success)' : 'var(--ink-muted)'
                          }}
                        >
                          {profile.badge}
                        </span>
                      </div>
                      <pre
                        style={{
                          margin: 0,
                          fontFamily: "'Cascadia Mono', 'Consolas', 'Courier New', monospace",
                          fontSize: 12,
                          lineHeight: 1.55,
                          color: 'rgba(255,255,255,0.88)',
                          whiteSpace: 'pre-wrap',
                          wordBreak: 'break-word'
                        }}
                      >
                        {profile.dsl}
                      </pre>
                      <div className="caption-text" style={{ fontSize: 12 }}>
                        Only 9 Framer components &amp; <code style={{ color: 'var(--ink)' }}>@SetFirstStep</code> permitted · No HTML/URLs
                      </div>
                    </div>
                  )}

                  <div
                    style={{
                      background: 'var(--canvas)',
                      border: '1px solid var(--hairline-soft)',
                      borderRadius: 'var(--rounded-xl)',
                      padding: 18,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 14
                    }}
                  >
                    {/* Pet Banner */}
                    <div className="framer-card-featured" style={{ padding: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <img
                          src={`/assets/pets/${companion.id}/celebrate.png`}
                          alt={companion.name}
                          width={44}
                          height={44}
                          style={{ width: 44, height: 44, imageRendering: 'pixelated' }}
                        />
                        <div>
                          <div className="caption-text" style={{ fontSize: 12 }}>{profile.label} · Demo Preview</div>
                          <div style={{ fontSize: 16, fontWeight: 600 }}>{profile.headline}</div>
                        </div>
                      </div>
                    </div>

                    {/* Metrics */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
                      <div className="framer-card" style={{ padding: 14 }}>
                        <div className="caption-text" style={{ fontSize: 12 }}>Focus Score</div>
                        <div className="tnum" style={{ fontSize: 26, fontWeight: 600, color: companion.accent }}>
                          {profile.focusScore}<span style={{ fontSize: 13, color: 'var(--ink-muted)' }}>/100</span>
                        </div>
                      </div>
                      <div className="framer-card" style={{ padding: 14 }}>
                        <div className="caption-text" style={{ fontSize: 12 }}>Focused</div>
                        <div className="tnum" style={{ fontSize: 26, fontWeight: 600 }}>
                          {profile.focusedMin}<span style={{ fontSize: 13, color: 'var(--ink-muted)' }}>m</span>
                        </div>
                      </div>
                      <div className="framer-card" style={{ padding: 14 }}>
                        <div className="caption-text" style={{ fontSize: 12 }}>{profile.id === 'meetings' ? 'Meetings' : 'Best Streak'}</div>
                        <div className="tnum" style={{ fontSize: 26, fontWeight: 600 }}>
                          {profile.id === 'meetings' ? `${profile.meetingMin}m` : `${profile.streakMin}m`}
                        </div>
                      </div>
                    </div>

                    {/* Distribution Strip */}
                    <div className="framer-card" style={{ padding: 14 }}>
                      <div style={{ display: 'flex', height: 8, borderRadius: 'var(--rounded-pill)', overflow: 'hidden', gap: 2, marginBottom: 10 }}>
                        {profile.bars.map((b) => (
                          <div key={b.label} style={{ width: `${b.pct}%`, background: b.color }} />
                        ))}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                        {profile.bars.map((b) => (
                          <span key={b.label} className="caption-text tnum" style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            <span style={{ width: 7, height: 7, borderRadius: '50%', background: b.color }} />
                            {b.label} · {b.min}m
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Pet Note & Next Step */}
                    <div className="framer-card" style={{ padding: 14, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                      <div style={{ flex: '1 1 220px' }}>
                        <div className="caption-text" style={{ fontSize: 12, marginBottom: 4 }}>{companion.name} says</div>
                        <div style={{ fontSize: 13, color: 'var(--ink)', fontWeight: 500 }}>&ldquo;{profile.petLine}&rdquo;</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSavedStep(profile.nextStep)}
                        className={savedStep === profile.nextStep ? 'btn-secondary' : 'btn-primary'}
                        style={{ padding: '8px 14px', fontSize: 12 }}
                      >
                        {savedStep === profile.nextStep ? (
                          <>
                            <Check size={13} color="var(--semantic-success)" /> Saved for tomorrow
                          </>
                        ) : (
                          <>
                            Set first step <ArrowRight size={13} />
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div
                style={{
                  background: 'var(--canvas)',
                  border: '1px solid var(--hairline-soft)',
                  borderRadius: 'var(--rounded-xl)',
                  padding: 20,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 16
                }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <img
                      src={`/assets/pets/${companion.id}/${replayPose}.png`}
                      alt={`${companion.name} ${replayPose}`}
                      width={48}
                      height={48}
                      style={{ width: 48, height: 48, imageRendering: 'pixelated' }}
                    />
                    <div>
                      <div className="caption-text tnum" style={{ fontSize: 12 }}>
                        {currentBlock.timeLabel} · {currentBlock.app} · {currentBlock.minutes}m
                      </div>
                      <div style={{ fontSize: 16, fontWeight: 600 }}>{currentBlock.title}</div>
                      <div className="caption-text" style={{ fontSize: 12, color: effectiveStatus.includes('Meeting') ? '#38bdf8' : effectiveStatus.startsWith('Off-goal') ? '#fb923c' : 'var(--semantic-success)' }}>
                        {effectiveStatus}
                      </div>
                    </div>
                  </div>

                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13 }}>
                    <input
                      type="checkbox"
                      checked={callAwarenessOn}
                      onChange={(e) => setCallAwarenessOn(e.target.checked)}
                      style={{ width: 15, height: 15, accentColor: 'var(--accent-blue)' }}
                    />
                    <PhoneCall size={14} color="#38bdf8" />
                    <span>Call awareness (ConsentStore)</span>
                  </label>
                </div>

                {/* Clickable Replay Strip */}
                <div style={{ display: 'flex', gap: 4, height: 26 }}>
                  {REPLAY_BLOCKS.map((blk, i) => {
                    const selected = i === replayIndex;
                    const ov = overrides[blk.id];
                    const cat =
                      ov === 'Meeting' || (blk.isCall && callAwarenessOn && !ov)
                        ? '#38bdf8'
                        : ov === 'Off-goal'
                        ? '#f43f5e'
                        : ov === 'On-goal' || blk.baseCategory === 'Coding'
                        ? '#a855f7'
                        : blk.baseCategory === 'Design'
                        ? '#22c55e'
                        : '#fb923c';
                    return (
                      <button
                        key={blk.id}
                        type="button"
                        onClick={() => setReplayIndex(i)}
                        style={{
                          flex: blk.minutes,
                          border: selected ? '2px solid #ffffff' : '1px solid rgba(255,255,255,0.12)',
                          borderRadius: 6,
                          background: cat,
                          color: '#050507',
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: 'pointer',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          padding: '0 8px'
                        }}
                      >
                        {blk.app}
                      </button>
                    );
                  })}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <div className="caption-text" style={{ fontSize: 12 }}>
                    Try one-click correction for <strong style={{ color: 'var(--ink)' }}>{currentBlock.app}</strong> (local SQLite rules + 10s Undo):
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {(['On-goal', 'Off-goal', 'Meeting'] as const).map((verdict) => (
                      <button
                        key={verdict}
                        type="button"
                        onClick={() => setOverrides((prev) => ({ ...prev, [currentBlock.id]: verdict }))}
                        className="btn-secondary"
                        style={{ padding: '6px 12px', fontSize: 12 }}
                      >
                        {verdict}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div style={{ marginTop: 18, display: 'flex', justifyContent: 'flex-end', gap: 14, flexWrap: 'wrap' }}>
              <button type="button" onClick={() => onNavigate('/features')} className="framer-link" style={{ background: 'none', border: 'none', fontSize: 13 }}>
                All v1.0.8 Features →
              </button>
              <button type="button" onClick={() => onNavigate('/architecture')} className="framer-link" style={{ background: 'none', border: 'none', fontSize: 13 }}>
                Inspect OpenUI &amp; ConsentStore Architecture →
              </button>
            </div>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
};

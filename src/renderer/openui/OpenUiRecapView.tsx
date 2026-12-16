import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Code2, Play, Sparkles, Check, AlertCircle, Zap, Share2 } from 'lucide-react';
import { Renderer } from '@openuidev/react-lang';
import type { DailySummaryData, OpenUiStreamEvent, PetProfile } from '../../shared/types';
import { OPENUI_CAPS } from '../../shared/openui/spec';
import { validateOpenUiProgram } from '../../shared/openui/validator';
import { getLocalDateString } from '../../shared/date';
import { OpenUiRecapThemeContext, openuiRecapLibrary } from './library';

interface ErrorBoundaryProps {
  resetKey: string;
  fallback: React.ReactNode;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class OpenUiErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

const ClassicPlainRecap: React.FC<{ summary: DailySummaryData; petProfile: PetProfile }> = ({
  summary,
  petProfile
}) => {
  const meetMins =
    summary.openui?.hostBindings?.$meetingMinutes ??
    Math.round((summary.aggregates?.category_times?.meeting || 0) / 60000);
  const meetCount = summary.openui?.hostBindings?.$meetingCount ?? (meetMins > 0 ? 1 : 0);

  return (
    <div data-testid="openui-classic-fallback" style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
      <div className="framer-card-featured" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <img
          src={`./assets/pets/${petProfile.petId || 'cat'}/celebrate.png`}
          alt={petProfile.name || 'Pet'}
          style={{ width: 52, height: 52, imageRendering: 'pixelated', flexShrink: 0 }}
        />
        <div>
          <div className="caption-text" style={{ marginBottom: 4 }}>
            Note from {petProfile.name || 'Mochi'}
          </div>
          <p style={{ fontSize: 15, fontWeight: 500, letterSpacing: '-0.015em', color: 'var(--ink)' }}>
            &ldquo;{summary.pet_message}&rdquo;
          </p>
          {meetMins > 0 ? (
            <div className="caption-text tnum" style={{ marginTop: 6, color: '#38bdf8' }}>
              Meetings: {meetMins} min ({meetCount} {meetCount === 1 ? 'session' : 'sessions'})
            </div>
          ) : null}
        </div>
      </div>

    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 15 }}>
      <div className="framer-card">
        <h4 className="headline-sm" style={{ marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Sparkles size={15} color="var(--semantic-success)" /> Daily Wins
        </h4>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {summary.wins.map((w, i) => (
            <div
              key={i}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
                paddingBottom: 10,
                borderBottom: i < summary.wins.length - 1 ? '1px solid var(--hairline-soft)' : 'none',
                fontSize: 14,
                lineHeight: 1.4
              }}
            >
              <Check size={15} color="var(--semantic-success)" style={{ marginTop: 2, flexShrink: 0 }} />
              <span>{w}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="framer-card">
        <h4 className="headline-sm" style={{ marginBottom: 14 }}>
          Attention Traps
        </h4>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {summary.time_sinks.map((s, i) => (
            <div
              key={i}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
                paddingBottom: 10,
                borderBottom: i < summary.time_sinks.length - 1 ? '1px solid var(--hairline-soft)' : 'none',
                fontSize: 14,
                color: 'var(--ink-muted)',
                lineHeight: 1.4
              }}
            >
              <span style={{ color: 'var(--ink-muted)' }}>&mdash;</span>
              <span>{s}</span>
            </div>
          ))}
        </div>
      </div>
    </div>

    <div className="framer-card" style={{ padding: 24 }}>
      <div className="caption-text" style={{ marginBottom: 6 }}>
        One Experiment for Tomorrow
      </div>
      <p style={{ fontSize: 18, fontWeight: 500, letterSpacing: '-0.02em', lineHeight: 1.35 }}>
        {summary.one_experiment_for_tomorrow}
      </p>
    </div>
  </div>
  );
};

export interface OpenUiRecapViewProps {
  dailySummary: DailySummaryData | null;
  petProfile: PetProfile;
  isDemoMode?: boolean;
  onSummaryUpdated: (summary: DailySummaryData) => void;
}

export const OpenUiRecapView: React.FC<OpenUiRecapViewProps> = ({
  dailySummary,
  petProfile,
  isDemoMode = false,
  onSummaryUpdated
}) => {
  const [showUnderHood, setShowUnderHood] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamLang, setStreamLang] = useState<string | null>(null);
  const [streamStatus, setStreamStatus] = useState<'valid' | 'fallback' | null>(null);
  const [streamReason, setStreamReason] = useState<string | undefined>(undefined);
  const [isReplaying, setIsReplaying] = useState(false);
  const [replayLang, setReplayLang] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [stepToast, setStepToast] = useState<string | null>(null);
  const [savedNextStep, setSavedNextStep] = useState<string | null>(null);
  const [showWhy, setShowWhy] = useState(false);
  const [exportingCard, setExportingCard] = useState(false);

  const activeRequestIdRef = useRef<string | null>(null);
  const replayTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const onSummaryUpdatedRef = useRef(onSummaryUpdated);
  onSummaryUpdatedRef.current = onSummaryUpdated;

  useEffect(() => {
    const unsub = window.electronAPI.onOpenUiStreamChunk?.((evt: OpenUiStreamEvent) => {
      if (activeRequestIdRef.current && evt.requestId !== activeRequestIdRef.current) {
        return;
      }
      if (typeof evt.lang === 'string') {
        setStreamLang(evt.lang);
      }
      if (evt.done) {
        setIsStreaming(false);
        setStreamStatus(evt.status || null);
        setStreamReason(evt.fallbackReason);
        if (evt.summary) {
          onSummaryUpdatedRef.current(evt.summary);
        }
        activeRequestIdRef.current = null;
      }
    });

    return () => {
      unsub?.();
      if (activeRequestIdRef.current) {
        void window.electronAPI.cancelOpenUiSummary?.(activeRequestIdRef.current);
        activeRequestIdRef.current = null;
      }
      if (replayTimerRef.current !== null) {
        window.clearInterval(replayTimerRef.current);
        replayTimerRef.current = null;
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, []);

  const stopReplay = () => {
    if (replayTimerRef.current !== null) {
      window.clearInterval(replayTimerRef.current);
      replayTimerRef.current = null;
    }
    setIsReplaying(false);
    setReplayLang(null);
  };

  const handleGenerate = async (manualRegenerate: boolean) => {
    stopReplay();
    setStatusError(null);
    const reqId = `openui-${Date.now()}`;
    activeRequestIdRef.current = reqId;
    setIsStreaming(true);
    setStreamLang('');
    setStreamStatus(null);
    setStreamReason(undefined);

    try {
      const updated = await window.electronAPI.generateOpenUiSummary({
        date: dailySummary?.date || getLocalDateString(),
        manualRegenerate,
        requestId: reqId
      });
      onSummaryUpdated(updated);
      setStreamLang(updated.openui?.lang || null);
      setStreamStatus(updated.openui?.status || 'fallback');
      setStreamReason(updated.openui?.fallbackReason);
    } catch (err: any) {
      setStatusError(err?.message || 'Could not generate recap right now.');
      setStreamLang(null);
    } finally {
      activeRequestIdRef.current = null;
      setIsStreaming(false);
    }
  };

  const fullStoredLang = dailySummary?.openui?.lang || '';
  const displayedLang = isReplaying
    ? replayLang ?? ''
    : isStreaming && streamLang !== null
    ? streamLang
    : fullStoredLang;

  const initialBindings = useMemo(
    () => (dailySummary?.openui?.hostBindings ? { ...dailySummary.openui.hostBindings } : undefined),
    [dailySummary?.openui?.hostBindings]
  );

  const isSettledValid = useMemo(() => {
    if (isStreaming || isReplaying) return true;
    if (!displayedLang || !initialBindings) return false;
    return validateOpenUiProgram(displayedLang, initialBindings).valid;
  }, [isStreaming, isReplaying, displayedLang, initialBindings]);

  const currentStatus: 'valid' | 'fallback' =
    (isStreaming ? streamStatus : dailySummary?.openui?.status) || 'fallback';
  const currentReason = isStreaming ? streamReason : dailySummary?.openui?.fallbackReason;

  const today = getLocalDateString();
  const regensUsedToday =
    dailySummary?.openui?.regenCountDate === today ? dailySummary.openui.regenCount || 0 : 0;
  const regensRemaining = Math.max(0, OPENUI_CAPS.MAX_DAILY_MANUAL_REGENS - regensUsedToday);

  const handleReplay = () => {
    if (!fullStoredLang || isStreaming) return;
    stopReplay();
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      setReplayLang(fullStoredLang);
      setIsReplaying(false);
      return;
    }

    setShowUnderHood(true);
    setIsReplaying(true);
    const stepSize = Math.max(16, Math.ceil(fullStoredLang.length / 24));
    let cursor = stepSize;
    setReplayLang(fullStoredLang.slice(0, cursor));
    replayTimerRef.current = window.setInterval(() => {
      cursor += stepSize;
      if (cursor >= fullStoredLang.length) {
        setReplayLang(fullStoredLang);
        stopReplay();
      } else {
        setReplayLang(fullStoredLang.slice(0, cursor));
      }
    }, 28);
  };

  const handleRendererAction = async (event: any) => {
    if (event?.type !== 'SetFirstStep') return;
    const rawText = String(event?.params?.stepText || dailySummary?.one_experiment_for_tomorrow || '').trim();
    if (!rawText) return;
    try {
      const res = await window.electronAPI.setTomorrowFirstStep(rawText);
      if (res?.ok) {
        setSavedNextStep(res.goal.text);
        setStepToast(
          res.alreadyExists
            ? `Already set for tomorrow (${res.date}): ${res.goal.text}`
            : `Set as tomorrow's first step (${res.date}): ${res.goal.text}`
        );
        if (toastTimerRef.current !== null) {
          window.clearTimeout(toastTimerRef.current);
        }
        toastTimerRef.current = window.setTimeout(() => setStepToast(null), 5000);
      }
    } catch (err: any) {
      setStatusError(err?.message || 'Could not save tomorrow goal.');
    }
  };

  const handleExportCard = async () => {
    if (!dailySummary || isStreaming || exportingCard) return;
    setExportingCard(true);
    setStatusError(null);
    try {
      const res = await window.electronAPI.exportRecapShareCard?.(dailySummary.date);
      if (res?.saved && res.filePath) {
        const fileName = res.filePath.split(/[\\/]/).pop() || res.filePath;
        setStepToast(`Saved Nightly Recap PNG card: ${fileName}`);
        if (toastTimerRef.current !== null) {
          window.clearTimeout(toastTimerRef.current);
        }
        toastTimerRef.current = window.setTimeout(() => setStepToast(null), 5000);
      }
    } catch (err: any) {
      setStatusError(err?.message || 'Could not export share card.');
    } finally {
      setExportingCard(false);
    }
  };

  const themeValue = useMemo(
    () => ({
      petId: petProfile.petId || 'cat',
      savedNextStep
    }),
    [petProfile.petId, savedNextStep]
  );

  const hasExistingRecap = Boolean(dailySummary);

  return (
    <div data-testid="openui-recap-root" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Signature Framer Nightly Spotlight Banner */}
      <div
        className="framer-spotlight-magenta"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 20,
          flexWrap: 'wrap'
        }}
      >
        <div style={{ flex: '1 1 340px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              fontSize: 12,
              fontWeight: 500,
              color: 'rgba(255,255,255,0.85)',
              marginBottom: 8,
              flexWrap: 'wrap'
            }}
          >
            <span>
              {dailySummary
                ? `${dailySummary.date}${dailySummary.is_catchup ? ' · Catch-up' : ''}`
                : 'Nightly Review'}
            </span>
            {isDemoMode ? (
              <span
                data-testid="openui-demo-pill"
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  padding: '3px 10px',
                  borderRadius: 'var(--rounded-pill)',
                  background: 'rgba(255, 107, 74, 0.25)',
                  border: '1px solid rgba(255, 173, 145, 0.45)',
                  color: '#ffffff'
                }}
              >
                Demo data
              </span>
            ) : null}
            {dailySummary?.openui ? (
              <span
                data-testid="openui-status-badge"
                style={{
                  fontSize: 11,
                  fontWeight: 500,
                  padding: '3px 10px',
                  borderRadius: 'var(--rounded-pill)',
                  background: 'rgba(5, 5, 7, 0.28)',
                  border: '1px solid rgba(255, 255, 255, 0.22)',
                  color: '#ffffff'
                }}
              >
                {currentStatus === 'valid' ? 'valid' : 'fallback used'}
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => setShowWhy((v) => !v)}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'rgba(255,255,255,0.82)',
                fontSize: 12,
                cursor: 'pointer',
                textDecoration: 'underline'
              }}
            >
              Why this layout?
            </button>
          </div>

          <h2 className="display-md" style={{ fontSize: 30 }}>
            {dailySummary ? dailySummary.headline : 'End-of-Day Reflection'}
          </h2>
          <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.82)', marginTop: 6 }}>
            Compiled locally from numeric aggregates + activity labels. Raw OCR never leaves your device.
          </p>

          {showWhy ? (
            <div
              style={{
                marginTop: 12,
                padding: '10px 14px',
                borderRadius: 'var(--rounded-md)',
                background: 'rgba(5, 5, 7, 0.3)',
                border: '1px solid rgba(255, 255, 255, 0.18)',
                fontSize: 12,
                color: 'rgba(255,255,255,0.92)',
                lineHeight: 1.45
              }}
            >
              Blip adapts your nightly recap layout from today&apos;s focus rhythm and binds all metrics to verified
              local aggregates.
              {currentStatus === 'fallback' && currentReason
                ? ` Currently using the offline-verified OpenUI template (${currentReason}).`
                : ''}
            </div>
          ) : null}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0, flexWrap: 'wrap' }}>
          {hasExistingRecap || isStreaming ? (
            <button
              type="button"
              data-testid="toggle-under-the-hood"
              onClick={() => setShowUnderHood((v) => !v)}
              className="btn-translucent"
            >
              <Code2 size={14} />
              Under the hood
            </button>
          ) : null}

          {hasExistingRecap ? (
            <button
              type="button"
              data-testid="openui-export-png-btn"
              disabled={isStreaming || exportingCard}
              onClick={() => void handleExportCard()}
              className="btn-translucent"
            >
              <Share2 size={14} />
              {exportingCard ? 'Exporting...' : 'Share PNG'}
            </button>
          ) : null}

          <button
            type="button"
            data-testid="openui-generate-btn"
            disabled={isStreaming || (hasExistingRecap && regensRemaining <= 0)}
            onClick={() => void handleGenerate(hasExistingRecap)}
            className="btn-primary"
            style={{ flexShrink: 0 }}
          >
            <Zap size={14} />
            {isStreaming
              ? 'Generating...'
              : hasExistingRecap
              ? `Regenerate (${regensUsedToday}/${OPENUI_CAPS.MAX_DAILY_MANUAL_REGENS})`
              : 'Generate Summary'}
          </button>
        </div>
      </div>

      {statusError ? (
        <div
          role="alert"
          className="framer-card"
          style={{
            padding: '12px 16px',
            border: '1px solid rgba(244, 63, 94, 0.35)',
            color: '#fda4af',
            fontSize: 13,
            display: 'flex',
            alignItems: 'center',
            gap: 8
          }}
        >
          <AlertCircle size={15} />
          <span>{statusError}</span>
        </div>
      ) : null}

      {stepToast ? (
        <div
          data-testid="tomorrow-step-toast"
          role="status"
          className="framer-card"
          style={{
            padding: '12px 16px',
            background: 'var(--surface-2)',
            border: '1px solid var(--hairline)',
            color: 'var(--ink)',
            fontSize: 13,
            display: 'flex',
            alignItems: 'center',
            gap: 8
          }}
        >
          <Check size={15} color="var(--semantic-success)" />
          <span>{stepToast}</span>
        </div>
      ) : null}

      {!dailySummary && !isStreaming ? (
        <div className="framer-card" style={{ textAlign: 'center', padding: '56px 24px' }}>
          <p className="body-text" style={{ color: 'var(--ink-muted)' }}>
            No nightly summary generated yet today. Scheduled reviews run automatically, or click{' '}
            <strong style={{ color: 'var(--ink)' }}>Generate Summary</strong> above.
          </p>
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: showUnderHood ? 'minmax(300px, 0.88fr) minmax(380px, 1.32fr)' : '1fr',
            gap: 15,
            alignItems: 'start'
          }}
        >
          {showUnderHood ? (
            <section
              data-testid="under-the-hood-drawer"
              aria-label="Under the hood OpenUI stream inspector"
              className="framer-card"
              style={{ padding: 18 }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  paddingBottom: 12,
                  marginBottom: 12,
                  borderBottom: '1px solid var(--hairline-soft)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="headline-sm" style={{ fontSize: 15 }}>
                    OpenUI Lang
                  </span>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 500,
                      padding: '3px 9px',
                      borderRadius: 'var(--rounded-pill)',
                      background: 'var(--surface-2)',
                      color: currentStatus === 'valid' ? 'var(--semantic-success)' : 'var(--ink-muted)',
                      border: '1px solid var(--hairline-soft)'
                    }}
                  >
                    {currentStatus === 'valid' ? 'valid' : 'fallback used'}
                  </span>
                </div>

                <button
                  type="button"
                  data-testid="replay-openui-btn"
                  disabled={!fullStoredLang || isStreaming}
                  onClick={handleReplay}
                  className="btn-secondary"
                  style={{ padding: '7px 12px', fontSize: 12 }}
                >
                  <Play size={12} />
                  {isReplaying ? 'Replaying...' : 'Replay generation'}
                </button>
              </div>

              <pre
                data-testid="openui-raw-code"
                style={{
                  margin: 0,
                  padding: 14,
                  background: 'var(--canvas)',
                  border: '1px solid var(--hairline-soft)',
                  borderRadius: 'var(--rounded-md)',
                  fontFamily: "'Cascadia Mono', 'Consolas', 'Courier New', monospace",
                  fontSize: 12,
                  lineHeight: 1.55,
                  color: 'var(--ink)',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  maxHeight: 540,
                  overflowY: 'auto',
                  userSelect: 'text'
                }}
              >
                {displayedLang || '// Waiting for OpenUI stream...'}
              </pre>
            </section>
          ) : null}

          <section
            data-testid="openui-rendered-pane"
            data-openui-streaming={isStreaming || isReplaying ? 'true' : 'false'}
          >
            {displayedLang && isSettledValid ? (
              <OpenUiRecapThemeContext.Provider value={themeValue}>
                <OpenUiErrorBoundary
                  resetKey={`${dailySummary?.date || ''}:${displayedLang.length}:${currentStatus}`}
                  fallback={
                    dailySummary ? (
                      <ClassicPlainRecap summary={dailySummary} petProfile={petProfile} />
                    ) : null
                  }
                >
                  <Renderer
                    response={displayedLang}
                    library={openuiRecapLibrary}
                    isStreaming={isStreaming || isReplaying}
                    initialState={initialBindings}
                    publishObservability={false}
                    onAction={handleRendererAction}
                  />
                </OpenUiErrorBoundary>
              </OpenUiRecapThemeContext.Provider>
            ) : dailySummary ? (
              <ClassicPlainRecap summary={dailySummary} petProfile={petProfile} />
            ) : null}
          </section>
        </div>
      )}
    </div>
  );
};

export default OpenUiRecapView;

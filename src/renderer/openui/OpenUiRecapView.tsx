import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Code2, Play, RefreshCw, Sparkles, Check, AlertCircle, ShieldCheck } from 'lucide-react';
import { Renderer } from '@openuidev/react-lang';
import type { DailySummaryData, OpenUiStreamEvent, PetProfile } from '../../shared/types';
import { OPENUI_CAPS } from '../../shared/openui/spec';
import { getLocalDateString } from '../../shared/date';
import {
  OpenUiRecapThemeContext,
  openuiRecapLibrary,
  useRecapPalette
} from './library';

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
}) => (
  <div data-testid="openui-classic-fallback" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
    <div className="framer-card-featured" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
      <img
        src={`./assets/pets/${petProfile.petId || 'cat'}/celebrate.png`}
        alt={petProfile.name || 'Pet'}
        style={{ width: 48, height: 48, imageRendering: 'pixelated', flexShrink: 0 }}
      />
      <div>
        <div className="caption-text" style={{ marginBottom: 4 }}>
          Note from {petProfile.name || 'Mochi'}
        </div>
        <p style={{ fontSize: 15, fontWeight: 500, color: '#F6F3EE' }}>
          &ldquo;{summary.pet_message}&rdquo;
        </p>
      </div>
    </div>

    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
      <div className="framer-card">
        <h4 className="headline-sm" style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Sparkles size={15} color="#22c55e" /> Daily Wins
        </h4>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {summary.wins.map((w, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 14 }}>
              <Check size={14} color="#22c55e" style={{ marginTop: 3, flexShrink: 0 }} />
              <span>{w}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="framer-card">
        <h4 className="headline-sm" style={{ marginBottom: 12 }}>
          Attention Traps
        </h4>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {summary.time_sinks.map((s, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 14, color: '#a1a1aa' }}>
              <span>&mdash;</span>
              <span>{s}</span>
            </div>
          ))}
        </div>
      </div>
    </div>

    <div className="framer-card" style={{ padding: 20 }}>
      <div className="caption-text" style={{ marginBottom: 6 }}>
        One Experiment for Tomorrow
      </div>
      <p style={{ fontSize: 16, fontWeight: 500, color: '#F6F3EE' }}>
        {summary.one_experiment_for_tomorrow}
      </p>
    </div>
  </div>
);

export interface OpenUiRecapViewProps {
  dailySummary: DailySummaryData | null;
  petProfile: PetProfile;
  onSummaryUpdated: (summary: DailySummaryData) => void;
}

export const OpenUiRecapView: React.FC<OpenUiRecapViewProps> = ({
  dailySummary,
  petProfile,
  onSummaryUpdated
}) => {
  const palette = useRecapPalette(petProfile.petId || 'cat');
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

  const initialBindings = useMemo(
    () => (dailySummary?.openui?.hostBindings ? { ...dailySummary.openui.hostBindings } : undefined),
    [dailySummary?.openui?.hostBindings]
  );

  const themeValue = useMemo(
    () => ({
      petId: petProfile.petId || 'cat',
      accent: palette.accent,
      savedNextStep
    }),
    [petProfile.petId, palette.accent, savedNextStep]
  );

  const hasExistingRecap = Boolean(dailySummary);

  return (
    <div data-testid="openui-recap-root" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Flat dark header matching Blip aesthetic + per-pet accent */}
      <div
        style={{
          background: '#111114',
          border: '1px solid #262630',
          borderTop: `3px solid ${palette.accent}`,
          borderRadius: 14,
          padding: '20px 24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 18,
          flexWrap: 'wrap'
        }}
      >
        <div style={{ flex: '1 1 320px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, fontWeight: 500, color: '#a1a1aa' }}>
              {dailySummary ? `${dailySummary.date}${dailySummary.is_catchup ? ' · Catch-up' : ''}` : 'Nightly Review'}
            </span>
            {dailySummary?.openui ? (
              <span
                data-testid="openui-status-badge"
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  padding: '2px 9px',
                  borderRadius: 999,
                  background: '#1a1a1f',
                  border: `1px solid ${currentStatus === 'valid' ? '#22c55e66' : `${palette.accent}66`}`,
                  color: currentStatus === 'valid' ? '#4ade80' : palette.accent,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5
                }}
              >
                <ShieldCheck size={12} />
                {currentStatus === 'valid' ? 'valid' : 'fallback used'}
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => setShowWhy((v) => !v)}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#a1a1aa',
                fontSize: 12,
                cursor: 'pointer',
                textDecoration: 'underline'
              }}
            >
              Why this layout?
            </button>
          </div>
          <h2 className="display-md" style={{ fontSize: 28, color: '#F6F3EE' }}>
            {dailySummary ? dailySummary.headline : 'End-of-Day Reflection'}
          </h2>
          <p style={{ fontSize: 13, color: '#a1a1aa', marginTop: 6 }}>
            Built locally from numeric aggregates. All numbers bind strictly to host metrics; raw OCR never leaves your PC.
          </p>
          {showWhy ? (
            <div
              style={{
                marginTop: 10,
                padding: '10px 12px',
                borderRadius: 8,
                background: '#1a1a1f',
                border: '1px solid #262630',
                fontSize: 12,
                color: '#d4d4d8',
                lineHeight: 1.45
              }}
            >
              Blip adapts the nightly layout to match your day&apos;s pattern (deep focus vs high context switching).
              {currentStatus === 'fallback' && currentReason
                ? ` Currently showing the offline-verified template (${currentReason}).`
                : ' Stats bind to SQLite $variables so numbers cannot be invented.'}
            </div>
          ) : null}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {hasExistingRecap || isStreaming ? (
            <button
              type="button"
              data-testid="toggle-under-the-hood"
              onClick={() => setShowUnderHood((v) => !v)}
              className="btn-secondary"
              style={{
                borderColor: showUnderHood ? palette.accent : '#262630',
                color: showUnderHood ? palette.accent : '#F6F3EE'
              }}
            >
              <Code2 size={14} />
              Under the hood
            </button>
          ) : null}

          <button
            type="button"
            data-testid="openui-generate-btn"
            disabled={isStreaming || (hasExistingRecap && regensRemaining <= 0)}
            onClick={() => void handleGenerate(hasExistingRecap)}
            style={{
              background: palette.accent,
              color: '#050507',
              border: 'none',
              borderRadius: 999,
              padding: '10px 16px',
              fontSize: 13,
              fontWeight: 700,
              cursor: isStreaming || (hasExistingRecap && regensRemaining <= 0) ? 'not-allowed' : 'pointer',
              opacity: isStreaming || (hasExistingRecap && regensRemaining <= 0) ? 0.5 : 1,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6
            }}
          >
            <RefreshCw size={14} />
            {isStreaming
              ? 'Generating...'
              : hasExistingRecap
              ? `Regenerate (${regensUsedToday}/${OPENUI_CAPS.MAX_DAILY_MANUAL_REGENS} today)`
              : 'Generate Summary'}
          </button>
        </div>
      </div>

      {statusError ? (
        <div
          role="alert"
          style={{
            background: '#1c1215',
            border: '1px solid #f43f5e66',
            borderRadius: 10,
            padding: '10px 14px',
            fontSize: 13,
            color: '#fda4af',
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
          style={{
            background: '#111c16',
            border: '1px solid #22c55e66',
            borderRadius: 10,
            padding: '10px 14px',
            fontSize: 13,
            color: '#86efac',
            display: 'flex',
            alignItems: 'center',
            gap: 8
          }}
        >
          <Check size={15} />
          <span>{stepToast}</span>
        </div>
      ) : null}

      {!dailySummary && !isStreaming ? (
        <div className="framer-card" style={{ textAlign: 'center', padding: '52px 24px' }}>
          <img
            src={`./assets/pets/${petProfile.petId || 'cat'}/idle.png`}
            alt={petProfile.name || 'Blip'}
            style={{ width: 52, height: 52, imageRendering: 'pixelated', marginBottom: 12 }}
          />
          <p className="body-text" style={{ color: '#a1a1aa' }}>
            No nightly recap generated yet today. Scheduled reviews run automatically, or click{' '}
            <strong style={{ color: '#F6F3EE' }}>Generate Summary</strong> above.
          </p>
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: showUnderHood ? 'minmax(290px, 0.9fr) minmax(360px, 1.3fr)' : '1fr',
            gap: 16,
            alignItems: 'start'
          }}
        >
          {showUnderHood ? (
            <section
              data-testid="under-the-hood-drawer"
              aria-label="Under the hood OpenUI stream inspector"
              style={{
                background: '#09090d',
                border: '1px solid #262630',
                borderRadius: 12,
                overflow: 'hidden'
              }}
            >
              <div
                style={{
                  padding: '10px 14px',
                  background: '#111114',
                  borderBottom: '1px solid #262630',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#F6F3EE' }}>
                    OpenUI Lang
                  </span>
                  <span
                    style={{
                      fontSize: 12,
                      padding: '2px 8px',
                      borderRadius: 6,
                      background: '#1a1a1f',
                      color: currentStatus === 'valid' ? '#4ade80' : palette.accent,
                      fontWeight: 600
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
                  style={{
                    background: '#1a1a1f',
                    color: '#F6F3EE',
                    border: '1px solid #3f3f46',
                    borderRadius: 999,
                    padding: '5px 11px',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: !fullStoredLang || isStreaming ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5
                  }}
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
                  fontFamily: "'Cascadia Mono', 'Consolas', 'Courier New', monospace",
                  fontSize: 12,
                  lineHeight: 1.55,
                  color: '#d4d4d8',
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

          <section data-testid="openui-rendered-pane">
            {displayedLang ? (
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

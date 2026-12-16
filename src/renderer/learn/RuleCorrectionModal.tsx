import React, { useMemo, useState } from 'react';
import { Check, X } from 'lucide-react';
import {
  ApplyCorrectionResult,
  UserRuleScope,
  UserRuleVerdict
} from '../../shared/learn/types';
import {
  extractDomainTokensFromTitle,
  formatRulePreview,
  normalizeAppKey,
  normalizeMatcher,
  sanitizePlainText
} from '../../shared/learn/normalize';
import strings from '../../strings/blip-learns.en.json';

interface RuleCorrectionModalProps {
  app: string;
  title: string;
  initialVerdict: UserRuleVerdict;
  onClose: () => void;
  onApplied: (res: ApplyCorrectionResult, previewText: string) => void;
}

export const RuleCorrectionModal: React.FC<RuleCorrectionModalProps> = ({
  app,
  title,
  initialVerdict,
  onClose,
  onApplied
}) => {
  const suggestedDomain = useMemo(() => extractDomainTokensFromTitle(title)[0] || '', [title]);
  const suggestedApp = useMemo(() => normalizeAppKey(app) || 'app', [app]);
  const suggestedKeyword = useMemo(() => {
    const clean = sanitizePlainText(title)
      .replace(/\s+-\s+(Google Chrome|Microsoft Edge|Brave|Mozilla Firefox|Opera|Vivaldi|Arc)$/i, '')
      .trim();
    return normalizeMatcher(clean || suggestedApp, 'keyword') || suggestedApp;
  }, [title, suggestedApp]);

  const [scope, setScope] = useState<UserRuleScope>(suggestedDomain ? 'domain' : 'app');
  const [matcherInput, setMatcherInput] = useState<string>(
    suggestedDomain || suggestedApp
  );
  const [verdict, setVerdict] = useState<UserRuleVerdict>(initialVerdict);
  const [alsoFixToday, setAlsoFixToday] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const normalizedPreviewMatcher = useMemo(
    () => normalizeMatcher(matcherInput, scope),
    [matcherInput, scope]
  );

  const previewText = useMemo(() => {
    const displayMatcher = normalizedPreviewMatcher || '...';
    return formatRulePreview(displayMatcher, verdict);
  }, [normalizedPreviewMatcher, verdict]);

  const handleScopeChange = (nextScope: UserRuleScope) => {
    setScope(nextScope);
    setErrorMsg(null);
    if (nextScope === 'app') setMatcherInput(suggestedApp);
    else if (nextScope === 'domain') setMatcherInput(suggestedDomain);
    else setMatcherInput(suggestedKeyword);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!normalizedPreviewMatcher) {
      setErrorMsg(strings.rules.emptyMatcher);
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await window.electronAPI.applyCorrection({
        scope,
        matcher: normalizedPreviewMatcher,
        verdict,
        alsoFixToday
      });
      if (!res.ok) {
        setErrorMsg(res.error || strings.rules.capReached);
        return;
      }
      onApplied(res, previewText);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save rule.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Teach Blip rule"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(5, 5, 7, 0.78)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        zIndex: 90
      }}
    >
      <form
        onSubmit={handleSave}
        className="framer-card-featured"
        style={{
          width: '100%',
          maxWidth: 440,
          padding: 24,
          color: 'var(--ink)',
          display: 'flex',
          flexDirection: 'column',
          gap: 16
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h3 className="headline-sm" style={{ margin: 0 }}>Teach Blip</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="btn-icon-circle"
            style={{ width: 30, height: 30 }}
          >
            <X size={14} />
          </button>
        </div>

        {/* Verdict toggle (segmented pill control matching Dashboard tabs) */}
        <div
          style={{
            display: 'flex',
            gap: 4,
            padding: 4,
            background: 'var(--canvas)',
            borderRadius: 'var(--rounded-pill)',
            border: '1px solid var(--hairline-soft)'
          }}
        >
          <button
            type="button"
            onClick={() => setVerdict('on-goal')}
            style={{
              flex: 1,
              padding: '8px 14px',
              borderRadius: 'var(--rounded-pill)',
              fontSize: 13,
              fontWeight: 500,
              cursor: 'pointer',
              background: verdict === 'on-goal' ? 'var(--ink)' : 'transparent',
              color: verdict === 'on-goal' ? 'var(--canvas)' : 'var(--ink-muted)',
              border: 'none',
              transition: 'background 0.14s ease, color 0.14s ease'
            }}
          >
            On-goal
          </button>
          <button
            type="button"
            onClick={() => setVerdict('drift')}
            style={{
              flex: 1,
              padding: '8px 14px',
              borderRadius: 'var(--rounded-pill)',
              fontSize: 13,
              fontWeight: 500,
              cursor: 'pointer',
              background: verdict === 'drift' ? 'var(--ink)' : 'transparent',
              color: verdict === 'drift' ? 'var(--canvas)' : 'var(--ink-muted)',
              border: 'none',
              transition: 'background 0.14s ease, color 0.14s ease'
            }}
          >
            Off-goal
          </button>
          <button
            type="button"
            onClick={() => setVerdict('meeting')}
            style={{
              flex: 1,
              padding: '8px 14px',
              borderRadius: 'var(--rounded-pill)',
              fontSize: 13,
              fontWeight: 500,
              cursor: 'pointer',
              background: verdict === 'meeting' ? 'var(--ink)' : 'transparent',
              color: verdict === 'meeting' ? 'var(--canvas)' : 'var(--ink-muted)',
              border: 'none',
              transition: 'background 0.14s ease, color 0.14s ease'
            }}
          >
            Meeting
          </button>
        </div>

        {/* Scope picker matching Goals & Focus category pills */}
        <div>
          <div className="caption-text" style={{ marginBottom: 8 }}>Match scope</div>
          <div style={{ display: 'flex', gap: 8 }}>
            {(
              [
                { id: 'app', label: 'This app' },
                { id: 'domain', label: 'This site' },
                { id: 'keyword', label: 'This keyword' }
              ] as const
            ).map((opt) => {
              const active = scope === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleScopeChange(opt.id)}
                  style={{
                    flex: 1,
                    padding: '7px 12px',
                    borderRadius: 'var(--rounded-pill)',
                    fontSize: 12,
                    fontWeight: 500,
                    cursor: 'pointer',
                    background: active ? 'var(--surface-1)' : 'var(--canvas)',
                    color: active ? 'var(--ink)' : 'var(--ink-muted)',
                    border: active ? '1px solid var(--hairline)' : '1px solid var(--hairline-soft)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 5
                  }}
                >
                  {active && <Check size={12} color="var(--semantic-success)" />}
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Matcher field */}
        <div>
          <label
            htmlFor="rule-matcher-input"
            className="caption-text"
            style={{ display: 'block', marginBottom: 6 }}
          >
            Rule matcher (plain text, max 60 chars)
          </label>
          <input
            id="rule-matcher-input"
            type="text"
            className="framer-input"
            maxLength={60}
            value={matcherInput}
            onChange={(e) => setMatcherInput(e.target.value)}
            placeholder={
              scope === 'domain'
                ? 'e.g. github.com'
                : scope === 'app'
                ? 'e.g. code'
                : 'e.g. pull request'
            }
          />
        </div>

        {/* Exact storage preview */}
        <div
          style={{
            background: 'var(--canvas)',
            border: '1px solid var(--hairline-soft)',
            borderRadius: 'var(--rounded-md)',
            padding: '10px 14px',
            fontSize: 12,
            color: 'var(--ink)',
            fontWeight: 500
          }}
        >
          {previewText}
        </div>

        {/* Optional today-only recompute */}
        <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={alsoFixToday}
            onChange={(e) => setAlsoFixToday(e.target.checked)}
            style={{ width: 16, height: 16, marginTop: 2, accentColor: 'var(--accent-blue)' }}
          />
          <div>
            <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)' }}>
              {strings.rules.alsoFixToday}
            </div>
            <div className="caption-text" style={{ marginTop: 2 }}>
              {strings.rules.pastDaysNote}
            </div>
          </div>
        </label>

        {errorMsg && (
          <div style={{ fontSize: 12, color: '#fb7185' }}>{errorMsg}</div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || !normalizedPreviewMatcher}
            className="btn-primary"
          >
            <Check size={14} /> {submitting ? 'Saving...' : 'Save rule'}
          </button>
        </div>
      </form>
    </div>
  );
};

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
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        zIndex: 90
      }}
    >
      <form
        onSubmit={handleSave}
        style={{
          width: '100%',
          maxWidth: 440,
          background: '#111114',
          border: '1px solid rgba(255,255,255,0.14)',
          borderRadius: 14,
          padding: 20,
          color: '#F6F3EE',
          display: 'flex',
          flexDirection: 'column',
          gap: 14
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Teach Blip</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="btn-icon-circle"
            style={{ width: 28, height: 28 }}
          >
            <X size={14} />
          </button>
        </div>

        {/* Verdict toggle */}
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            onClick={() => setVerdict('on-goal')}
            style={{
              flex: 1,
              padding: '8px 12px',
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
              background: verdict === 'on-goal' ? '#FF6B4A' : '#1A1A22',
              color: verdict === 'on-goal' ? '#1F1A17' : '#F6F3EE',
              border: '1px solid rgba(255,255,255,0.12)'
            }}
          >
            On-goal
          </button>
          <button
            type="button"
            onClick={() => setVerdict('drift')}
            style={{
              flex: 1,
              padding: '8px 12px',
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
              background: verdict === 'drift' ? '#FF6B4A' : '#1A1A22',
              color: verdict === 'drift' ? '#1F1A17' : '#F6F3EE',
              border: '1px solid rgba(255,255,255,0.12)'
            }}
          >
            Drift
          </button>
        </div>

        {/* Scope picker */}
        <div>
          <div style={{ fontSize: 12, color: '#A1A1AA', marginBottom: 6 }}>Match scope</div>
          <div style={{ display: 'flex', gap: 6 }}>
            {(
              [
                { id: 'app', label: 'This app' },
                { id: 'domain', label: 'This site' },
                { id: 'keyword', label: 'This keyword' }
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleScopeChange(opt.id)}
                style={{
                  flex: 1,
                  padding: '7px 10px',
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 500,
                  cursor: 'pointer',
                  background: scope === opt.id ? '#27272F' : '#0B0B0E',
                  color: scope === opt.id ? '#F6F3EE' : '#A1A1AA',
                  border:
                    scope === opt.id
                      ? '1px solid #FF6B4A'
                      : '1px solid rgba(255,255,255,0.1)'
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Matcher field */}
        <div>
          <label
            htmlFor="rule-matcher-input"
            style={{ display: 'block', fontSize: 12, color: '#A1A1AA', marginBottom: 6 }}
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
            background: '#050507',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: 8,
            padding: '10px 12px',
            fontSize: 12,
            color: '#F6F3EE',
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
            style={{ width: 16, height: 16, marginTop: 2, accentColor: '#FF6B4A' }}
          />
          <div>
            <div style={{ fontSize: 12, fontWeight: 500, color: '#F6F3EE' }}>
              {strings.rules.alsoFixToday}
            </div>
            <div style={{ fontSize: 12, color: '#A1A1AA', marginTop: 2 }}>
              {strings.rules.pastDaysNote}
            </div>
          </div>
        </label>

        {errorMsg && (
          <div style={{ fontSize: 12, color: '#fb7185' }}>{errorMsg}</div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" onClick={onClose} className="btn-secondary" style={{ fontSize: 12 }}>
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || !normalizedPreviewMatcher}
            style={{
              background: '#FF6B4A',
              color: '#1F1A17',
              border: 'none',
              borderRadius: 8,
              padding: '8px 14px',
              fontSize: 12,
              fontWeight: 600,
              cursor: submitting ? 'default' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6
            }}
          >
            <Check size={14} /> {submitting ? 'Saving...' : 'Save rule'}
          </button>
        </div>
      </form>
    </div>
  );
};

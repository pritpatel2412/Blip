import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { computeLearnedSummary, LearnedSummaryData } from '../../shared/learn/learnedSummary';
import strings from '../../strings/blip-learns.en.json';

interface LearnedSummaryCardProps {
  refreshToken?: number;
}

export const LearnedSummaryCard: React.FC<LearnedSummaryCardProps> = ({ refreshToken = 0 }) => {
  const [summary, setSummary] = useState<LearnedSummaryData | null>(null);

  const reload = async () => {
    const [settings, rulesState] = await Promise.all([
      window.electronAPI.getLearnSettings(),
      window.electronAPI.getUserRules()
    ]);
    if (settings && rulesState) {
      setSummary(computeLearnedSummary(rulesState.rules, settings));
    }
  };

  useEffect(() => {
    void reload();
  }, [refreshToken]);

  useEffect(() => {
    const unsub = window.electronAPI.onLearnSettingsChange?.(() => {
      void reload();
    });
    return () => {
      if (unsub) unsub();
    };
  }, []);

  if (!summary) {
    return null;
  }

  return (
    <div className="framer-card" data-testid="learned-summary-card" style={{ padding: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 4 }}>
        <h3 className="headline-sm" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Sparkles size={15} color="#FF6B4A" /> {strings.learnedCard.title}
        </h3>
        <span className="tnum" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
          {strings.learnedCard.correctionsCountLabel}: {summary.correctionsMade}
        </span>
      </div>
      <p className="caption-text" style={{ fontSize: 12, marginBottom: 14 }}>
        {strings.learnedCard.why}
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
        {/* Top 3 learned rules (name + verdict only) */}
        <div
          style={{
            padding: '12px 14px',
            borderRadius: 10,
            border: '1px solid var(--hairline-soft)',
            background: '#0B0B0E'
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink)', marginBottom: 8 }}>
            {strings.learnedCard.topRulesLabel}
          </div>
          {summary.topRules.length === 0 ? (
            <div className="caption-text" style={{ fontSize: 12 }}>
              {strings.learnedCard.noRulesEmpty}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {summary.topRules.map((rule) => (
                <div
                  key={rule.id}
                  data-learned-rule={rule.matcher}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    fontSize: 12
                  }}
                >
                  <span style={{ color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {rule.matcher}
                  </span>
                  <span
                    style={{
                      padding: '2px 8px',
                      borderRadius: 999,
                      fontSize: 11,
                      fontWeight: 600,
                      flexShrink: 0,
                      background: rule.verdict === 'on-goal' ? 'rgba(255, 107, 74, 0.16)' : '#1A1A22',
                      color: rule.verdict === 'on-goal' ? '#FF6B4A' : 'var(--ink-muted)',
                      border: rule.verdict === 'on-goal' ? '1px solid rgba(255, 107, 74, 0.45)' : '1px solid var(--hairline-soft)'
                    }}
                  >
                    {rule.verdict === 'on-goal'
                      ? strings.corrections.onGoalLabel
                      : strings.corrections.driftLabel}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Fair nudge ratio — only real ratings */}
        <div
          style={{
            padding: '12px 14px',
            borderRadius: 10,
            border: '1px solid var(--hairline-soft)',
            background: '#0B0B0E',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between'
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink)', marginBottom: 8 }}>
            {strings.feedback.fairLabel} / {strings.feedback.notFairLabel}
          </div>
          {summary.fairPercent === null ? (
            <div className="caption-text" style={{ fontSize: 12 }}>
              {strings.learnedCard.noFeedbackEmpty}
            </div>
          ) : (
            <div>
              <div className="tnum" style={{ fontSize: 20, fontWeight: 700, color: 'var(--ink)' }}>
                {strings.learnedCard.fairRatioLabel.replace('{pct}', String(summary.fairPercent))}
              </div>
              <div className="caption-text tnum" style={{ fontSize: 12, marginTop: 4 }}>
                {strings.feedback.fairLabel}: {summary.fairCount} · {strings.feedback.notFairLabel}: {summary.notFairCount}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default LearnedSummaryCard;

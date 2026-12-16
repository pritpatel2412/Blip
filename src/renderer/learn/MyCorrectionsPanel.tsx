import React, { useMemo, useState } from 'react';
import { Search, Trash2 } from 'lucide-react';
import { USER_RULES_CAP, UserRule, UserRuleVerdict } from '../../shared/learn/types';
import strings from '../../strings/blip-learns.en.json';

interface MyCorrectionsPanelProps {
  rules: UserRule[];
  disabled?: boolean;
  onUpdateVerdict: (id: string, verdict: UserRuleVerdict) => Promise<void>;
  onDeleteRule: (id: string) => Promise<void>;
}

export const MyCorrectionsPanel: React.FC<MyCorrectionsPanelProps> = ({
  rules,
  disabled = false,
  onUpdateVerdict,
  onDeleteRule
}) => {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...rules].sort((a, b) => b.createdAt - a.createdAt);
    if (!q) return sorted;
    return sorted.filter(
      (r) =>
        r.matcher.toLowerCase().includes(q) ||
        r.scope.toLowerCase().includes(q) ||
        r.verdict.toLowerCase().includes(q)
    );
  }, [rules, query]);

  return (
    <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--hairline-soft)' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 12,
          flexWrap: 'wrap'
        }}
      >
        <div>
          <h4 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--ink)' }}>
            {strings.corrections.tabTitle}
          </h4>
          <span className="tnum" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
            {rules.length} / {USER_RULES_CAP} stored locally
          </span>
        </div>

        <div style={{ position: 'relative', minWidth: 230, flex: '0 1 280px' }}>
          <Search
            size={13}
            style={{
              position: 'absolute',
              left: 10,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--ink-muted)',
              pointerEvents: 'none'
            }}
          />
          <input
            type="text"
            className="framer-input"
            style={{ paddingLeft: 30, fontSize: 12 }}
            placeholder={strings.corrections.searchPlaceholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={strings.corrections.searchPlaceholder}
          />
        </div>
      </div>

      {rules.length === 0 ? (
        <div
          style={{
            background: 'var(--canvas)',
            border: '1px solid var(--hairline-soft)',
            borderRadius: 'var(--rounded-md)',
            padding: '18px 14px',
            textAlign: 'center'
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)', marginBottom: 4 }}>
            {strings.corrections.emptyTitle}
          </div>
          <div className="caption-text">
            {strings.corrections.emptyBody}
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div style={{ fontSize: 12, color: 'var(--ink-muted)', padding: '14px 4px' }}>
          No rules match "{query.trim()}".
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', maxHeight: 280, overflowY: 'auto' }}>
          {filtered.map((rule) => (
            <div
              key={rule.id}
              data-rule-id={rule.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                padding: '9px 4px',
                borderBottom: '1px solid var(--hairline-soft)',
                opacity: disabled ? 0.55 : 1
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 500,
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: 'var(--surface-2)',
                    color: 'var(--ink-muted)',
                    textTransform: 'capitalize',
                    flexShrink: 0
                  }}
                >
                  {rule.scope}
                </span>
                <span
                  style={{
                    fontSize: 13,
                    fontWeight: 500,
                    color: 'var(--ink)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {rule.matcher}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                <span className="tnum" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  {rule.hits} hits
                </span>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    void onUpdateVerdict(
                      rule.id,
                      rule.verdict === 'on-goal'
                        ? 'drift'
                        : rule.verdict === 'drift'
                        ? 'meeting'
                        : 'on-goal'
                    )
                  }
                  style={{
                    padding: '4px 12px',
                    borderRadius: 'var(--rounded-pill)',
                    fontSize: 12,
                    fontWeight: 500,
                    cursor: disabled ? 'default' : 'pointer',
                    background:
                      rule.verdict === 'on-goal'
                        ? 'rgba(34, 197, 94, 0.14)'
                        : rule.verdict === 'meeting'
                        ? 'rgba(56, 189, 248, 0.14)'
                        : 'var(--surface-2)',
                    color:
                      rule.verdict === 'on-goal'
                        ? 'var(--semantic-success)'
                        : rule.verdict === 'meeting'
                        ? '#38bdf8'
                        : 'var(--ink-muted)',
                    border: '1px solid var(--hairline-soft)'
                  }}
                >
                  {rule.verdict === 'on-goal'
                    ? strings.corrections.onGoalLabel
                    : rule.verdict === 'meeting'
                    ? 'Meeting'
                    : strings.corrections.driftLabel}
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => void onDeleteRule(rule.id)}
                  aria-label={`Delete rule ${rule.matcher}`}
                  className="btn-icon-circle"
                  style={{
                    width: 30,
                    height: 30,
                    color: '#fb7185',
                    cursor: disabled ? 'default' : 'pointer'
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default MyCorrectionsPanel;

import React, { useState } from 'react';
import { EyeOff, Plus, X } from 'lucide-react';
import denylistJson from '../../shared/learn/denylist.json';
import { OcrDenylistConfig } from '../../shared/learn/types';
import strings from '../../strings/blip-learns.en.json';

interface OcrDenylistPanelProps {
  config: OcrDenylistConfig;
  disabled: boolean;
  onChange: (next: OcrDenylistConfig) => void;
}

const GROUPS = [
  { id: 'messaging', label: 'Messaging', items: denylistJson.messaging },
  { id: 'email', label: 'Email', items: denylistJson.email },
  { id: 'hr_finance', label: 'HR & Finance', items: denylistJson.hr_finance }
] as const;

export const OcrDenylistPanel: React.FC<OcrDenylistPanelProps> = ({ config, disabled, onChange }) => {
  const [newEntry, setNewEntry] = useState('');

  const disabledSet = new Set((config.disabledDefaults || []).map((s) => s.toLowerCase()));
  const customApps = config.customApps || [];

  const toggleDefault = (item: string) => {
    const key = item.toLowerCase();
    const nextDisabled = disabledSet.has(key)
      ? (config.disabledDefaults || []).filter((d) => d.toLowerCase() !== key)
      : [...(config.disabledDefaults || []), key];
    onChange({ ...config, disabledDefaults: nextDisabled });
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newEntry
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .replace(/\/.*$/, '')
      .replace(/\.exe$/, '')
      .slice(0, 60);
    if (!cleaned) return;
    if (!customApps.includes(cleaned)) {
      onChange({ ...config, customApps: [...customApps, cleaned] });
    }
    setNewEntry('');
  };

  const removeCustom = (item: string) => {
    onChange({ ...config, customApps: customApps.filter((c) => c !== item) });
  };

  const allDefaultsDisabled = GROUPS.every((g) => g.items.every((item) => disabledSet.has(item.toLowerCase())));

  return (
    <div
      style={{
        marginTop: 14,
        paddingTop: 14,
        borderTop: '1px solid var(--hairline-soft)',
        opacity: disabled ? 0.55 : 1
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)', display: 'flex', alignItems: 'center', gap: 6 }}>
          <EyeOff size={14} color="#FF6B4A" /> {strings.denylist.title}
        </div>
        <span className="caption-text" style={{ fontSize: 12 }}>
          {customApps.length} custom
        </span>
      </div>
      <p className="caption-text" style={{ fontSize: 12, marginTop: 4, marginBottom: 10 }}>
        {strings.denylist.why}
      </p>

      <form onSubmit={handleAddCustom} style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
        <input
          id="learn-denylist-add-input"
          type="text"
          className="framer-input"
          disabled={disabled}
          value={newEntry}
          onChange={(e) => setNewEntry(e.target.value)}
          placeholder={strings.denylist.addPlaceholder}
          style={{ flex: 1, fontSize: 12, padding: '6px 10px' }}
        />
        <button
          type="submit"
          disabled={disabled || !newEntry.trim()}
          className="btn-secondary"
          style={{ padding: '6px 12px', fontSize: 12, flexShrink: 0 }}
        >
          <Plus size={13} /> Add
        </button>
      </form>

      {customApps.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
          {customApps.map((item) => (
            <span
              key={item}
              data-denylist-custom={item}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '3px 8px',
                borderRadius: 999,
                fontSize: 12,
                background: 'rgba(255, 107, 74, 0.14)',
                border: '1px solid rgba(255, 107, 74, 0.45)',
                color: 'var(--ink)'
              }}
            >
              {item}
              <button
                type="button"
                disabled={disabled}
                aria-label={`Remove ${item} from OCR denylist`}
                onClick={() => removeCustom(item)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--ink-muted)',
                  padding: 0,
                  cursor: disabled ? 'not-allowed' : 'pointer',
                  display: 'inline-flex'
                }}
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}

      {allDefaultsDisabled && customApps.length === 0 ? (
        <div className="caption-text" style={{ fontSize: 12, padding: '8px 0' }}>
          {strings.denylist.emptyState}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
          {GROUPS.map((group) => (
            <div
              key={group.id}
              style={{
                padding: '8px 10px',
                borderRadius: 8,
                border: '1px solid var(--hairline-soft)',
                background: '#050507'
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink)', marginBottom: 6 }}>
                {group.label}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {group.items.map((item) => {
                  const active = !disabledSet.has(item.toLowerCase());
                  return (
                    <button
                      type="button"
                      key={item}
                      disabled={disabled}
                      onClick={() => toggleDefault(item)}
                      aria-pressed={active}
                      style={{
                        padding: '2px 7px',
                        borderRadius: 6,
                        fontSize: 12,
                        border: active ? '1px solid #FF6B4A' : '1px solid var(--hairline-soft)',
                        background: active ? '#1A1A22' : 'transparent',
                        color: active ? 'var(--ink)' : 'var(--ink-muted)',
                        cursor: disabled ? 'not-allowed' : 'pointer',
                        textDecoration: active ? 'none' : 'line-through'
                      }}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default OcrDenylistPanel;

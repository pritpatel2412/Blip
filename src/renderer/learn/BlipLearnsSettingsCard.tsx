import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { LearnSettingsState, LearnToggles, OcrDenylistConfig, UserRule, UserRuleVerdict } from '../../shared/learn/types';
import strings from '../../strings/blip-learns.en.json';
import { MyCorrectionsPanel } from './MyCorrectionsPanel';
import { OcrDenylistPanel } from './OcrDenylistPanel';

export const BlipLearnsSettingsCard: React.FC = () => {
  const [learnSettings, setLearnSettings] = useState<LearnSettingsState | null>(null);
  const [rules, setRules] = useState<UserRule[]>([]);

  const reloadAll = async () => {
    const [s, r] = await Promise.all([
      window.electronAPI.getLearnSettings(),
      window.electronAPI.getUserRules()
    ]);
    if (s) setLearnSettings(s);
    if (r?.rules) setRules(r.rules);
  };

  useEffect(() => {
    void reloadAll();
    const unsub = window.electronAPI.onLearnSettingsChange?.((s) => {
      setLearnSettings(s);
    });
    return () => {
      if (unsub) unsub();
    };
  }, []);

  if (!learnSettings) {
    return (
      <div className="framer-card" style={{ padding: 24 }}>
        <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>Loading preferences...</div>
      </div>
    );
  }

  const updateMaster = async (masterEnabled: boolean) => {
    const updated = await window.electronAPI.saveLearnSettings({ masterEnabled });
    setLearnSettings(updated);
  };

  const updateToggle = async (key: keyof LearnToggles, value: boolean) => {
    const updated = await window.electronAPI.saveLearnSettings({
      toggles: { ...learnSettings.toggles, [key]: value }
    });
    setLearnSettings(updated);
  };

  const handleUpdateVerdict = async (id: string, verdict: UserRuleVerdict) => {
    await window.electronAPI.updateUserRule({ id, verdict });
    await reloadAll();
  };

  const handleDeleteRule = async (id: string) => {
    await window.electronAPI.deleteUserRule(id);
    await reloadAll();
  };

  const updateIdleThresholdSec = async (rawVal: number) => {
    const clamped = Math.max(30, Math.min(1800, Math.round(rawVal || 180)));
    const updated = await window.electronAPI.saveLearnSettings({ idleThresholdSec: clamped });
    setLearnSettings(updated);
  };

  const updateDenylist = async (ocrDenylist: OcrDenylistConfig) => {
    const updated = await window.electronAPI.saveLearnSettings({ ocrDenylist });
    setLearnSettings(updated);
  };

  const toggleRows: Array<{
    key: 'userRules' | 'nudgeFeedback' | 'idleGuard' | 'smoothing' | 'teachMe' | 'ocrDenylist';
    info: { label: string; why: string };
  }> = [
    { key: 'userRules', info: strings.toggles.userRules },
    { key: 'nudgeFeedback', info: strings.toggles.nudgeFeedback },
    { key: 'idleGuard', info: strings.toggles.idleGuard },
    { key: 'smoothing', info: strings.toggles.smoothing },
    { key: 'teachMe', info: strings.toggles.teachMe },
    { key: 'ocrDenylist', info: strings.toggles.ocrDenylist }
  ];

  return (
    <div className="framer-card" style={{ padding: 24 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 6 }}>
        <h3 className="headline-sm" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Sparkles size={16} /> {strings.sectionTitle}
        </h3>
        <span className="caption-text tnum">
          {strings.feedback.fairLabel}: {learnSettings.nudgeFeedback.fair} · {strings.feedback.notFairLabel}:{' '}
          {learnSettings.nudgeFeedback.notFair}
        </span>
      </div>
      <p className="caption-text" style={{ marginBottom: 16 }}>
        {strings.sectionSubtitle}
      </p>

      {/* Master Switch (matches Privacy section style) */}
      <label
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '12px 14px',
          background: 'var(--canvas)',
          border: '1px solid var(--hairline-soft)',
          borderRadius: 'var(--rounded-md)',
          cursor: 'pointer',
          marginBottom: 12
        }}
      >
        <div>
          <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--ink)' }}>
            {strings.masterToggleLabel}
          </div>
          <div className="caption-text" style={{ marginTop: 2 }}>
            {strings.masterToggleHint}
          </div>
        </div>
        <input
          type="checkbox"
          checked={learnSettings.masterEnabled}
          onChange={(e) => void updateMaster(e.target.checked)}
          style={{ width: 18, height: 18, accentColor: 'var(--accent-blue)', flexShrink: 0 }}
        />
      </label>

      {/* Feature Toggles */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {toggleRows.map(({ key, info }) => (
          <label
            key={key}
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: 12,
              padding: '12px 14px',
              borderRadius: 'var(--rounded-md)',
              border: '1px solid var(--hairline-soft)',
              background: 'var(--canvas)',
              opacity: learnSettings.masterEnabled ? 1 : 0.55,
              cursor: learnSettings.masterEnabled ? 'pointer' : 'not-allowed'
            }}
          >
            <div>
              <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)' }}>{info.label}</div>
              <div className="caption-text" style={{ marginTop: 3 }}>{info.why}</div>
            </div>
            <input
              type="checkbox"
              disabled={!learnSettings.masterEnabled}
              checked={learnSettings.toggles[key]}
              onChange={(e) => void updateToggle(key, e.target.checked)}
              style={{ width: 16, height: 16, marginTop: 2, accentColor: 'var(--accent-blue)', flexShrink: 0 }}
            />
          </label>
        ))}
      </div>

      {/* Idle Freeze Threshold Control */}
      <div
        style={{
          marginTop: 12,
          padding: '12px 14px',
          borderRadius: 'var(--rounded-md)',
          border: '1px solid var(--hairline-soft)',
          background: 'var(--canvas)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          opacity: learnSettings.masterEnabled && learnSettings.toggles.idleGuard ? 1 : 0.55
        }}
      >
        <label
          htmlFor="learn-idle-threshold-input"
          style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)' }}
        >
          {strings.idle.idleThresholdLabel}
        </label>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input
            id="learn-idle-threshold-input"
            type="number"
            min={30}
            max={1800}
            step={30}
            disabled={!learnSettings.masterEnabled || !learnSettings.toggles.idleGuard}
            value={learnSettings.idleThresholdSec}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v)) {
                setLearnSettings({ ...learnSettings, idleThresholdSec: v });
              }
            }}
            onBlur={(e) => void updateIdleThresholdSec(Number(e.target.value))}
            className="framer-input"
            style={{ width: 92, padding: '6px 10px', fontSize: 13 }}
          />
          <span className="caption-text">s</span>
        </div>
      </div>

      {/* My Corrections List */}
      <MyCorrectionsPanel
        rules={rules}
        disabled={!learnSettings.masterEnabled || !learnSettings.toggles.userRules}
        onUpdateVerdict={handleUpdateVerdict}
        onDeleteRule={handleDeleteRule}
      />

      {/* Capture & OCR Denylist */}
      <OcrDenylistPanel
        config={learnSettings.ocrDenylist}
        disabled={!learnSettings.masterEnabled || !learnSettings.toggles.ocrDenylist}
        onChange={(next) => void updateDenylist(next)}
      />
    </div>
  );
};

export default BlipLearnsSettingsCard;

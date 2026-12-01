import React, { useEffect, useState } from 'react';
import { AppSettings, DailyUsageStat, LastPayloadInspection, LLMProviderName } from '../shared/types';
import { PET_CATALOG } from '../shared/pets';

interface SettingsProps {
  onClose: () => void;
}

const PROVIDER_PRESETS: Array<{ label: string; order: LLMProviderName[] }> = [
  { label: 'Groq → Gemini → Offline Rules (Default)', order: ['groq', 'gemini', 'null'] },
  { label: 'Groq → Offline Rules Only', order: ['groq', 'null'] },
  { label: 'Gemini → Groq → Offline Rules', order: ['gemini', 'groq', 'null'] },
  { label: 'Offline Rules & Templates Only (No Cloud)', order: ['null'] }
];

export const SettingsView: React.FC<SettingsProps> = ({ onClose }) => {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [groqKeyInput, setGroqKeyInput] = useState('');
  const [geminiKeyInput, setGeminiKeyInput] = useState('');
  const [hasGroqKey, setHasGroqKey] = useState(false);
  const [hasGeminiKey, setHasGeminiKey] = useState(false);
  const [keyTestResult, setKeyTestResult] = useState<{ loading: boolean; message?: string; success?: boolean }>({
    loading: false
  });
  const [geminiTestResult, setGeminiTestResult] = useState<{ loading: boolean; message?: string; success?: boolean }>({
    loading: false
  });
  const [dailyUsage, setDailyUsage] = useState<DailyUsageStat[]>([]);
  const [lastPayload, setLastPayload] = useState<LastPayloadInspection | null>(null);
  const [showPayloadModal, setShowPayloadModal] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [rulesNotice, setRulesNotice] = useState('');

  const refreshStats = () => {
    window.electronAPI.hasApiKey('groq').then(setHasGroqKey);
    window.electronAPI.hasApiKey('gemini').then(setHasGeminiKey);
    window.electronAPI.getDailyUsage().then(setDailyUsage);
  };

  useEffect(() => {
    window.electronAPI.getSettings().then(setSettings);
    refreshStats();
  }, []);

  const handleSave = async (partial: Partial<AppSettings>) => {
    if (!settings) return;
    const updated = await window.electronAPI.saveSettings(partial);
    setSettings(updated);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleTestKey = async (provider: 'groq' | 'gemini', keyVal: string) => {
    if (!keyVal.trim()) return;
    const setRes = provider === 'groq' ? setKeyTestResult : setGeminiTestResult;
    setRes({ loading: true });
    try {
      const res = await window.electronAPI.testApiKey(provider, keyVal.trim());
      setRes({ loading: false, success: res.success, message: res.message });
      if (res.success) {
        await window.electronAPI.setApiKey(provider, keyVal.trim());
        if (provider === 'groq') {
          setHasGroqKey(true);
          setGroqKeyInput('');
        } else {
          setHasGeminiKey(true);
          setGeminiKeyInput('');
        }
      }
    } catch (err: any) {
      setRes({ loading: false, success: false, message: err.message || 'Key test failed' });
    }
  };

  const handleClearKey = async (provider: 'groq' | 'gemini') => {
    await window.electronAPI.setApiKey(provider, '');
    refreshStats();
  };

  const handleViewLastPayload = async () => {
    const payload = await window.electronAPI.getLastPayload();
    setLastPayload(payload);
    setShowPayloadModal(true);
  };

  const handleOpenRules = async () => {
    const path = await window.electronAPI.openRulesFile();
    if (path) setRulesNotice(`Opened ${path}`);
  };

  const handleReloadRules = async () => {
    const count = await window.electronAPI.reloadRulesFile();
    setRulesNotice(`Reloaded ${count} classification rule groups.`);
    setTimeout(() => setRulesNotice(''), 3000);
  };

  const handleWipeData = async () => {
    if (
      window.confirm(
        'Are you sure you want to permanently delete ALL activity segments, goals, summaries, cache, usage stats, and saved keys?'
      )
    ) {
      await window.electronAPI.wipeAllData();
      refreshStats();
      alert('All local user data has been permanently wiped.');
    }
  };

  if (!settings) return null;

  const currentOrderKey = JSON.stringify(settings.providerOrder || ['groq', 'gemini', 'null']);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100vw',
        height: '100vh',
        background: '#0f172a',
        color: '#f8fafc',
        overflowY: 'auto',
        padding: 32
      }}
    >
      <div style={{ maxWidth: 740, margin: '0 auto', width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <div>
            <h2 style={{ fontSize: 22, fontWeight: 800 }}>PET Settings & Privacy Controls</h2>
            <p style={{ fontSize: 12, color: '#94a3b8' }}>Configure capture rules, Groq AI, privacy, and pet companion</p>
          </div>
          <button
            onClick={onClose}
            style={{
              background: '#334155',
              color: 'white',
              border: 'none',
              padding: '8px 16px',
              borderRadius: 8,
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: 12
            }}
          >
            ✕ Back to Dashboard
          </button>
        </div>

        {savedNotice && (
          <div
            style={{
              background: 'rgba(16, 185, 129, 0.2)',
              border: '1px solid #10b981',
              color: '#34d399',
              padding: '8px 14px',
              borderRadius: 8,
              fontSize: 12,
              marginBottom: 16
            }}
          >
            ✓ Settings saved
          </div>
        )}

        {/* SECTION 1: PRIVACY CONTROLS */}
        <div style={cardStyle}>
          <h3 style={{ fontSize: 15, fontWeight: 700, color: '#38bdf8', marginBottom: 12 }}>
            🛡️ Privacy & Capture Shield
          </h3>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13 }}>Titles Only Mode</div>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>
                  Sends only app name and window title to AI. OCR text is completely disabled and never sent.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.titlesOnlyMode}
                onChange={(e) => handleSave({ titlesOnlyMode: e.target.checked })}
                style={{ width: 20, height: 20, accentColor: '#38bdf8' }}
              />
            </label>

            <div>
              <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>Blocklist Keywords</div>
              <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 8 }}>
                Matching windows are ignored completely (no screenshot, no OCR, no DB log).
              </div>
              <textarea
                rows={3}
                value={settings.blocklist.join(', ')}
                onChange={(e) =>
                  handleSave({
                    blocklist: e.target.value
                      .split(',')
                      .map((s) => s.trim().toLowerCase())
                      .filter(Boolean)
                  })
                }
                style={{
                  width: '100%',
                  background: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: 8,
                  padding: 10,
                  color: 'white',
                  fontSize: 12,
                  fontFamily: 'monospace'
                }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button onClick={handleOpenRules} style={smallBtnStyle}>
                📝 Edit Classification rules.json
              </button>
              <button onClick={handleReloadRules} style={smallBtnStyle}>
                ↻ Reload Rules
              </button>
              {rulesNotice && <span style={{ fontSize: 11, color: '#34d399' }}>{rulesNotice}</span>}
            </div>
          </div>
        </div>

        {/* SECTION 2: AI PROVIDER, KEYS & USAGE */}
        <div style={{ ...cardStyle, marginTop: 18 }}>
          <h3 style={{ fontSize: 15, fontWeight: 700, color: '#10b981', marginBottom: 12 }}>
            🤖 AI Provider Chain & Credentials
          </h3>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Provider Priority Order */}
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#94a3b8', marginBottom: 4 }}>
                Provider Fallback Order:
              </label>
              <select
                value={
                  PROVIDER_PRESETS.some((p) => JSON.stringify(p.order) === currentOrderKey)
                    ? currentOrderKey
                    : JSON.stringify(PROVIDER_PRESETS[0].order)
                }
                onChange={(e) => handleSave({ providerOrder: JSON.parse(e.target.value) })}
                style={selectStyle}
              >
                {PROVIDER_PRESETS.map((p) => (
                  <option key={p.label} value={JSON.stringify(p.order)}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            {/* 3-Step Groq Link */}
            <div style={{ background: '#0f172a', padding: 10, borderRadius: 8, fontSize: 11, color: '#94a3b8' }}>
              Get a free Groq key in 3 steps: 1) Visit{' '}
              <a
                href="https://console.groq.com/keys"
                onClick={(e) => {
                  e.preventDefault();
                  window.electronAPI.openExternal('https://console.groq.com/keys');
                }}
                style={{ color: '#38bdf8', textDecoration: 'underline', cursor: 'pointer' }}
              >
                console.groq.com/keys
              </a>{' '}
              → 2) Click <strong>Create API Key</strong> → 3) Paste & Test below (encrypted via Electron safeStorage).
            </div>

            {/* Groq Key */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <span style={{ fontWeight: 600, fontSize: 13 }}>Groq API Key:</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 11, color: hasGroqKey ? '#34d399' : '#f87171' }}>
                    {hasGroqKey ? '● Encrypted with safeStorage' : '○ Not configured'}
                  </span>
                  {hasGroqKey && (
                    <button onClick={() => handleClearKey('groq')} style={clearLinkStyle}>
                      Remove
                    </button>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 10 }}>
                <input
                  type="password"
                  placeholder={hasGroqKey ? '••••••••••••••••••••••••' : 'gsk_...'}
                  value={groqKeyInput}
                  onChange={(e) => setGroqKeyInput(e.target.value)}
                  style={inputStyle}
                />
                <button
                  type="button"
                  onClick={() => handleTestKey('groq', groqKeyInput)}
                  disabled={keyTestResult.loading || !groqKeyInput.trim()}
                  style={testBtnStyle(keyTestResult.loading)}
                >
                  {keyTestResult.loading ? 'Testing...' : 'Test key'}
                </button>
              </div>
              {keyTestResult.message && (
                <div style={{ marginTop: 6, fontSize: 12, color: keyTestResult.success ? '#34d399' : '#f87171' }}>
                  {keyTestResult.message}
                </div>
              )}
            </div>

            {/* Optional Gemini Key */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <span style={{ fontWeight: 600, fontSize: 13 }}>Optional Gemini API Key (Fallback):</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 11, color: hasGeminiKey ? '#34d399' : '#64748b' }}>
                    {hasGeminiKey ? '● Encrypted with safeStorage' : '○ Optional'}
                  </span>
                  {hasGeminiKey && (
                    <button onClick={() => handleClearKey('gemini')} style={clearLinkStyle}>
                      Remove
                    </button>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 10 }}>
                <input
                  type="password"
                  placeholder={hasGeminiKey ? '••••••••••••••••••••••••' : 'AIza...'}
                  value={geminiKeyInput}
                  onChange={(e) => setGeminiKeyInput(e.target.value)}
                  style={inputStyle}
                />
                <button
                  type="button"
                  onClick={() => handleTestKey('gemini', geminiKeyInput)}
                  disabled={geminiTestResult.loading || !geminiKeyInput.trim()}
                  style={testBtnStyle(geminiTestResult.loading)}
                >
                  {geminiTestResult.loading ? 'Testing...' : 'Test key'}
                </button>
              </div>
              {geminiTestResult.message && (
                <div style={{ marginTop: 6, fontSize: 12, color: geminiTestResult.success ? '#34d399' : '#f87171' }}>
                  {geminiTestResult.message}
                </div>
              )}
            </div>

            {/* Model IDs */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#94a3b8', marginBottom: 4 }}>
                  Classification Model ID:
                </label>
                <input
                  type="text"
                  value={settings.classifyModel}
                  onChange={(e) => handleSave({ classifyModel: e.target.value })}
                  style={selectStyle}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#94a3b8', marginBottom: 4 }}>
                  Summary Model ID:
                </label>
                <input
                  type="text"
                  value={settings.summaryModel}
                  onChange={(e) => handleSave({ summaryModel: e.target.value })}
                  style={selectStyle}
                />
              </div>
            </div>

            {/* Daily Local Usage Counter */}
            <div style={{ background: '#0f172a', padding: '10px 14px', borderRadius: 8, fontSize: 12 }}>
              <div style={{ fontWeight: 700, color: '#cbd5e1', marginBottom: 4 }}>Today's Local API Usage</div>
              {dailyUsage.length === 0 ? (
                <span style={{ color: '#64748b' }}>0 requests today</span>
              ) : (
                <div style={{ display: 'flex', gap: 16 }}>
                  {dailyUsage.map((u) => (
                    <span key={u.provider} style={{ color: '#38bdf8' }}>
                      {u.provider}: <strong>{u.request_count}</strong> reqs / <strong>{u.token_count}</strong> tokens
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* SECTION 3: PET, TIMING, HOTKEYS & SYSTEM */}
        <div style={{ ...cardStyle, marginTop: 18 }}>
          <h3 style={{ fontSize: 15, fontWeight: 700, color: '#f59e0b', marginBottom: 12 }}>
            ⏱️ Pet, Intervals, Nudges & System
          </h3>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            <div>
              <label style={labelStyle}>Pet Character:</label>
              <select
                value={settings.petId}
                onChange={(e) => handleSave({ petId: e.target.value })}
                style={selectStyle}
              >
                {PET_CATALOG.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={labelStyle}>Pet Name:</label>
              <input
                type="text"
                value={settings.petName}
                onChange={(e) => handleSave({ petName: e.target.value })}
                style={selectStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Active Tick Interval:</label>
              <select
                value={settings.captureIntervalSec}
                onChange={(e) => handleSave({ captureIntervalSec: Number(e.target.value) })}
                style={selectStyle}
              >
                <option value={5}>5 seconds (Standard)</option>
                <option value={10}>10 seconds</option>
                <option value={15}>15 seconds (Low CPU)</option>
              </select>
            </div>

            <div>
              <label style={labelStyle}>System Idle Threshold:</label>
              <select
                value={settings.idleThresholdSec}
                onChange={(e) => handleSave({ idleThresholdSec: Number(e.target.value) })}
                style={selectStyle}
              >
                <option value={60}>60 seconds</option>
                <option value={120}>2 minutes</option>
                <option value={300}>5 minutes</option>
              </select>
            </div>

            <div>
              <label style={labelStyle}>Drift Threshold (Off-goal):</label>
              <select
                value={settings.driftThresholdMin}
                onChange={(e) => handleSave({ driftThresholdMin: Number(e.target.value) })}
                style={selectStyle}
              >
                <option value={5}>5 minutes</option>
                <option value={10}>10 minutes (Default)</option>
                <option value={15}>15 minutes</option>
                <option value={20}>20 minutes</option>
              </select>
            </div>

            <div>
              <label style={labelStyle}>Nudge Cooldown:</label>
              <select
                value={settings.nudgeMinIntervalMin}
                onChange={(e) => handleSave({ nudgeMinIntervalMin: Number(e.target.value) })}
                style={selectStyle}
              >
                <option value={20}>Max 1 per 20 minutes</option>
                <option value={30}>Max 1 per 30 minutes</option>
                <option value={60}>Max 1 per hour</option>
              </select>
            </div>

            <div>
              <label style={labelStyle}>Max Nudges Per Day:</label>
              <select
                value={settings.maxNudgesPerDay}
                onChange={(e) => handleSave({ maxNudgesPerDay: Number(e.target.value) })}
                style={selectStyle}
              >
                <option value={3}>3 per day</option>
                <option value={6}>6 per day (Default)</option>
                <option value={10}>10 per day</option>
              </select>
            </div>

            <div>
              <label style={labelStyle}>Nightly Summary Time:</label>
              <input
                type="time"
                value={settings.summaryTime}
                onChange={(e) => handleSave({ summaryTime: e.target.value })}
                style={{ ...selectStyle, padding: '7px 10px' }}
              />
            </div>

            <div>
              <label style={labelStyle}>Pause Hotkey:</label>
              <input
                type="text"
                value={settings.pauseHotkey}
                onChange={(e) => handleSave({ pauseHotkey: e.target.value })}
                style={selectStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Language:</label>
              <select
                value={settings.language}
                onChange={(e) => handleSave({ language: e.target.value })}
                style={selectStyle}
              >
                <option value="en">English</option>
                <option value="hi">Hindi</option>
                <option value="es">Spanish</option>
                <option value="fr">French</option>
                <option value="de">German</option>
                <option value="ja">Japanese</option>
              </select>
            </div>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 14, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={settings.launchAtLogin}
              onChange={(e) => handleSave({ launchAtLogin: e.target.checked })}
              style={{ width: 18, height: 18, accentColor: '#38bdf8' }}
            />
            <span style={{ fontSize: 13, fontWeight: 600 }}>Launch PET automatically at Windows login</span>
          </label>
        </div>

        {/* SECTION 4: AUDIT & WIPE */}
        <div style={{ ...cardStyle, marginTop: 18 }}>
          <h3 style={{ fontSize: 15, fontWeight: 700, color: '#a78bfa', marginBottom: 12 }}>
            🔍 Audit & Data Maintenance
          </h3>

          <div style={{ display: 'flex', gap: 12 }}>
            <button onClick={handleViewLastPayload} style={smallBtnStyle}>
              👁 View last payload sent to LLM
            </button>

            <button
              onClick={handleWipeData}
              style={{
                background: '#dc2626',
                color: 'white',
                border: 'none',
                padding: '10px 16px',
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              🗑 Delete all my data
            </button>
          </div>
        </div>
      </div>

      {/* View Last Payload Modal */}
      {showPayloadModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            zIndex: 100
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 700,
              maxHeight: '85vh',
              background: '#1e293b',
              borderRadius: 14,
              border: '1px solid #334155',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden'
            }}
          >
            <div
              style={{
                padding: '14px 20px',
                background: '#0f172a',
                borderBottom: '1px solid #334155',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <h4 style={{ fontWeight: 700, fontSize: 14 }}>Last LLM Outbound Payload Audit</h4>
              <button
                onClick={() => setShowPayloadModal(false)}
                style={{ background: 'transparent', border: 'none', color: '#94a3b8', fontSize: 16, cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <div style={{ padding: 20, overflowY: 'auto', flex: 1 }}>
              {lastPayload ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ fontSize: 12, color: '#94a3b8' }}>
                    Type: <strong>{lastPayload.type}</strong> | Provider: <strong>{lastPayload.provider}</strong> |
                    Model: <strong>{lastPayload.model}</strong> | Time:{' '}
                    <strong>{new Date(lastPayload.timestamp).toLocaleTimeString()}</strong>
                  </div>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Messages Sent (Redacted):</div>
                    <pre
                      style={{
                        background: '#0f172a',
                        padding: 12,
                        borderRadius: 8,
                        fontSize: 11,
                        lineHeight: 1.4,
                        overflowX: 'auto',
                        whiteSpace: 'pre-wrap',
                        color: '#38bdf8'
                      }}
                    >
                      {JSON.stringify(lastPayload.messages, null, 2)}
                    </pre>
                  </div>
                  {lastPayload.responseSnippet && (
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Response Snippet:</div>
                      <pre
                        style={{
                          background: '#0f172a',
                          padding: 12,
                          borderRadius: 8,
                          fontSize: 11,
                          lineHeight: 1.4,
                          overflowX: 'auto',
                          whiteSpace: 'pre-wrap',
                          color: '#34d399'
                        }}
                      >
                        {lastPayload.responseSnippet}
                      </pre>
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ textAlign: 'center', color: '#64748b', padding: '40px 0', fontSize: 13 }}>
                  No outbound LLM calls have been made yet in this session.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const cardStyle: React.CSSProperties = {
  background: '#1e293b',
  borderRadius: 12,
  padding: 20,
  border: '1px solid #334155'
};

const selectStyle: React.CSSProperties = {
  width: '100%',
  background: '#0f172a',
  border: '1px solid #334155',
  borderRadius: 8,
  padding: '8px 12px',
  color: 'white',
  fontSize: 12
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: 12,
  fontWeight: 600,
  color: '#94a3b8',
  marginBottom: 4
};

const inputStyle: React.CSSProperties = {
  flex: 1,
  background: '#0f172a',
  border: '1px solid #334155',
  borderRadius: 8,
  padding: '8px 12px',
  color: 'white',
  fontSize: 13
};

const smallBtnStyle: React.CSSProperties = {
  background: '#334155',
  color: '#f8fafc',
  border: 'none',
  padding: '10px 14px',
  borderRadius: 8,
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer'
};

const clearLinkStyle: React.CSSProperties = {
  background: 'transparent',
  border: 'none',
  color: '#f87171',
  fontSize: 11,
  cursor: 'pointer',
  textDecoration: 'underline'
};

const testBtnStyle = (loading: boolean): React.CSSProperties => ({
  background: loading ? '#64748b' : '#10b981',
  color: 'white',
  border: 'none',
  borderRadius: 8,
  padding: '0 16px',
  fontWeight: 700,
  fontSize: 12,
  cursor: loading ? 'not-allowed' : 'pointer'
});

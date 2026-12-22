import React, { Suspense, lazy, useEffect, useState } from 'react';
import { ArrowLeft, Shield, Cpu, Clock, Eye, Trash2, Check, FileText, RefreshCw, Download, Bug, Copy, FolderOpen, Mail } from 'lucide-react';
import { AppInfo, AppSettings, DailyUsageStat, DiagnosticReport, LastPayloadInspection, LLMProviderName, UpdateStatus } from '../shared/types';
import { PET_CATALOG } from '../shared/pets';
import { parseBlocklistText } from '../shared/blocklist';
import ybStrings from '../strings/year-in-blips.en.json';

const BlipLearnsSettingsCard = lazy(() =>
  import('./learn/BlipLearnsSettingsCard').then((m) => ({ default: m.BlipLearnsSettingsCard }))
);

interface SettingsProps {
  onClose: () => void;
  initialOpenDiagnostics?: boolean;
}

const PROVIDER_PRESETS: Array<{ label: string; order: LLMProviderName[] }> = [
  { label: 'Groq → Gemini → Offline Rules (Default)', order: ['groq', 'gemini', 'null'] },
  { label: 'Groq → Offline Rules Only', order: ['groq', 'null'] },
  { label: 'Gemini → Groq → Offline Rules', order: ['gemini', 'groq', 'null'] },
  { label: 'Offline Rules & Templates Only (No Cloud)', order: ['null'] }
];

export const SettingsView: React.FC<SettingsProps> = ({ onClose, initialOpenDiagnostics = false }) => {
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
  const [showWipeModal, setShowWipeModal] = useState(false);
  const [isWiping, setIsWiping] = useState(false);
  const [showBugModal, setShowBugModal] = useState(false);
  const [diagnostics, setDiagnostics] = useState<DiagnosticReport | null>(null);
  const [bugSummary, setBugSummary] = useState('');
  const [statusToast, setStatusToast] = useState<{ text: string; tone?: 'success' | 'info' | 'error' } | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [rulesNotice, setRulesNotice] = useState('');
  const [blocklistText, setBlocklistText] = useState<string | null>(null);
  const blocklistTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingBlocklistRef = React.useRef<string | null>(null);
  const [appInfo, setAppInfo] = useState<AppInfo>({
    name: 'Blip',
    version: '1.0.0',
    tagline: 'Blip. Your tiny workday buddy.'
  });
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus | null>(null);
  const [devClickCount, setDevClickCount] = useState(0);
  const [devUnlocked, setDevUnlocked] = useState(false);
  const [demoActive, setDemoActive] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);

  const refreshStats = () => {
    window.electronAPI.hasApiKey('groq').then(setHasGroqKey);
    window.electronAPI.hasApiKey('gemini').then(setHasGeminiKey);
    window.electronAPI.getDailyUsage().then(setDailyUsage);
  };

  useEffect(() => {
    window.electronAPI.getSettings().then((s) => {
      setSettings(s);
      if (s) setBlocklistText(s.blocklist.join(', '));
    });
    window.electronAPI.getAppInfo?.().then((info) => {
      if (info) setAppInfo(info);
    });
    window.electronAPI.getUpdateStatus?.().then((s) => {
      if (s) setUpdateStatus(s);
    });
    const unsubUpdate = window.electronAPI.onUpdateStatusChange?.((s) => {
      setUpdateStatus(s);
    });
    window.electronAPI.getDemoStatus?.().then((ds) => {
      if (ds) {
        setDemoActive(ds.active);
        if (ds.active) setDevUnlocked(true);
      }
    });
    const unsubDemo = window.electronAPI.onDemoModeChange?.((ds) => {
      setDemoActive(ds.active);
      if (ds.active) setDevUnlocked(true);
    });
    refreshStats();
    return () => {
      if (unsubUpdate) unsubUpdate();
      if (unsubDemo) unsubDemo();
      if (blocklistTimerRef.current) {
        clearTimeout(blocklistTimerRef.current);
        blocklistTimerRef.current = null;
      }
      if (pendingBlocklistRef.current !== null) {
        const parsed = parseBlocklistText(pendingBlocklistRef.current);
        pendingBlocklistRef.current = null;
        void window.electronAPI.saveSettings({ blocklist: parsed });
      }
    };
  }, []);

  const handleSave = async (partial: Partial<AppSettings>) => {
    if (!settings) return;
    const updated = await window.electronAPI.saveSettings(partial);
    setSettings(updated);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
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
    const p = await window.electronAPI.openRulesFile();
    if (p) setRulesNotice(`Opened ${p}`);
  };

  const handleReloadRules = async () => {
    const count = await window.electronAPI.reloadRulesFile();
    setRulesNotice(`Reloaded ${count} rule groups.`);
    setTimeout(() => setRulesNotice(''), 3000);
  };

  const showToast = (text: string, tone: 'success' | 'info' | 'error' = 'success') => {
    setStatusToast({ text, tone });
    setTimeout(() => setStatusToast(null), 3200);
  };

  const handleOpenBugReport = async () => {
    const report = await window.electronAPI.getDiagnostics?.();
    if (report) setDiagnostics(report);
    setShowBugModal(true);
  };

  const handleCopyDiagnostics = async () => {
    if (!diagnostics) return;
    const text = [
      `Blip v${diagnostics.appVersion} Bug Report`,
      bugSummary.trim() ? `Summary: ${bugSummary.trim()}` : '',
      `OS: ${diagnostics.platform} (${diagnostics.arch})`,
      `Electron: ${diagnostics.electronVersion} | Node: ${diagnostics.nodeVersion}`,
      `Uptime: ${diagnostics.uptimeSec}s | Redactions: ${diagnostics.redactionCount}`,
      '',
      '--- Recent Redacted Log ---',
      diagnostics.redactedLogTail
    ].filter(Boolean).join('\n');
    await navigator.clipboard.writeText(text);
    showToast('Redacted diagnostic report copied to clipboard.', 'success');
  };

  const handleSendBugEmail = async () => {
    const res = await window.electronAPI.openBugReportEmail?.(bugSummary);
    if (res?.ok) {
      showToast(`Email draft opened for ${res.ownerEmail}`, 'success');
    } else {
      showToast('Could not open email client. Try Copy Report instead.', 'error');
    }
  };

  useEffect(() => {
    if (initialOpenDiagnostics) {
      void handleOpenBugReport();
    }
  }, [initialOpenDiagnostics]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowPayloadModal(false);
        setShowWipeModal(false);
        setShowBugModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleWipeData = () => {
    setShowWipeModal(true);
  };

  const confirmWipeData = async () => {
    setIsWiping(true);
    try {
      await window.electronAPI.wipeAllData();
      refreshStats();
      setShowWipeModal(false);
      showToast('All local user data has been permanently wiped.', 'success');
    } finally {
      setIsWiping(false);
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
        background: 'var(--canvas)',
        color: 'var(--ink)',
        overflow: 'hidden'
      }}
    >
      {/* Top Sticky Nav */}
      <header
        style={{
          height: 60,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 28px',
          borderBottom: '1px solid var(--hairline-soft)',
          flexShrink: 0
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button onClick={onClose} className="btn-secondary" style={{ padding: '7px 14px' }}>
            <ArrowLeft size={14} /> Dashboard
          </button>
          <span style={{ fontWeight: 600, fontSize: 14, letterSpacing: '-0.02em' }}>Settings & Privacy</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {statusToast && (
            <span
              style={{
                fontSize: 12,
                fontWeight: 500,
                padding: '5px 12px',
                borderRadius: 'var(--rounded-pill)',
                background:
                  statusToast.tone === 'error'
                    ? 'rgba(244, 63, 94, 0.14)'
                    : 'rgba(34, 197, 94, 0.14)',
                border:
                  statusToast.tone === 'error'
                    ? '1px solid rgba(244, 63, 94, 0.35)'
                    : '1px solid rgba(34, 197, 94, 0.35)',
                color: statusToast.tone === 'error' ? '#fb7185' : 'var(--semantic-success)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5
              }}
            >
              <Check size={13} /> {statusToast.text}
            </span>
          )}
          {savedNotice && !statusToast && (
            <span
              style={{
                fontSize: 12,
                fontWeight: 500,
                color: 'var(--semantic-success)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5
              }}
            >
              <Check size={14} /> Saved
            </span>
          )}
        </div>
      </header>

      <main style={{ flex: 1, overflowY: 'auto', padding: '28px 30px' }}>
        <div style={{ maxWidth: 780, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <img
              src="./assets/brand/blip-logo.png"
              alt="Blip"
              style={{ width: 38, height: 38, borderRadius: 10, flexShrink: 0 }}
            />
            <div>
              <h1 className="display-md" style={{ fontSize: 34 }}>
                Configure Blip
              </h1>
              <p className="caption-text" style={{ marginTop: 4 }}>
                Manage local privacy controls, Groq credentials, timing thresholds, and your desktop companion.
              </p>
            </div>
          </div>

          {/* SECTION 1: PRIVACY */}
          <div className="framer-card" style={{ padding: 24 }}>
            <h3 className="headline-sm" style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Shield size={16} /> Privacy & Capture Shield
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                  paddingBottom: 14,
                  borderBottom: '1px solid var(--hairline-soft)'
                }}
              >
                <div>
                  <div style={{ fontWeight: 500, fontSize: 14 }}>Titles Only Mode</div>
                  <div className="caption-text" style={{ marginTop: 2 }}>
                    Sends only app name and window title. OCR screen text is disabled and never sent.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.titlesOnlyMode}
                  onChange={(e) => handleSave({ titlesOnlyMode: e.target.checked })}
                  style={{ width: 18, height: 18, accentColor: 'var(--accent-blue)' }}
                />
              </label>

              <div>
                <div style={{ fontWeight: 500, fontSize: 14, marginBottom: 4 }}>Blocklist Keywords</div>
                <div className="caption-text" style={{ marginBottom: 8 }}>
                  Matching windows are ignored completely (no screenshot, no OCR, no DB log). Incognito / InPrivate
                  browser windows are also blocked automatically.
                </div>
                <textarea
                  rows={3}
                  className="framer-input"
                  value={blocklistText ?? settings.blocklist.join(', ')}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setBlocklistText(nextVal);
                    pendingBlocklistRef.current = nextVal;
                    if (blocklistTimerRef.current) clearTimeout(blocklistTimerRef.current);
                    blocklistTimerRef.current = setTimeout(() => {
                      blocklistTimerRef.current = null;
                      pendingBlocklistRef.current = null;
                      void handleSave({ blocklist: parseBlocklistText(nextVal) });
                    }, 150);
                  }}
                  onBlur={() => {
                    if (blocklistTimerRef.current) {
                      clearTimeout(blocklistTimerRef.current);
                      blocklistTimerRef.current = null;
                    }
                    if (pendingBlocklistRef.current !== null) {
                      const val = pendingBlocklistRef.current;
                      pendingBlocklistRef.current = null;
                      void handleSave({ blocklist: parseBlocklistText(val) });
                    }
                  }}
                  style={{ fontFamily: 'monospace', fontSize: 12 }}
                />
                <div className="caption-text" style={{ fontSize: 11, marginTop: 6 }}>
                  {settings.blocklist.length} active keywords · Separate with commas or newlines (saves automatically)
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button onClick={handleOpenRules} className="btn-secondary">
                  <FileText size={13} /> Edit rules.json
                </button>
                <button onClick={handleReloadRules} className="btn-secondary">
                  <RefreshCw size={13} /> Reload Rules
                </button>
                {rulesNotice && <span style={{ fontSize: 12, color: 'var(--semantic-success)' }}>{rulesNotice}</span>}
              </div>
            </div>
          </div>

          {/* SECTION 2: AI & CREDENTIALS */}
          <div className="framer-card" style={{ padding: 24 }}>
            <h3 className="headline-sm" style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Cpu size={16} /> AI Provider & Credentials
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <label className="caption-text" style={{ display: 'block', marginBottom: 6 }}>
                  Provider Fallback Order
                </label>
                <select
                  className="framer-input"
                  value={
                    PROVIDER_PRESETS.some((p) => JSON.stringify(p.order) === currentOrderKey)
                      ? currentOrderKey
                      : JSON.stringify(PROVIDER_PRESETS[0].order)
                  }
                  onChange={(e) => handleSave({ providerOrder: JSON.parse(e.target.value) })}
                >
                  {PROVIDER_PRESETS.map((p) => (
                    <option key={p.label} value={JSON.stringify(p.order)}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div
                style={{
                  background: 'var(--canvas)',
                  border: '1px solid var(--hairline-soft)',
                  padding: '12px 14px',
                  borderRadius: 'var(--rounded-md)',
                  fontSize: 12,
                  color: 'var(--ink-muted)',
                  lineHeight: 1.5
                }}
              >
                Free Groq key in 3 steps: 1) Open{' '}
                <a
                  href="https://console.groq.com/keys"
                  className="framer-link"
                  onClick={(e) => {
                    e.preventDefault();
                    window.electronAPI.openExternal('https://console.groq.com/keys');
                  }}
                >
                  console.groq.com/keys
                </a>{' '}
                → 2) Create API Key → 3) Paste & Test below (encrypted via Electron safeStorage).
              </div>

              {/* Groq Key */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontWeight: 500, fontSize: 13 }}>Groq API Key</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span
                      style={{
                        fontSize: 11,
                        color: hasGroqKey ? 'var(--semantic-success)' : 'var(--ink-muted)'
                      }}
                    >
                      {hasGroqKey ? '● Encrypted with safeStorage' : '○ Not configured'}
                    </span>
                    {hasGroqKey && (
                      <button
                        onClick={() => handleClearKey('groq')}
                        className="framer-link"
                        style={{ background: 'none', border: 'none', fontSize: 11, color: '#fb7185' }}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  <input
                    type="password"
                    className="framer-input"
                    placeholder={hasGroqKey ? '••••••••••••••••••••••••' : 'gsk_...'}
                    value={groqKeyInput}
                    onChange={(e) => setGroqKeyInput(e.target.value)}
                    style={{ flex: 1 }}
                  />
                  <button
                    type="button"
                    onClick={() => handleTestKey('groq', groqKeyInput)}
                    disabled={keyTestResult.loading || !groqKeyInput.trim()}
                    className="btn-primary"
                    style={{ flexShrink: 0 }}
                  >
                    {keyTestResult.loading ? 'Testing...' : 'Test key'}
                  </button>
                </div>
                {keyTestResult.message && (
                  <div
                    style={{
                      marginTop: 6,
                      fontSize: 12,
                      color: keyTestResult.success ? 'var(--semantic-success)' : '#fb7185'
                    }}
                  >
                    {keyTestResult.message}
                  </div>
                )}
              </div>

              {/* Gemini Optional Key */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontWeight: 500, fontSize: 13 }}>Optional Gemini API Key</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span
                      style={{
                        fontSize: 11,
                        color: hasGeminiKey ? 'var(--semantic-success)' : 'var(--ink-muted)'
                      }}
                    >
                      {hasGeminiKey ? '● Encrypted with safeStorage' : '○ Optional fallback'}
                    </span>
                    {hasGeminiKey && (
                      <button
                        onClick={() => handleClearKey('gemini')}
                        className="framer-link"
                        style={{ background: 'none', border: 'none', fontSize: 11, color: '#fb7185' }}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  <input
                    type="password"
                    className="framer-input"
                    placeholder={hasGeminiKey ? '••••••••••••••••••••••••' : 'AIza...'}
                    value={geminiKeyInput}
                    onChange={(e) => setGeminiKeyInput(e.target.value)}
                    style={{ flex: 1 }}
                  />
                  <button
                    type="button"
                    onClick={() => handleTestKey('gemini', geminiKeyInput)}
                    disabled={geminiTestResult.loading || !geminiKeyInput.trim()}
                    className="btn-secondary"
                    style={{ flexShrink: 0 }}
                  >
                    {geminiTestResult.loading ? 'Testing...' : 'Test key'}
                  </button>
                </div>
                {geminiTestResult.message && (
                  <div
                    style={{
                      marginTop: 6,
                      fontSize: 12,
                      color: geminiTestResult.success ? 'var(--semantic-success)' : '#fb7185'
                    }}
                  >
                    {geminiTestResult.message}
                  </div>
                )}
              </div>

              {/* Models */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                <div>
                  <label className="caption-text" style={{ display: 'block', marginBottom: 6 }}>
                    Classification Model ID
                  </label>
                  <input
                    type="text"
                    className="framer-input"
                    value={settings.classifyModel}
                    onChange={(e) => handleSave({ classifyModel: e.target.value })}
                  />
                </div>
                <div>
                  <label className="caption-text" style={{ display: 'block', marginBottom: 6 }}>
                    Summary Model ID
                  </label>
                  <input
                    type="text"
                    className="framer-input"
                    value={settings.summaryModel}
                    onChange={(e) => handleSave({ summaryModel: e.target.value })}
                  />
                </div>
              </div>

              {/* Daily Usage */}
              <div
                style={{
                  background: 'var(--canvas)',
                  border: '1px solid var(--hairline-soft)',
                  padding: '10px 14px',
                  borderRadius: 'var(--rounded-md)',
                  fontSize: 12
                }}
              >
                <span className="caption-text">Today’s API Usage: </span>
                {dailyUsage.length === 0 ? (
                  <span className="tnum" style={{ color: 'var(--ink-muted)' }}>
                    0 requests
                  </span>
                ) : (
                  <span className="tnum" style={{ color: 'var(--ink)' }}>
                    {dailyUsage.map((u) => `${u.provider}: ${u.request_count} reqs (${u.token_count} tokens)`).join(' · ')}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* SECTION 2B: BLIP LEARNS YOU (LAZY) */}
          <Suspense
            fallback={
              <div className="framer-card" style={{ padding: 24, fontSize: 13, color: 'var(--ink-muted)' }}>
                Loading Blip learns you...
              </div>
            }
          >
            <BlipLearnsSettingsCard />
          </Suspense>

          {/* SECTION 3: COMPANION, INTERVALS & SYSTEM */}
          <div className="framer-card" style={{ padding: 24 }}>
            <h3 className="headline-sm" style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Clock size={16} /> Companion, Timing & System
            </h3>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <div>
                <label className="caption-text" style={{ display: 'block', marginBottom: 6 }}>
                  Pet Character
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <img
                    src={`./assets/pets/${settings.petId}/idle.png`}
                    alt={settings.petId}
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 'var(--rounded-md)',
                      background: 'var(--canvas)',
                      border: '1px solid var(--hairline-soft)',
                      padding: 3,
                      flexShrink: 0
                    }}
                  />
                  <select
                    className="framer-input"
                    value={settings.petId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      const prevDefault = PET_CATALOG.find((p) => p.id === settings.petId)?.defaultName;
                      const nextDefault = PET_CATALOG.find((p) => p.id === nextId)?.defaultName;
                      if (nextDefault && (!settings.petName.trim() || settings.petName === prevDefault)) {
                        handleSave({ petId: nextId, petName: nextDefault });
                      } else {
                        handleSave({ petId: nextId });
                      }
                    }}
                  >
                    {PET_CATALOG.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="caption-text" style={{ display: 'block', marginBottom: 6 }}>
                  Pet Name
                </label>
                <input
                  type="text"
                  className="framer-input"
                  value={settings.petName}
                  onChange={(e) => handleSave({ petName: e.target.value })}
                />
              </div>

              <div>
                <label className="caption-text" style={{ display: 'block', marginBottom: 6 }}>
                  Capture Tick Interval
                </label>
                <select
                  className="framer-input"
                  value={settings.captureIntervalSec}
                  onChange={(e) => handleSave({ captureIntervalSec: Number(e.target.value) })}
                >
                  <option value={5}>5 seconds (Standard)</option>
                  <option value={10}>10 seconds</option>
                  <option value={15}>15 seconds (Ultra low CPU)</option>
                </select>
              </div>

              <div>
                <label className="caption-text" style={{ display: 'block', marginBottom: 6 }}>
                  System Idle Threshold
                </label>
                <select
                  className="framer-input"
                  value={settings.idleThresholdSec}
                  onChange={(e) => handleSave({ idleThresholdSec: Number(e.target.value) })}
                >
                  <option value={60}>60 seconds</option>
                  <option value={120}>2 minutes</option>
                  <option value={300}>5 minutes</option>
                </select>
              </div>

              <div>
                <label className="caption-text" style={{ display: 'block', marginBottom: 6 }}>
                  Drift Threshold
                </label>
                <select
                  className="framer-input"
                  value={settings.driftThresholdMin}
                  onChange={(e) => handleSave({ driftThresholdMin: Number(e.target.value) })}
                >
                  <option value={5}>5 minutes</option>
                  <option value={10}>10 minutes (Default)</option>
                  <option value={15}>15 minutes</option>
                  <option value={20}>20 minutes</option>
                </select>
              </div>

              <div>
                <label className="caption-text" style={{ display: 'block', marginBottom: 6 }}>
                  Nudge Cooldown
                </label>
                <select
                  className="framer-input"
                  value={settings.nudgeMinIntervalMin}
                  onChange={(e) => handleSave({ nudgeMinIntervalMin: Number(e.target.value) })}
                >
                  <option value={20}>Max 1 per 20 minutes</option>
                  <option value={30}>Max 1 per 30 minutes</option>
                  <option value={60}>Max 1 per hour</option>
                </select>
              </div>

              <div>
                <label className="caption-text" style={{ display: 'block', marginBottom: 6 }}>
                  Max Nudges Per Day
                </label>
                <select
                  className="framer-input"
                  value={settings.maxNudgesPerDay}
                  onChange={(e) => handleSave({ maxNudgesPerDay: Number(e.target.value) })}
                >
                  <option value={3}>3 per day</option>
                  <option value={6}>6 per day (Default)</option>
                  <option value={10}>10 per day</option>
                </select>
              </div>

              <div>
                <label className="caption-text" style={{ display: 'block', marginBottom: 6 }}>
                  Nightly Summary Time
                </label>
                <input
                  type="time"
                  className="framer-input"
                  value={settings.summaryTime}
                  onChange={(e) => handleSave({ summaryTime: e.target.value })}
                />
              </div>

              <div>
                <label className="caption-text" style={{ display: 'block', marginBottom: 6 }}>
                  Pause Hotkey
                </label>
                <input
                  type="text"
                  className="framer-input"
                  value={settings.pauseHotkey}
                  onChange={(e) => handleSave({ pauseHotkey: e.target.value })}
                />
                <div className="caption-text" style={{ fontSize: 11, marginTop: 6 }}>
                  Pet rescue shortcut: <code>Ctrl+Alt+R</code> snaps the pet back onto your taskbar if ever off-screen.
                </div>
              </div>

              <div>
                <label className="caption-text" style={{ display: 'block', marginBottom: 6 }}>
                  Language
                </label>
                <select
                  className="framer-input"
                  value={settings.language}
                  onChange={(e) => handleSave({ language: e.target.value })}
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

            <label style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 16, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={settings.launchAtLogin}
                onChange={(e) => handleSave({ launchAtLogin: e.target.checked })}
                style={{ width: 16, height: 16, accentColor: 'var(--accent-blue)' }}
              />
              <span style={{ fontSize: 13, fontWeight: 500 }}>Launch Blip automatically at Windows login</span>
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={settings.autoCheckUpdates !== false}
                onChange={(e) => handleSave({ autoCheckUpdates: e.target.checked })}
                style={{ width: 16, height: 16, accentColor: 'var(--accent-blue)' }}
              />
              <span style={{ fontSize: 13, fontWeight: 500 }}>
                Automatically check and download Blip updates in the background
              </span>
            </label>

            <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--hairline-soft)' }}>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>{ybStrings.settings.sectionTitle}</div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={settings.yearInBlips?.enabled !== false}
                  onChange={(e) =>
                    handleSave({
                      yearInBlips: {
                        enabled: e.target.checked,
                        streakThresholdMin: settings.yearInBlips?.streakThresholdMin ?? 30,
                        shownStreakMilestones: settings.yearInBlips?.shownStreakMilestones ?? []
                      }
                    })
                  }
                  style={{ width: 16, height: 16, accentColor: '#FF6B4A' }}
                />
                <span style={{ fontSize: 13, fontWeight: 500 }}>{ybStrings.settings.enableLabel}</span>
              </label>

              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 10 }}>
                <label className="caption-text" htmlFor="yb-streak-threshold">
                  {ybStrings.settings.streakThresholdLabel}
                </label>
                <input
                  id="yb-streak-threshold"
                  type="number"
                  min={5}
                  max={240}
                  className="framer-input"
                  style={{ width: 88 }}
                  value={settings.yearInBlips?.streakThresholdMin ?? 30}
                  onChange={(e) =>
                    handleSave({
                      yearInBlips: {
                        enabled: settings.yearInBlips?.enabled !== false,
                        streakThresholdMin: Number(e.target.value) || 30,
                        shownStreakMilestones: settings.yearInBlips?.shownStreakMilestones ?? []
                      }
                    })
                  }
                />
              </div>

              <div className="caption-text" style={{ fontSize: 11, marginTop: 8 }}>
                {ybStrings.settings.whyExplanation}
              </div>
            </div>

            <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--hairline-soft)', display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
                  <input
                    data-testid="toggle-call-awareness"
                    type="checkbox"
                    checked={settings.callAwareness !== false}
                    onChange={(e) => handleSave({ callAwareness: e.target.checked })}
                    style={{ width: 16, height: 16, accentColor: 'var(--accent-blue)' }}
                  />
                  <span style={{ fontSize: 13, fontWeight: 500 }}>Call awareness (pause nudges during calls)</span>
                </label>
                <div className="caption-text" style={{ marginTop: 4, marginLeft: 26, lineHeight: 1.45 }}>
                  Reads local Windows mic/camera session flags and meeting window titles to label calls as neutral Meetings and suppress drift nudges. Never reads audio, transcripts, or calendar data.
                </div>
              </div>

              <div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
                  <input
                    data-testid="toggle-battery-aware"
                    type="checkbox"
                    checked={settings.batteryAware !== false}
                    onChange={(e) => handleSave({ batteryAware: e.target.checked })}
                    style={{ width: 16, height: 16, accentColor: 'var(--accent-blue)' }}
                  />
                  <span style={{ fontSize: 13, fontWeight: 500 }}>Battery saver profile</span>
                </label>
                <div className="caption-text" style={{ marginTop: 4, marginLeft: 26, lineHeight: 1.45 }}>
                  Automatically slows background capture (1.5&times;) and OCR intervals (2&times;) when unplugged on battery power.
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 4: AUDIT & WIPE */}
          <div className="framer-card" style={{ padding: 24 }}>
            <h3 className="headline-sm" style={{ marginBottom: 14 }}>
              Audit & Data Maintenance
            </h3>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <button
                onClick={handleViewLastPayload}
                className="btn-secondary"
                title="Inspect the exact redacted payload sent to your AI provider"
              >
                <Eye size={14} /> View last payload sent to LLM
              </button>
              <button
                onClick={() => void handleOpenBugReport()}
                className="btn-secondary"
                title="Preview redacted logs and email a bug report to the developer"
              >
                <Bug size={14} /> Report Bug / Send Logs
              </button>
              <button
                onClick={handleWipeData}
                className="btn-secondary"
                title="Permanently delete all local segments, goals, summaries, and keys"
                style={{ color: '#fb7185', borderColor: 'rgba(244, 63, 94, 0.35)' }}
              >
                <Trash2 size={14} /> Delete all my data
              </button>
            </div>
          </div>

          {/* SECTION 5: ABOUT BLIP & UPDATES */}
          <div className="framer-card" style={{ padding: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <img
                  src="./assets/brand/blip-logo.png"
                  alt="Blip"
                  style={{ width: 38, height: 38, borderRadius: 10, flexShrink: 0 }}
                />
                <div>
                  <h3 className="headline-sm" style={{ marginBottom: 4 }}>
                    About {appInfo.name}
                  </h3>
                  <p className="caption-text">{appInfo.tagline}</p>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button
                  type="button"
                  data-testid="about-version-pill"
                  className="tnum"
                  onClick={() => {
                    const next = devClickCount + 1;
                    if (next >= 5) {
                      setDevClickCount(0);
                      setDevUnlocked((v) => !v);
                    } else {
                      setDevClickCount(next);
                    }
                  }}
                  title="About Blip version"
                  style={{
                    fontSize: 12,
                    color: 'var(--ink-secondary)',
                    background: 'var(--surface-2)',
                    padding: '4px 10px',
                    borderRadius: 'var(--rounded-pill)',
                    border: '1px solid var(--hairline-soft)',
                    cursor: 'pointer'
                  }}
                >
                  v{appInfo.version}
                </button>
                {updateStatus?.state === 'downloaded' ? (
                  <button
                    type="button"
                    onClick={() => void window.electronAPI.installUpdate?.()}
                    className="btn-primary"
                    style={{ fontSize: 12, padding: '7px 14px' }}
                  >
                    <Download size={13} /> Restart &amp; Install v{updateStatus.availableVersion}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void window.electronAPI.checkForUpdates?.()}
                    disabled={updateStatus?.state === 'checking' || updateStatus?.state === 'downloading'}
                    className="btn-secondary"
                    style={{ fontSize: 12, padding: '7px 14px' }}
                  >
                    <RefreshCw size={13} />{' '}
                    {updateStatus?.state === 'checking'
                      ? 'Checking...'
                      : updateStatus?.state === 'downloading'
                      ? `Downloading ${updateStatus.progressPercent ?? 0}%`
                      : 'Check for Updates'}
                  </button>
                )}
              </div>
            </div>
            {updateStatus?.state === 'downloading' && (
              <div
                style={{
                  marginTop: 12,
                  height: 4,
                  borderRadius: 999,
                  background: 'var(--surface-2)',
                  overflow: 'hidden'
                }}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${Math.max(4, Math.min(100, updateStatus.progressPercent ?? 0))}%`,
                    background: 'var(--accent-blue)',
                    transition: 'width 0.25s ease'
                  }}
                />
              </div>
            )}
            {updateStatus?.message && (
              <div
                className="caption-text"
                style={{
                  marginTop: 12,
                  fontSize: 12,
                  color:
                    updateStatus.state === 'error'
                      ? '#fb7185'
                      : updateStatus.state === 'downloaded'
                      ? 'var(--accent-blue)'
                      : 'var(--ink-muted)'
                }}
              >
                {updateStatus.message}
              </div>
            )}
          </div>

          {(devUnlocked || demoActive) && (
            <div className="framer-card" data-testid="dev-settings-panel" style={{ padding: 24 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
                <div>
                  <h3 className="headline-sm" style={{ marginBottom: 4 }}>
                    Developer &amp; Demo Mode
                  </h3>
                  <p className="caption-text" style={{ lineHeight: 1.5, maxWidth: 520 }}>
                    Load a deterministic synthetic workday (goals, 3 meetings, 2 brief drifts, and an OpenUI Nightly
                    Recap) into an isolated in-memory database. Your real database stays untouched on disk.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={demoActive}
                  data-testid="demo-mode-toggle"
                  disabled={demoBusy}
                  onClick={async () => {
                    setDemoBusy(true);
                    try {
                      const next = await window.electronAPI.setDemoMode?.(!demoActive);
                      if (next) setDemoActive(next.active);
                    } finally {
                      setDemoBusy(false);
                    }
                  }}
                  className={demoActive ? 'btn-primary' : 'btn-secondary'}
                  style={{ flexShrink: 0, fontSize: 12, padding: '8px 16px' }}
                >
                  {demoBusy ? 'Switching...' : demoActive ? 'Demo data: ON' : 'Enable Demo Mode'}
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Confirm Wipe Modal (themed replacement for window.confirm) */}
      {showWipeModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(5, 5, 7, 0.85)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            zIndex: 110
          }}
        >
          <div className="framer-card-featured" style={{ width: '100%', maxWidth: 460, padding: 24 }}>
            <h4 className="headline-sm" style={{ color: '#fb7185', marginBottom: 8 }}>
              Delete all local data?
            </h4>
            <p className="caption-text" style={{ lineHeight: 1.5, marginBottom: 20 }}>
              This permanently removes all activity segments, goals, nightly summaries, learned rules, usage stats,
              and saved API keys from this device. This action cannot be undone.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                onClick={() => setShowWipeModal(false)}
                disabled={isWiping}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmWipeData()}
                disabled={isWiping}
                className="btn-primary"
                style={{ background: '#e11d48', color: '#fff' }}
              >
                <Trash2 size={14} /> {isWiping ? 'Deleting...' : 'Yes, delete everything'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Diagnostics & Bug Report Modal */}
      {showBugModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(5, 5, 7, 0.85)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            zIndex: 110
          }}
        >
          <div
            className="framer-card-featured"
            style={{
              width: '100%',
              maxWidth: 720,
              maxHeight: '88vh',
              display: 'flex',
              flexDirection: 'column',
              padding: 0,
              overflow: 'hidden'
            }}
          >
            <div
              style={{
                padding: '16px 22px',
                borderBottom: '1px solid var(--hairline-soft)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div>
                <h4 className="headline-sm" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Bug size={16} color="var(--accent-blue)" /> Report a Bug &amp; Diagnostics
                </h4>
                <div className="caption-text" style={{ marginTop: 2 }}>
                  Logs are automatically redacted on-device before leaving your PC.
                </div>
              </div>
              <button onClick={() => setShowBugModal(false)} className="btn-icon-circle" title="Close (Esc)">
                ✕
              </button>
            </div>

            <div style={{ padding: 22, overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 14 }}>
              {diagnostics && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {[
                    `v${diagnostics.appVersion}`,
                    `${diagnostics.platform} (${diagnostics.arch})`,
                    `Electron ${diagnostics.electronVersion}`,
                    `Uptime ${diagnostics.uptimeSec}s`,
                    `${diagnostics.redactionCount} redactions`
                  ].map((pill) => (
                    <span
                      key={pill}
                      className="tnum"
                      style={{
                        fontSize: 11,
                        padding: '4px 10px',
                        borderRadius: 'var(--rounded-pill)',
                        background: 'var(--surface-1)',
                        border: '1px solid var(--hairline-soft)',
                        color: 'var(--ink-muted)'
                      }}
                    >
                      {pill}
                    </span>
                  ))}
                </div>
              )}

              <div>
                <label className="caption-text" htmlFor="bug-summary-input" style={{ display: 'block', marginBottom: 6 }}>
                  What went wrong? (optional)
                </label>
                <textarea
                  id="bug-summary-input"
                  rows={2}
                  className="framer-input"
                  placeholder="Briefly describe the bug or steps to reproduce..."
                  value={bugSummary}
                  onChange={(e) => setBugSummary(e.target.value)}
                />
              </div>

              <div>
                <div className="caption-text" style={{ marginBottom: 6 }}>
                  Redacted Log Tail Preview (<code>blip-app.log</code>)
                </div>
                <pre
                  style={{
                    background: 'var(--canvas)',
                    border: '1px solid var(--hairline-soft)',
                    padding: 12,
                    borderRadius: 'var(--rounded-md)',
                    fontSize: 11,
                    lineHeight: 1.45,
                    maxHeight: 220,
                    overflow: 'auto',
                    whiteSpace: 'pre-wrap',
                    color: 'var(--ink-muted)'
                  }}
                >
                  {diagnostics?.redactedLogTail || 'Loading diagnostics...'}
                </pre>
              </div>
            </div>

            <div
              style={{
                padding: '14px 22px',
                borderTop: '1px solid var(--hairline-soft)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
                flexWrap: 'wrap'
              }}
            >
              <button
                type="button"
                onClick={() => void window.electronAPI.openLogsFolder?.()}
                className="btn-secondary"
                title="Open the local logs directory in File Explorer"
              >
                <FolderOpen size={14} /> Open Log Folder
              </button>
              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  type="button"
                  onClick={() => void handleCopyDiagnostics()}
                  className="btn-secondary"
                  title="Copy the redacted report to your clipboard"
                >
                  <Copy size={14} /> Copy Report
                </button>
                <button
                  type="button"
                  onClick={() => void handleSendBugEmail()}
                  className="btn-primary"
                  title={`Open your email app addressed to ${diagnostics?.ownerEmail || 'developer'}`}
                >
                  <Mail size={14} /> Email to Developer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Payload Modal */}
      {showPayloadModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(5, 5, 7, 0.85)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            zIndex: 100
          }}
        >
          <div
            className="framer-card-featured"
            style={{
              width: '100%',
              maxWidth: 700,
              maxHeight: '85vh',
              display: 'flex',
              flexDirection: 'column',
              padding: 0,
              overflow: 'hidden'
            }}
          >
            <div
              style={{
                padding: '16px 22px',
                borderBottom: '1px solid var(--hairline-soft)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <h4 className="headline-sm">Last Outbound Payload Audit</h4>
              <button onClick={() => setShowPayloadModal(false)} className="btn-icon-circle">
                ✕
              </button>
            </div>

            <div style={{ padding: 22, overflowY: 'auto', flex: 1 }}>
              {lastPayload ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div className="caption-text tnum">
                    Type: <strong style={{ color: 'var(--ink)' }}>{lastPayload.type}</strong> · Provider:{' '}
                    <strong style={{ color: 'var(--ink)' }}>{lastPayload.provider}</strong> · Model:{' '}
                    <strong style={{ color: 'var(--ink)' }}>{lastPayload.model}</strong> ·{' '}
                    {new Date(lastPayload.timestamp).toLocaleTimeString()}
                  </div>
                  <div>
                    <div className="caption-text" style={{ marginBottom: 6 }}>
                      Messages Sent (Redacted)
                    </div>
                    <pre
                      style={{
                        background: 'var(--canvas)',
                        border: '1px solid var(--hairline-soft)',
                        padding: 14,
                        borderRadius: 'var(--rounded-md)',
                        fontSize: 11,
                        lineHeight: 1.45,
                        overflowX: 'auto',
                        whiteSpace: 'pre-wrap',
                        color: 'var(--ink)'
                      }}
                    >
                      {JSON.stringify(lastPayload.messages, null, 2)}
                    </pre>
                  </div>
                  {lastPayload.responseSnippet && (
                    <div>
                      <div className="caption-text" style={{ marginBottom: 6 }}>
                        Response Snippet
                      </div>
                      <pre
                        style={{
                          background: 'var(--canvas)',
                          border: '1px solid var(--hairline-soft)',
                          padding: 14,
                          borderRadius: 'var(--rounded-md)',
                          fontSize: 11,
                          lineHeight: 1.45,
                          overflowX: 'auto',
                          whiteSpace: 'pre-wrap',
                          color: 'var(--semantic-success)'
                        }}
                      >
                        {lastPayload.responseSnippet}
                      </pre>
                    </div>
                  )}
                </div>
              ) : (
                <div className="caption-text" style={{ textAlign: 'center', padding: '44px 0' }}>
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

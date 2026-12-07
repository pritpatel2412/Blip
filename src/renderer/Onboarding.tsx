import React, { useState } from 'react';
import { Shield, Sparkles, Check, ArrowRight, ArrowLeft } from 'lucide-react';
import { PET_CATALOG } from '../shared/pets';
import { parseBlocklistText } from '../shared/blocklist';

interface OnboardingProps {
  onComplete: () => void;
}

export const Onboarding: React.FC<OnboardingProps> = ({ onComplete }) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  const [consented, setConsented] = useState(false);
  const [selectedPet, setSelectedPet] = useState<string>('cat');
  const [petName, setPetName] = useState('Mochi');
  const [groqKey, setGroqKey] = useState('');
  const [testStatus, setTestStatus] = useState<{ loading: boolean; message?: string; success?: boolean }>({
    loading: false
  });
  const [blocklistInput, setBlocklistInput] = useState(
    '1password, bitwarden, keepass, lastpass, bank, chase, hdfc, icici, sbi, incognito, inprivate, private browsing'
  );
  const [autoCheckUpdates, setAutoCheckUpdates] = useState(true);
  const [launchError, setLaunchError] = useState<string>('');
  const [launching, setLaunching] = useState<boolean>(false);

  const handleTestKey = async () => {
    if (!groqKey.trim()) return;
    if (!window.electronAPI) {
      setTestStatus({
        loading: false,
        success: false,
        message: 'Desktop bridge unavailable. Please run Blip via npm start (Electron).'
      });
      return;
    }
    setTestStatus({ loading: true });
    try {
      const res = await window.electronAPI.testApiKey('groq', groqKey.trim());
      setTestStatus({
        loading: false,
        success: res.success,
        message: res.message
      });
      if (res.success) {
        await window.electronAPI.setApiKey('groq', groqKey.trim());
      }
    } catch (err: any) {
      setTestStatus({
        loading: false,
        success: false,
        message: err.message || 'Key test failed'
      });
    }
  };

  const handleFinish = async () => {
    setLaunchError('');
    if (!window.electronAPI) {
      setLaunchError('Desktop bridge unavailable. Please launch Blip via Electron (npm start).');
      return;
    }
    setLaunching(true);
    try {
      const items = parseBlocklistText(blocklistInput);

      if (groqKey.trim()) {
        await window.electronAPI.setApiKey('groq', groqKey.trim());
      }

      const chosen = PET_CATALOG.find((p) => p.id === selectedPet);
      const finalName = petName.trim() || chosen?.defaultName || 'Mochi';
      await window.electronAPI.saveSettings({
        hasConsented: true,
        petId: selectedPet,
        petName: finalName,
        blocklist: items,
        autoCheckUpdates
      });

      await window.electronAPI.updatePetProfile({
        petId: selectedPet,
        name: finalName
      });

      onComplete();
    } catch (err: any) {
      setLaunchError(err?.message || 'Failed to save onboarding settings. Please try again.');
    } finally {
      setLaunching(false);
    }
  };

  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        background: 'var(--canvas)',
        color: 'var(--ink)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        overflowY: 'auto'
      }}
    >
      <div
        className="framer-card-featured"
        style={{
          width: '100%',
          maxWidth: 740,
          padding: 30,
          borderRadius: 'var(--rounded-xxl)'
        }}
      >
        {/* Official Brand Mark */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
          <img
            src="./assets/brand/blip-logo.png"
            alt="Blip"
            style={{ width: 32, height: 32, borderRadius: 8 }}
          />
          <span style={{ fontWeight: 700, fontSize: 16, letterSpacing: '-0.02em' }}>Blip</span>
          <span className="caption-text" style={{ fontSize: 12 }}>
            · Your tiny workday buddy
          </span>
        </div>

        {/* Step Indicator Pills */}
        <div style={{ display: 'flex', gap: 6, marginBottom: 26 }}>
          {['1. Privacy', '2. Companion', '3. Groq AI', '4. Blocklist'].map((label, idx) => {
            const isCurrent = step === idx + 1;
            const isDone = step > idx + 1;
            return (
              <div
                key={idx}
                style={{
                  flex: 1,
                  textAlign: 'center',
                  padding: '6px 10px',
                  borderRadius: 'var(--rounded-pill)',
                  fontSize: 12,
                  fontWeight: 500,
                  background: isCurrent ? 'var(--ink)' : isDone ? 'var(--surface-1)' : 'var(--canvas)',
                  color: isCurrent ? 'var(--canvas)' : isDone ? 'var(--semantic-success)' : 'var(--ink-muted)',
                  border: '1px solid var(--hairline-soft)'
                }}
              >
                {isDone ? '✓ ' : ''}
                {label}
              </div>
            );
          })}
        </div>

        {/* STEP 1: PRIVACY CONSENT */}
        {step === 1 && (
          <div>
            <div className="framer-spotlight-violet" style={{ marginBottom: 20, padding: 24 }}>
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.8)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Shield size={13} /> Privacy-First Architecture
              </div>
              <h1 className="display-md" style={{ fontSize: 30 }}>
                Zero screenshots on disk. Full control.
              </h1>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
              <div className="framer-card" style={{ padding: 14 }}>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 3 }}>Images NEVER leave your PC</div>
                <div className="caption-text">
                  Thumbnails are processed strictly in RAM for local OCR and wiped immediately. Zero image files touch disk.
                </div>
              </div>

              <div className="framer-card" style={{ padding: 14 }}>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>What is sent when Groq AI is enabled</div>
                <div className="caption-text" style={{ lineHeight: 1.5 }}>
                  • <strong>5-min Classification:</strong> App name, window title, and redacted 300-char OCR snippet (omitted in Titles Only Mode) for unknown windows.<br />
                  • <strong>Nightly Summary:</strong> Daily numeric aggregates + up to 10 short labels — never raw OCR.
                </div>
              </div>

              <div className="framer-card" style={{ padding: 14 }}>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 3 }}>Local Redactor & Blocklist</div>
                <div className="caption-text">
                  Emails, phone numbers, URLs with query params, 6+ digit numbers, and tokens are masked automatically. Password managers, banks, and incognito windows are skipped completely.
                </div>
              </div>
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '12px 14px',
                background: 'var(--canvas)',
                borderRadius: 'var(--rounded-md)',
                border: '1px solid var(--hairline-soft)',
                cursor: 'pointer',
                marginBottom: 22
              }}
            >
              <input
                type="checkbox"
                checked={consented}
                onChange={(e) => setConsented(e.target.checked)}
                style={{ width: 17, height: 17, accentColor: 'var(--accent-blue)' }}
              />
              <span style={{ fontSize: 13, fontWeight: 500 }}>
                I understand what is processed locally and consent to run Blip.
              </span>
            </label>

            <button onClick={() => setStep(2)} disabled={!consented} className="btn-primary">
              Pick Your Pet <ArrowRight size={14} />
            </button>
          </div>
        )}

        {/* STEP 2: PICK PET */}
        {step === 2 && (
          <div>
            <h2 className="display-md" style={{ fontSize: 28 }}>
              Choose Your Companion
            </h2>
            <p className="caption-text" style={{ marginTop: 4 }}>
              Sits flush on your Windows taskbar, reacts to your focus, and grows through 3 levels.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 10, margin: '18px 0' }}>
              {PET_CATALOG.map((pet) => {
                const isSelected = selectedPet === pet.id;
                return (
                  <div
                    key={pet.id}
                    onClick={() => {
                      const prevDefault = PET_CATALOG.find((p) => p.id === selectedPet)?.defaultName;
                      setSelectedPet(pet.id);
                      if (!petName.trim() || petName === prevDefault) {
                        setPetName(pet.defaultName);
                      }
                    }}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      padding: '12px 8px',
                      borderRadius: 'var(--rounded-lg)',
                      cursor: 'pointer',
                      background: isSelected ? 'var(--surface-2)' : 'var(--canvas)',
                      border: isSelected ? '1px solid var(--accent-blue)' : '1px solid var(--hairline-soft)',
                      boxShadow: isSelected ? '0 0 0 1px rgba(0,153,255,0.35)' : 'none',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <img
                      src={`./assets/pets/${pet.id}/idle.png`}
                      alt={pet.title}
                      style={{ width: 52, height: 52, imageRendering: 'auto' }}
                    />
                    <div style={{ fontSize: 12, fontWeight: 600, marginTop: 8, textAlign: 'center' }}>{pet.defaultName}</div>
                    <div className="caption-text" style={{ fontSize: 10, textAlign: 'center', marginTop: 2, lineHeight: 1.3 }}>
                      {pet.description}
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{ marginBottom: 22 }}>
              <label className="caption-text" style={{ display: 'block', marginBottom: 6 }}>
                Companion Name
              </label>
              <input
                type="text"
                className="framer-input"
                value={petName}
                onChange={(e) => setPetName(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <button onClick={() => setStep(1)} className="btn-secondary">
                <ArrowLeft size={14} /> Back
              </button>
              <button onClick={() => setStep(3)} className="btn-primary">
                Connect Groq AI <ArrowRight size={14} />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: GROQ AI SETUP */}
        {step === 3 && (
          <div>
            <h2 className="display-md" style={{ fontSize: 28 }}>
              Connect Groq AI (Free Tier)
            </h2>
            <p className="caption-text" style={{ marginTop: 4 }}>
              Fast Llama 3 classification and nightly summaries at ₹0 cost.
            </p>

            <div
              className="framer-card"
              style={{ margin: '18px 0', background: 'var(--canvas)', padding: 16, fontSize: 13, lineHeight: 1.6 }}
            >
              <div style={{ fontWeight: 600, marginBottom: 6 }}>3-Step Setup Guide:</div>
              <ol style={{ paddingLeft: 18, color: 'var(--ink-muted)' }}>
                <li>
                  Open{' '}
                  <a
                    href="https://console.groq.com/keys"
                    className="framer-link"
                    onClick={(e) => {
                      e.preventDefault();
                      window.electronAPI?.openExternal('https://console.groq.com/keys');
                    }}
                  >
                    console.groq.com/keys
                  </a>{' '}
                  and sign in.
                </li>
                <li>
                  Click <strong style={{ color: 'var(--ink)' }}>Create API Key</strong> and copy your{' '}
                  <code style={{ background: 'var(--surface-2)', padding: '1px 6px', borderRadius: 4, color: 'var(--ink)' }}>
                    gsk_...
                  </code>{' '}
                  key.
                </li>
                <li>
                  Paste it below — encrypted via <strong style={{ color: 'var(--ink)' }}>Electron safeStorage (Windows DPAPI)</strong>.
                </li>
              </ol>
            </div>

            <div style={{ marginBottom: 14 }}>
              <label className="caption-text" style={{ display: 'block', marginBottom: 6 }}>
                Groq API Key (Optional)
              </label>
              <div style={{ display: 'flex', gap: 10 }}>
                <input
                  type="password"
                  className="framer-input"
                  placeholder="gsk_..."
                  value={groqKey}
                  onChange={(e) => setGroqKey(e.target.value)}
                  style={{ flex: 1 }}
                />
                <button
                  type="button"
                  onClick={handleTestKey}
                  disabled={testStatus.loading || !groqKey.trim()}
                  className="btn-primary"
                  style={{ flexShrink: 0 }}
                >
                  {testStatus.loading ? 'Testing...' : 'Test key'}
                </button>
              </div>

              {testStatus.message && (
                <div
                  style={{
                    marginTop: 8,
                    fontSize: 12,
                    color: testStatus.success ? 'var(--semantic-success)' : '#fb7185'
                  }}
                >
                  {testStatus.message}
                </div>
              )}
            </div>

            <p className="caption-text" style={{ marginBottom: 22 }}>
              Skip this step anytime to run 100% offline with local rules and templates.
            </p>

            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <button onClick={() => setStep(2)} className="btn-secondary">
                <ArrowLeft size={14} /> Back
              </button>
              <button onClick={() => setStep(4)} className="btn-primary">
                Review Blocklist <ArrowRight size={14} />
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: BLOCKLIST REVIEW */}
        {step === 4 && (
          <div>
            <h2 className="display-md" style={{ fontSize: 28 }}>
              Confirm Privacy Blocklist
            </h2>
            <p className="caption-text" style={{ marginTop: 4 }}>
              Windows matching these keywords are completely ignored (no screenshot, no OCR, no DB log).
            </p>

            <div style={{ margin: '20px 0' }}>
              <label className="caption-text" style={{ display: 'block', marginBottom: 6 }}>
                Blocklisted Keywords (comma-separated)
              </label>
              <textarea
                rows={4}
                className="framer-input"
                value={blocklistInput}
                onChange={(e) => setBlocklistInput(e.target.value)}
                style={{ fontFamily: 'monospace', fontSize: 12 }}
              />
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '10px 12px',
                borderRadius: 'var(--rounded-md)',
                background: 'var(--canvas)',
                border: '1px solid var(--hairline-soft)',
                cursor: 'pointer'
              }}
            >
              <input
                type="checkbox"
                checked={autoCheckUpdates}
                onChange={(e) => setAutoCheckUpdates(e.target.checked)}
                style={{ width: 16, height: 16, accentColor: 'var(--accent-blue)' }}
              />
              <span style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                Automatically check and download Blip updates from GitHub Releases (no tracking)
              </span>
            </label>

            {launchError && <div style={{ marginTop: 10, fontSize: 12, color: '#fb7185' }}>{launchError}</div>}

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 24 }}>
              <button onClick={() => setStep(3)} className="btn-secondary">
                <ArrowLeft size={14} /> Back
              </button>
              <button onClick={handleFinish} disabled={launching} className="btn-primary">
                <Sparkles size={14} /> {launching ? 'Launching...' : 'Launch Blip'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

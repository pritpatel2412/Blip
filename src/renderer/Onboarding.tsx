import React, { useState } from 'react';
import { PET_CATALOG } from '../shared/pets';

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
  const [launchError, setLaunchError] = useState<string>('');
  const [launching, setLaunching] = useState<boolean>(false);

  const handleTestKey = async () => {
    if (!groqKey.trim()) return;
    if (!window.electronAPI) {
      setTestStatus({
        loading: false,
        success: false,
        message: 'Desktop bridge unavailable. Please run PET via npm start (Electron), not a plain browser tab.'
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
      setLaunchError('Desktop bridge unavailable. Please launch PET via Electron (npm start).');
      return;
    }
    setLaunching(true);
    try {
      const items = blocklistInput
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);

      if (groqKey.trim()) {
        await window.electronAPI.setApiKey('groq', groqKey.trim());
      }

      const chosen = PET_CATALOG.find((p) => p.id === selectedPet);
      const finalName = petName.trim() || chosen?.defaultName || 'Mochi';
      await window.electronAPI.saveSettings({
        hasConsented: true,
        petId: selectedPet,
        petName: finalName,
        blocklist: items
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
        background: '#0f172a',
        color: '#f8fafc',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        overflowY: 'auto'
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 650,
          background: '#1e293b',
          borderRadius: 14,
          padding: 32,
          border: '1px solid #334155',
          boxShadow: '0 20px 40px rgba(0,0,0,0.5)'
        }}
      >
        {/* Step Indicator */}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 24 }}>
          {['1. Privacy & Consent', '2. Pick Pet', '3. Groq AI Key', '4. Blocklist'].map((label, idx) => (
            <div
              key={idx}
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: step === idx + 1 ? '#38bdf8' : step > idx + 1 ? '#10b981' : '#64748b'
              }}
            >
              {label}
            </div>
          ))}
        </div>

        {/* STEP 1: PRIVACY CONSENT */}
        {step === 1 && (
          <div>
            <h2 style={{ fontSize: 22, fontWeight: 800, color: '#f8fafc' }}>Privacy-First Consent & Disclosure</h2>
            <p style={{ fontSize: 13, color: '#94a3b8', marginTop: 6, lineHeight: 1.5 }}>
              PET watches your active window locally to keep you focused. Before starting, here is <strong>exactly</strong>{' '}
              what stays on your PC and what is sent if you connect Groq AI:
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, margin: '18px 0' }}>
              <div style={privacyItemStyle}>
                <span style={{ fontSize: 18 }}>🚫</span>
                <div>
                  <strong>Images NEVER leave your PC or touch disk:</strong> Screenshots are captured in RAM only for
                  local OCR, then wiped immediately. No image is ever saved or uploaded.
                </div>
              </div>

              <div style={privacyItemStyle}>
                <span style={{ fontSize: 18 }}>📤</span>
                <div>
                  <strong>Exactly what is sent to Groq (when key is added):</strong>
                  <ul style={{ paddingLeft: 18, marginTop: 4 }}>
                    <li>
                      <strong>5-min Classification:</strong> App name, window title, and redacted 300-char OCR snippet
                      (omitted completely if <em>Titles Only Mode</em> is on) for unknown windows only.
                    </li>
                    <li>
                      <strong>Nightly Summary:</strong> Daily numeric totals (hours, focus score, switches) + up to 10
                      short activity labels — never raw OCR.
                    </li>
                  </ul>
                </div>
              </div>

              <div style={privacyItemStyle}>
                <span style={{ fontSize: 18 }}>🛡️</span>
                <div>
                  <strong>Automatic Redaction & Blocklist:</strong> Emails, phone numbers, URLs with query strings,
                  6+ digit numbers, and API tokens are masked before any outbound call. Password managers, banks, and
                  private/incognito windows are completely skipped.
                </div>
              </div>
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '12px 14px',
                background: '#0f172a',
                borderRadius: 8,
                border: '1px solid #334155',
                cursor: 'pointer',
                marginBottom: 20
              }}
            >
              <input
                type="checkbox"
                checked={consented}
                onChange={(e) => setConsented(e.target.checked)}
                style={{ width: 18, height: 18, accentColor: '#10b981' }}
              />
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                I understand exactly what data is processed locally and consent to run PET.
              </span>
            </label>

            <button
              onClick={() => setStep(2)}
              disabled={!consented}
              style={{
                ...primaryBtnStyle,
                background: consented ? '#2563eb' : '#475569',
                cursor: consented ? 'pointer' : 'not-allowed'
              }}
            >
              Next: Pick Your Pet →
            </button>
          </div>
        )}

        {/* STEP 2: PICK PET */}
        {step === 2 && (
          <div>
            <h2 style={{ fontSize: 22, fontWeight: 800 }}>Choose Your Desktop Companion</h2>
            <p style={{ fontSize: 13, color: '#94a3b8', marginTop: 4 }}>
              Your companion floats on your screen, reacts to your focus, and grows through 3 levels.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, margin: '20px 0' }}>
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
                      ...petCardStyle,
                      border: isSelected ? '2px solid #38bdf8' : '1px solid #334155',
                      background: isSelected ? '#1e293b' : '#0f172a'
                    }}
                  >
                    <img
                      src={`./assets/pets/${pet.id}/idle.png`}
                      alt={pet.title}
                      style={{ width: 68, height: 68, imageRendering: 'auto' }}
                    />
                    <h4 style={{ fontSize: 13, fontWeight: 700, marginTop: 6, textAlign: 'center' }}>{pet.title}</h4>
                    <p style={{ fontSize: 10, color: '#94a3b8', textAlign: 'center', marginTop: 2 }}>
                      {pet.description}
                    </p>
                  </div>
                );
              })}
            </div>

            <div style={{ marginBottom: 24 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#94a3b8', marginBottom: 6 }}>
                Give your pet a name:
              </label>
              <input
                type="text"
                value={petName}
                onChange={(e) => setPetName(e.target.value)}
                style={{
                  width: '100%',
                  background: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: 8,
                  padding: '10px 14px',
                  color: 'white',
                  fontSize: 14
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <button onClick={() => setStep(1)} style={secondaryBtnStyle}>
                ← Back
              </button>
              <button onClick={() => setStep(3)} style={primaryBtnStyle}>
                Next: Connect Groq AI →
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: GROQ AI SETUP */}
        {step === 3 && (
          <div>
            <h2 style={{ fontSize: 22, fontWeight: 800 }}>Connect Groq AI (Free Tier)</h2>
            <p style={{ fontSize: 13, color: '#94a3b8', marginTop: 4 }}>
              Groq powers fast Llama 3 classification and nightly summaries at ₹0 cost.
            </p>

            <div
              style={{
                background: '#0f172a',
                borderRadius: 10,
                padding: 16,
                margin: '18px 0',
                border: '1px solid #334155',
                fontSize: 12,
                lineHeight: 1.7
              }}
            >
              <div style={{ fontWeight: 700, color: '#38bdf8', marginBottom: 6 }}>3-Step Setup Guide:</div>
              <ol style={{ paddingLeft: 18 }}>
                <li>
                  Open{' '}
                  <a
                    href="https://console.groq.com/keys"
                    onClick={(e) => {
                      e.preventDefault();
                      window.electronAPI.openExternal('https://console.groq.com/keys');
                    }}
                    style={{ color: '#38bdf8', textDecoration: 'underline', fontWeight: 700, cursor: 'pointer' }}
                  >
                    console.groq.com/keys
                  </a>{' '}
                  and sign in (free account).
                </li>
                <li>
                  Click <strong>Create API Key</strong> and copy your{' '}
                  <code style={{ background: '#1e293b', padding: '1px 5px', borderRadius: 4 }}>gsk_...</code> key.
                </li>
                <li>
                  Paste it below — it is encrypted via <strong>Electron safeStorage (Windows DPAPI)</strong> and never
                  stored in plain text or logs.
                </li>
              </ol>
            </div>

            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#94a3b8', marginBottom: 6 }}>
                Groq API Key (gsk_...):
              </label>
              <div style={{ display: 'flex', gap: 10 }}>
                <input
                  type="password"
                  placeholder="gsk_..."
                  value={groqKey}
                  onChange={(e) => setGroqKey(e.target.value)}
                  style={{
                    flex: 1,
                    background: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: 8,
                    padding: '10px 14px',
                    color: 'white',
                    fontSize: 14
                  }}
                />
                <button
                  type="button"
                  onClick={handleTestKey}
                  disabled={testStatus.loading || !groqKey.trim()}
                  style={{
                    background: testStatus.loading ? '#64748b' : '#10b981',
                    color: 'white',
                    border: 'none',
                    borderRadius: 8,
                    padding: '0 16px',
                    fontWeight: 700,
                    fontSize: 12,
                    cursor: testStatus.loading ? 'not-allowed' : 'pointer'
                  }}
                >
                  {testStatus.loading ? 'Testing...' : 'Test key'}
                </button>
              </div>

              {testStatus.message && (
                <div
                  style={{
                    marginTop: 8,
                    fontSize: 12,
                    color: testStatus.success ? '#34d399' : '#f87171'
                  }}
                >
                  {testStatus.message}
                </div>
              )}
            </div>

            <p style={{ fontSize: 11, color: '#64748b', marginBottom: 20 }}>
              * Optional: Skip for now to run 100% offline using local rules and code-generated templates.
            </p>

            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <button onClick={() => setStep(2)} style={secondaryBtnStyle}>
                ← Back
              </button>
              <button onClick={() => setStep(4)} style={primaryBtnStyle}>
                Next: Review Blocklist →
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: BLOCKLIST REVIEW */}
        {step === 4 && (
          <div>
            <h2 style={{ fontSize: 22, fontWeight: 800 }}>Confirm Privacy Blocklist</h2>
            <p style={{ fontSize: 13, color: '#94a3b8', marginTop: 4 }}>
              Any window matching these keywords is completely ignored (no screenshot, no OCR, no logs).
            </p>

            <div style={{ margin: '20px 0' }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#94a3b8', marginBottom: 6 }}>
                Blocklisted Keywords (comma-separated):
              </label>
              <textarea
                rows={4}
                value={blocklistInput}
                onChange={(e) => setBlocklistInput(e.target.value)}
                style={{
                  width: '100%',
                  background: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: 8,
                  padding: 12,
                  color: 'white',
                  fontSize: 13,
                  lineHeight: 1.5
                }}
              />
            </div>

            {launchError && (
              <div style={{ marginTop: 10, fontSize: 12, color: '#f87171' }}>{launchError}</div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 24 }}>
              <button onClick={() => setStep(3)} style={secondaryBtnStyle}>
                ← Back
              </button>
              <button
                onClick={handleFinish}
                disabled={launching}
                style={{ ...primaryBtnStyle, background: launching ? '#64748b' : '#10b981' }}
              >
                {launching ? 'Launching...' : '🚀 Launch PET Companion!'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const privacyItemStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: 12,
  padding: '10px 14px',
  background: '#0f172a',
  borderRadius: 8,
  fontSize: 12,
  lineHeight: 1.5,
  color: '#e2e8f0'
};

const petCardStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  padding: 16,
  borderRadius: 12,
  cursor: 'pointer',
  transition: 'all 0.2s ease'
};

const primaryBtnStyle: React.CSSProperties = {
  background: '#2563eb',
  color: 'white',
  border: 'none',
  borderRadius: 8,
  padding: '10px 20px',
  fontWeight: 700,
  fontSize: 13,
  cursor: 'pointer'
};

const secondaryBtnStyle: React.CSSProperties = {
  background: '#334155',
  color: '#f8fafc',
  border: 'none',
  borderRadius: 8,
  padding: '10px 18px',
  fontWeight: 600,
  fontSize: 13,
  cursor: 'pointer'
};

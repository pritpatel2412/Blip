import React from 'react';
import { FileText } from 'lucide-react';
import { GITHUB_REPO_URL } from '../data/companions';
import { WebRoute } from '../components/Navbar';
import { ScrollReveal } from '../components/Motion';

interface TermsPageProps {
  onNavigate: (route: WebRoute) => void;
}

export const TermsPage: React.FC<TermsPageProps> = ({ onNavigate }) => {
  return (
    <main style={{ padding: '56px 0 32px' }}>
      <div className="web-container" style={{ maxWidth: 820 }}>
        <nav aria-label="Breadcrumb" className="breadcrumb-nav">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
            className="framer-link"
          >
            Overview
          </a>
          <span aria-hidden="true">/</span>
          <span style={{ color: 'var(--ink)' }}>Terms of Service</span>
        </nav>
        <div className="framer-spotlight-orange spotlight-lift hero-stagger-1" style={{ marginBottom: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600, marginBottom: 8 }}>
            <FileText size={15} /> TERMS OF SERVICE
          </div>
          <h1 className="display-xl" style={{ marginBottom: 10 }}>
            MeetBlip (Blip Desktop) Terms of Service.
          </h1>
          <p className="caption-text" style={{ color: 'rgba(255,255,255,0.85)', fontSize: 13 }}>
            Effective Date: December 2, 2026 · MeetBlip (Blip Desktop) MIT Open-Source Software
          </p>
        </div>

        <div className="hero-stagger-2" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <section className="framer-card framer-card-hover">
            <h2 className="headline-sm" style={{ marginBottom: 10 }}>
              1. Acceptance & Open Software License
            </h2>
            <p className="body-text">
              By downloading or running Blip (&ldquo;Blip. Your tiny workday buddy.&rdquo;), you agree to these
              Terms of Service. Blip is provided free of charge for personal and professional productivity use.
              Source code and updates are maintained at{' '}
              <a href={GITHUB_REPO_URL} target="_blank" rel="noreferrer" className="framer-link">
                github.com/pritpatel2412/Blip
              </a>
              .
            </p>
          </section>

          <ScrollReveal>
            <section className="framer-card framer-card-hover">
              <h2 className="headline-sm" style={{ marginBottom: 10 }}>
                2. Bring-Your-Own AI Provider Keys
              </h2>
              <p className="body-text">
                Blip works offline out of the box. If you choose to configure a third-party Groq or Google Gemini API
                key, you are solely responsible for complying with your provider&apos;s terms of service and rate
                limits. Blip runs no proxy servers on your behalf — requests go directly from your computer to your
                chosen provider after local redaction.
              </p>
            </section>
          </ScrollReveal>

          <ScrollReveal delayMs={60}>
            <section className="framer-card framer-card-hover">
              <h2 className="headline-sm" style={{ marginBottom: 10 }}>
                3. User Control & Responsible Use
              </h2>
              <p className="body-text">
                You retain full ownership and control over your local activity database, goals, custom rules, and
                summaries. You are responsible for ensuring Blip is only installed on computers you are authorized to
                monitor (for your own personal productivity tracking) and for maintaining any custom blocklist entries
                needed for sensitive workflows.
              </p>
            </section>
          </ScrollReveal>

          <ScrollReveal delayMs={100}>
            <section className="framer-card framer-card-hover">
              <h2 className="headline-sm" style={{ marginBottom: 10 }}>
                4. Disclaimer of Warranties & Limitation of Liability
              </h2>
              <p className="body-text">
                Blip is provided &ldquo;AS IS&rdquo;, without warranty of any kind, express or implied, including
                fitness for a particular purpose, accuracy of AI-generated classifications or summaries, or
                uninterrupted operation. To the maximum extent permitted by applicable law, the authors shall not be
                liable for any indirect, incidental, or consequential damages arising out of your use of Blip.
              </p>
            </section>
          </ScrollReveal>

          <ScrollReveal delayMs={140}>
            <section className="framer-card framer-card-hover">
              <h2 className="headline-sm" style={{ marginBottom: 10 }}>
                5. Privacy & Updates
              </h2>
              <p className="body-text">
                Local data handling is detailed in our{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('/privacy')}
                  className="framer-link"
                  style={{ background: 'none', border: 'none', fontSize: 15 }}
                >
                  Privacy Policy
                </button>
                . We may update these terms as Blip evolves; continued use after an update constitutes acceptance of
                the revised terms.
              </p>
            </section>
          </ScrollReveal>
        </div>
      </div>
    </main>
  );
};

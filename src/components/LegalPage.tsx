import { ArrowLeft, ShieldCheck } from './Icons';
import { BrandLogo } from './BrandLogo';

export type LegalDocType = 'privacy' | 'terms';

interface LegalPageProps {
  doc: LegalDocType;
  appName: string;
  customLogo: string | null;
  onNavigate: (path: '/' | '/privacy' | '/terms') => void;
}

const EFFECTIVE_DATE = 'December 23, 2026';

export function LegalPage({ doc, appName, customLogo, onNavigate }: LegalPageProps) {
  const isPrivacy = doc === 'privacy';

  return (
    <div className="min-h-[100dvh] bg-[#060D1F] text-[#E2E8F0] flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-[#060D1F]/95 backdrop-blur-md border-b border-[#D4AF37]/18">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              aria-label="Back to app"
              className="min-h-[40px] px-3 rounded-xl border border-[#24396B] text-xs font-medium text-[#CBD5E1] hover:text-[#F4DE96] hover:border-[#D4AF37]/45 inline-flex items-center gap-1.5 shrink-0 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back</span>
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <BrandLogo customLogo={customLogo} appName={appName} size="xs" />
              <span
                className="text-sm font-bold tracking-[0.06em] text-[#F4DE96] truncate"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {appName}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/privacy')}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                isPrivacy
                  ? 'bg-[#D4AF37] text-[#060D1F]'
                  : 'text-[#94A3B8] hover:text-[#F4DE96]'
              }`}
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/terms')}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                !isPrivacy
                  ? 'bg-[#D4AF37] text-[#060D1F]'
                  : 'text-[#94A3B8] hover:text-[#F4DE96]'
              }`}
            >
              Terms
            </button>
          </div>
        </div>
      </header>

      {/* Document Body */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        <div className="space-y-2 border-b border-[#D4AF37]/15 pb-5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#13254B] border border-[#D4AF37]/30 text-[11px] font-semibold text-[#F4DE96]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#E5C158]" aria-hidden="true" />
            <span>{isPrivacy ? 'Privacy Policy' : 'Terms of Service'}</span>
          </div>
          <h1
            className="text-2xl sm:text-3xl font-bold tracking-[0.03em] text-[#F4DE96]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {isPrivacy ? `${appName} — Privacy Policy` : `${appName} — Terms of Service`}
          </h1>
          <p className="text-xs text-[#94A3B8]">Effective date: {EFFECTIVE_DATE}</p>
        </div>

        {isPrivacy ? (
          <div className="space-y-6 text-sm leading-relaxed text-[#CBD5E1]">
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[#F4DE96]">1. Overview</h2>
              <p>
                {appName} is a voice and chat assistant web application. This Privacy Policy
                explains what data the application accesses, how it is used, how it is stored, and
                how you can control or remove it at any time.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[#F4DE96]">
                2. Google Account &amp; Workspace Data We Access
              </h2>
              <p>
                Signing in with Google is optional. Only when you explicitly choose to sign in and
                grant permission, {appName} requests access to:
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong className="text-[#F8FAFC]">Basic profile &amp; email address</strong> — to
                  display your signed-in account name, email, and profile photo, and to verify
                  ownership for app-owner settings.
                </li>
                <li>
                  <strong className="text-[#F8FAFC]">Google Sheets</strong> — to read spreadsheet
                  tabs and rows you select, answer your questions about that data (such as totals,
                  lookups, and summaries), create new spreadsheets when requested, and add, update,
                  or clear cells <em>only after you tap Confirm</em>.
                </li>
                <li>
                  <strong className="text-[#F8FAFC]">Google Drive file metadata</strong> — strictly
                  to list your spreadsheets and let you choose a spreadsheet using Google Picker.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[#F4DE96]">
                3. How Your Data Is Used &amp; Protected
              </h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  Google OAuth access tokens are kept <strong className="text-[#F8FAFC]">only in
                  active browser memory</strong> for your current session. They are never saved to
                  localStorage, sessionStorage, or our database, and are cleared immediately when
                  you sign out or reload.
                </li>
                <li>
                  When a Google Sheet is connected in chat and you send a prompt, a bounded preview
                  of the active tab is sent over HTTPS to our server solely to generate your
                  requested AI answer or proposed edit. We do not permanently store your
                  spreadsheet contents on our servers.
                </li>
                <li>
                  Local chat history, saved contacts, notes, and scheduled reminders are stored
                  locally in your browser on your own device.
                </li>
                <li>
                  We <strong className="text-[#F8FAFC]">never sell</strong> your personal data or
                  Google Workspace data, and never use it for advertising, credit scoring, or
                  training generalized AI models.
                </li>
              </ul>
            </section>

            <section className="space-y-2 p-4 rounded-2xl bg-[#0B152C] border border-[#D4AF37]/25">
              <h2 className="text-base font-semibold text-[#F4DE96]">
                4. Google API Services User Data Policy (Limited Use)
              </h2>
              <p>
                {appName}&rsquo;s use and transfer to any other app of information received from
                Google APIs will adhere to the{' '}
                <a
                  href="https://developers.google.com/terms/api-services-user-data-policy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#F4DE96] underline hover:text-white"
                >
                  Google API Services User Data Policy
                </a>
                , including the Limited Use requirements.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[#F4DE96]">
                5. Revoking Access &amp; Deleting Data
              </h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  Disconnect any active Google Sheet or sign out inside the app at any time.
                </li>
                <li>
                  Revoke Google permissions anytime at{' '}
                  <a
                    href="https://myaccount.google.com/permissions"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#F4DE96] underline hover:text-white"
                  >
                    myaccount.google.com/permissions
                  </a>
                  .
                </li>
                <li>
                  Delete local chats anytime from <strong className="text-[#F8FAFC]">Settings →
                  Local Chat History → Clear History</strong>.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[#F4DE96]">6. Contact</h2>
              <p>
                For privacy questions or data deletion requests regarding {appName}, please use the
                developer contact listed on the Google OAuth consent screen for this application.
              </p>
            </section>
          </div>
        ) : (
          <div className="space-y-6 text-sm leading-relaxed text-[#CBD5E1]">
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[#F4DE96]">1. Acceptance of Terms</h2>
              <p>
                By using {appName}, you agree to these Terms of Service and our{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('/privacy')}
                  className="text-[#F4DE96] underline hover:text-white"
                >
                  Privacy Policy
                </button>
                .
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[#F4DE96]">2. Use of the Service</h2>
              <p>
                {appName} provides voice and text AI assistance, optional website reading, local
                reminders/scheduling, and optional user-authorized Google Sheets features. You are
                responsible for reviewing any AI-generated response or proposed spreadsheet change
                before confirming it.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[#F4DE96]">
                3. User Control &amp; Confirmation
              </h2>
              <p>
                The application does not modify, add to, or clear your Google Sheets without your
                explicit confirmation action in the interface. You may disconnect Google access at
                any time.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[#F4DE96]">4. Disclaimer</h2>
              <p>
                AI outputs, live web summaries, and calculations are provided for informational
                convenience and should be double-checked for critical financial, legal, or medical
                decisions. The service is provided &ldquo;as is&rdquo; without warranties of
                uninterrupted availability.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[#F4DE96]">5. Acceptable Use</h2>
              <p>
                You agree not to misuse the app, attempt unauthorized access to other users&rsquo;
                data or app-owner controls, or submit unlawful content.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[#F4DE96]">6. Changes</h2>
              <p>
                We may update these terms as new features are added. Continued use of {appName}{' '}
                after updates take effect constitutes acceptance of the revised terms.
              </p>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

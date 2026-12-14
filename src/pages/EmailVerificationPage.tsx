import { ArrowLeft, CheckCircle2, MailCheck, RefreshCw, Send } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { EngiLogo } from '../components/EngiLogo';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../context/AuthContext';

interface Props {
  onBackToLogin: () => void;
}

export function EmailVerificationPage({ onBackToLogin }: Props) {
  const {
    firebaseUser,
    resendVerificationEmail,
    refreshVerificationStatus,
    changeUnverifiedEmail,
    logout,
  } = useAuth();

  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [showChangeEmail, setShowChangeEmail] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [updatingEmail, setUpdatingEmail] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const handleResend = async () => {
    if (resending || cooldown > 0) return;
    setResending(true);
    setFeedback(null);
    try {
      const res = await resendVerificationEmail();
      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok) setCooldown(45);
    } finally {
      setResending(false);
    }
  };

  const handleRefreshStatus = async () => {
    if (checking) return;
    setChecking(true);
    setFeedback(null);
    try {
      const resultStatus = await refreshVerificationStatus();
      if (resultStatus === 'unverified') {
        setFeedback({
          ok: false,
          text: 'Your email is still unverified. Open the verification link in your inbox (or spam folder), then click Refresh Verification Status again.',
        });
      }
    } finally {
      setChecking(false);
    }
  };

  const handleChangeEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (updatingEmail) return;
    setUpdatingEmail(true);
    setFeedback(null);
    try {
      const res = await changeUnverifiedEmail(newEmail, currentPassword || undefined);
      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok) {
        setShowChangeEmail(false);
        setNewEmail('');
        setCurrentPassword('');
      }
    } finally {
      setUpdatingEmail(false);
    }
  };

  const handleBackToLogin = async () => {
    await logout();
    onBackToLogin();
  };

  return (
    <div className="min-h-screen bg-[#090A0D] text-[#F2EBDD] flex flex-col justify-center px-4 py-10">
      <div className="max-w-lg w-full mx-auto space-y-6">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleBackToLogin}
            className="inline-flex items-center gap-2 text-xs text-[#A7A29A] hover:text-[#F2EBDD] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to login
          </button>
          <ThemeToggle showLabelOnMobile />
        </div>

        <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex items-start justify-between gap-4">
            <EngiLogo size={34} />
            <div className="w-10 h-10 rounded-xl bg-[#202124] border border-[#303034] flex items-center justify-center shrink-0">
              <MailCheck className="w-5 h-5 text-[#D6B15A]" />
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-mono uppercase tracking-wider text-[#D6B15A]">
              Email Verification Required
            </p>
            <h1 className="font-display text-2xl font-semibold text-[#F2EBDD]">
              Verify Your Email Address
            </h1>
            <p className="text-sm text-[#A7A29A] leading-relaxed">
              We sent a verification link to{' '}
              <span className="font-mono text-[#E8D19A]">{firebaseUser?.email || 'your email address'}</span>.
              Dashboard and course access remain locked until verification is confirmed.
            </p>
          </div>

          <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-2 text-xs text-[#A7A29A] leading-relaxed">
            <p className="text-[#F2EBDD] font-medium flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#D6B15A]" />
              Next steps
            </p>
            <p>1. Open the verification email in your inbox or spam/promotions folder.</p>
            <p>2. Click the confirmation link inside the email.</p>
            <p>3. Return here and press <strong className="text-[#F2EBDD]">Refresh Verification Status</strong>.</p>
          </div>

          {feedback && (
            <div
              role="status"
              className={`text-xs rounded-xl p-3.5 border leading-relaxed ${
                feedback.ok
                  ? 'bg-[#43A779]/10 border-[#43A779]/35 text-[#43A779]'
                  : 'bg-[#D69B44]/10 border-[#D69B44]/35 text-[#E8D19A]'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              onClick={handleRefreshStatus}
              disabled={checking}
              className="w-full py-3 px-4 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
              <span>{checking ? 'Checking Verification Status...' : 'Refresh Verification Status'}</span>
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleResend}
                disabled={resending || cooldown > 0}
                className="py-2.5 px-4 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs font-medium text-[#F2EBDD] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5 text-[#D6B15A]" />
                <span>
                  {cooldown > 0
                    ? `Resend in ${cooldown}s`
                    : resending
                    ? 'Sending...'
                    : 'Resend Verification Email'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowChangeEmail((prev) => !prev)}
                className="py-2.5 px-4 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs font-medium text-[#E8D19A] transition-colors cursor-pointer"
              >
                {showChangeEmail ? 'Cancel Email Change' : 'Change Email Address'}
              </button>
            </div>
          </div>

          {showChangeEmail && (
            <form
              onSubmit={handleChangeEmailSubmit}
              className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-3"
            >
              <p className="text-xs font-medium text-[#E8D19A]">
                Update your email address before verification
              </p>
              <div className="space-y-1">
                <label htmlFor="change-email-input" className="block text-[11px] text-[#A7A29A]">
                  New Email Address
                </label>
                <input
                  id="change-email-input"
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="new.email@example.com"
                  className="w-full bg-[#18191C] border border-[#303034] rounded-lg px-3 py-2 text-xs text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="change-email-password" className="block text-[11px] text-[#A7A29A]">
                  Current Password (if requested for security confirmation)
                </label>
                <input
                  id="change-email-password"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter current password"
                  className="w-full bg-[#18191C] border border-[#303034] rounded-lg px-3 py-2 text-xs text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
                />
              </div>
              <button
                type="submit"
                disabled={updatingEmail}
                className="w-full py-2 px-4 rounded-lg bg-[#202124] border border-[#D6B15A]/60 hover:border-[#D6B15A] text-xs font-semibold text-[#E8D19A] cursor-pointer"
              >
                {updatingEmail ? 'Sending Verification to New Email...' : 'Send Verification to New Email'}
              </button>
            </form>
          )}

          <div className="pt-2 border-t border-[#303034] flex items-center justify-between text-xs">
            <span className="text-[#A7A29A]">Wrong account?</span>
            <button
              type="button"
              onClick={handleBackToLogin}
              className="text-[#D6B15A] hover:text-[#E8D19A] font-semibold cursor-pointer"
            >
              Sign out &amp; Back to login
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

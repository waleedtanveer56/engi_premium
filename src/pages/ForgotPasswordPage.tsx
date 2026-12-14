import { ArrowLeft, KeyRound, Mail } from 'lucide-react';
import React, { useState } from 'react';
import { EngiLogo } from '../components/EngiLogo';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../context/AuthContext';

interface Props {
  onBackToLogin: () => void;
}

export function ForgotPasswordPage({ onBackToLogin }: Props) {
  const { sendPasswordReset } = useAuth();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await sendPasswordReset(email);
      setFeedback({ ok: res.ok, text: res.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#090A0D] text-[#F2EBDD] flex flex-col justify-center px-4 py-10">
      <div className="max-w-md w-full mx-auto space-y-6">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToLogin}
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
              <KeyRound className="w-5 h-5 text-[#D6B15A]" />
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-mono uppercase tracking-wider text-[#D6B15A]">
              Password Recovery
            </p>
            <h1 className="font-display text-2xl font-semibold text-[#F2EBDD]">
              Reset Your Password
            </h1>
            <p className="text-sm text-[#A7A29A] leading-relaxed">
              Enter your registered email address and we will send you a secure password reset link.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="reset-email" className="block text-xs font-medium text-[#E8D19A]">
                Registered Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#A7A29A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@example.com"
                  className="w-full bg-[#111214] border border-[#303034] rounded-xl pl-10 pr-4 py-3 text-sm text-[#F2EBDD] placeholder-[#A7A29A]/60 focus:outline-none focus:border-[#D6B15A]"
                />
              </div>
            </div>

            {feedback && (
              <div
                role="status"
                className={`text-xs rounded-xl p-3.5 border leading-relaxed ${
                  feedback.ok
                    ? 'bg-[#43A779]/10 border-[#43A779]/35 text-[#43A779]'
                    : 'bg-[#CF6666]/10 border-[#CF6666]/35 text-[#CF6666]'
                }`}
              >
                {feedback.text}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? 'Sending Reset Link...' : 'Send Password Reset Email'}
            </button>
          </form>

          <div className="pt-2 border-t border-[#303034] text-center">
            <button
              type="button"
              onClick={onBackToLogin}
              className="text-xs text-[#D6B15A] hover:text-[#E8D19A] font-semibold cursor-pointer"
            >
              Return to Sign In
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

import { ArrowLeft, ArrowRight, Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react';
import React, { useState } from 'react';
import { EngiLogo } from '../components/EngiLogo';
import { ThemeToggle } from '../components/ThemeToggle';
import { OFFICIAL_ICAP_ECS_GUIDE } from '../content/modules';
import { useAuth } from '../context/AuthContext';

interface Props {
  onGoForgotPassword: () => void;
  onBackToLanding: () => void;
}

export function LoginPage({ onGoForgotPassword, onBackToLanding }: Props) {
  const { loginWithEmail, authError, clearAuthError } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAuthError();
    setLocalError(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setLocalError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      await loginWithEmail(trimmedEmail, password);
    } finally {
      setSubmitting(false);
    }
  };

  const displayError = localError || authError;

  return (
    <div className="min-h-screen bg-[#090A0D] text-[#F2EBDD] flex flex-col justify-center px-4 py-10">
      <div className="max-w-md w-full mx-auto space-y-6">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToLanding}
            className="inline-flex items-center gap-2 text-xs text-[#A7A29A] hover:text-[#F2EBDD] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to overview
          </button>
          <ThemeToggle showLabelOnMobile />
        </div>

        <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="space-y-3">
            <EngiLogo size={36} />
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-[#D6B15A]">
                Verified Student Portal
              </p>
              <h1 className="font-display text-2xl font-semibold text-[#F2EBDD] mt-1">
                Sign In to Engi Premium
              </h1>
              <p className="text-sm text-[#A7A29A] mt-1 leading-relaxed">
                Sign in with your approved email address and password.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="block text-xs font-medium text-[#E8D19A]">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#A7A29A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setLocalError(null);
                    clearAuthError();
                  }}
                  placeholder="student@example.com"
                  className="w-full bg-[#111214] border border-[#303034] rounded-xl pl-10 pr-4 py-3 text-sm text-[#F2EBDD] placeholder-[#A7A29A]/60 focus:outline-none focus:border-[#D6B15A]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="block text-xs font-medium text-[#E8D19A]">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    clearAuthError();
                    onGoForgotPassword();
                  }}
                  className="text-xs text-[#D6B15A] hover:text-[#E8D19A] cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#A7A29A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setLocalError(null);
                    clearAuthError();
                  }}
                  placeholder="Enter your password"
                  className="w-full bg-[#111214] border border-[#303034] rounded-xl pl-10 pr-11 py-3 text-sm text-[#F2EBDD] placeholder-[#A7A29A]/60 focus:outline-none focus:border-[#D6B15A]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#A7A29A] hover:text-[#F2EBDD] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {displayError && (
              <div
                role="alert"
                className="text-xs text-[#CF6666] bg-[#CF6666]/10 border border-[#CF6666]/35 rounded-xl p-3 leading-relaxed"
              >
                {displayError}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{submitting ? 'Signing In...' : 'Sign In'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="flex items-start gap-2.5 bg-[#111214] border border-[#303034] rounded-xl p-3.5 text-xs text-[#A7A29A] leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-[#43A779] shrink-0 mt-0.5" />
            <span>
              Your study records remain stored privately on this device and are isolated to your authenticated account.
            </span>
          </div>
        </div>

        <p className="text-[11px] text-[#A7A29A] text-center leading-relaxed">
          {OFFICIAL_ICAP_ECS_GUIDE.disclaimer}
        </p>
      </div>
    </div>
  );
}

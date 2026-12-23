import { CheckCircle2, KeyRound, Laptop, LogOut, ShieldCheck } from 'lucide-react';
import React, { useState } from 'react';
import { EngiLogo } from '../components/EngiLogo';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../context/AuthContext';

interface Props {
  onSignedOut: () => void;
}

export function DeviceRegistrationPage({ onSignedOut }: Props) {
  const { firebaseUser, deviceInfo, registerCurrentDevice, logout } = useAuth();
  const [enrollmentCode, setEnrollmentCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const requireCode = Boolean(deviceInfo?.requireEnrollmentCode);
  const cryptoSupported = deviceInfo?.cryptoSupported !== false;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !cryptoSupported) return;
    if (requireCode && !enrollmentCode.trim()) {
      setErrorMsg('Please enter the one-time device activation code provided by your administrator.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await registerCurrentDevice(enrollmentCode.trim() || undefined);
      if (!res.ok) {
        setErrorMsg(res.message || 'Unable to register this device. Please double-check your code.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    onSignedOut();
  };

  return (
    <div className="min-h-screen bg-[#090A0D] text-[#F2EBDD] flex flex-col justify-center px-4 py-10">
      <div className="max-w-lg w-full mx-auto space-y-6">
        <div className="flex justify-end">
          <ThemeToggle showLabelOnMobile />
        </div>
        <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex items-start justify-between gap-4">
            <EngiLogo size={34} />
            <div className="w-10 h-10 rounded-xl bg-[#D6B15A]/12 border border-[#D6B15A]/35 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-[#D6B15A]" />
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-mono uppercase tracking-wider text-[#D6B15A]">
              Single-Device Protection
            </p>
            <h1 className="font-display text-2xl font-semibold text-[#F2EBDD]">
              Register Your Device
            </h1>
            <p className="text-sm text-[#A7A29A] leading-relaxed">
              Your Engi Premium licence is assigned to one browser installation at a time. Registering links a hardware-backed security key stored privately in this browser to your account.
            </p>
          </div>

          <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#A7A29A]">Student Account</span>
              <span className="font-mono text-[#E8D19A] break-all text-right">
                {firebaseUser?.email || 'Verified student'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#303034]">
              <span className="text-[#A7A29A] inline-flex items-center gap-1.5">
                <Laptop className="w-3.5 h-3.5" />
                This Browser / Device
              </span>
              <span className="text-[#F2EBDD] font-medium text-right">
                {deviceInfo?.detectedDeviceLabel || 'Current browser'}
              </span>
            </div>
          </div>

          {!cryptoSupported && (
            <div
              role="alert"
              className="text-xs rounded-xl p-3.5 border bg-[#CF6666]/10 border-[#CF6666]/35 text-[#CF6666] leading-relaxed"
            >
              {deviceInfo?.compatibilityError ||
                'This browser does not support required Web Crypto and IndexedDB security storage. Please use a modern Chrome, Safari, Edge, or Firefox browser.'}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {(requireCode || deviceInfo?.hasPendingEnrollmentCode) && (
              <div className="space-y-1.5">
                <label htmlFor="device-enrollment-code" className="block text-xs text-[#E8D19A]">
                  One-Time Activation Code {requireCode ? '(required)' : '(if provided by admin)'}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#A7A29A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="device-enrollment-code"
                    type="text"
                    value={enrollmentCode}
                    onChange={(e) => setEnrollmentCode(e.target.value.toUpperCase())}
                    placeholder="XXXX-XXXX-XXXX"
                    autoComplete="one-time-code"
                    className="w-full bg-[#111214] border border-[#303034] rounded-xl pl-10 pr-4 py-2.5 text-sm font-mono tracking-wider text-[#F2EBDD] placeholder-[#A7A29A]/60 focus:outline-none focus:border-[#D6B15A]"
                  />
                </div>
                <p className="text-xs text-[#A7A29A]">
                  Ask your Engi Premium administrator if you have not received your single-use activation code.
                </p>
              </div>
            )}

            <ul className="space-y-1.5 text-xs text-[#A7A29A]">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#43A779] mt-0.5 shrink-0" />
                <span>Avoid using incognito/private windows, which clear your browser key on close.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#43A779] mt-0.5 shrink-0" />
                <span>Do not clear site data without exporting your study progress backup first.</span>
              </li>
            </ul>

            {errorMsg && (
              <div
                role="alert"
                className="text-xs rounded-xl p-3 border bg-[#CF6666]/10 border-[#CF6666]/35 text-[#CF6666]"
              >
                {errorMsg}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <button
                type="submit"
                disabled={submitting || !cryptoSupported}
                className="flex-1 py-3 px-4 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{submitting ? 'Registering Device...' : 'Register This Device'}</span>
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="flex-1 py-3 px-4 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-sm font-medium text-[#F2EBDD] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4 text-[#A7A29A]" />
                <span>Sign Out</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

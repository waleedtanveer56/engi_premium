import { KeyRound, LogOut, RefreshCw, ShieldQuestion } from 'lucide-react';
import { useState } from 'react';
import { EngiLogo } from '../components/EngiLogo';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../context/AuthContext';

interface Props {
  onSignedOut: () => void;
}

export function DeviceLostPage({ onSignedOut }: Props) {
  const { denialInfo, deviceInfo, firebaseUser, recheckApproval, logout } = useAuth();
  const [checking, setChecking] = useState(false);

  const email = denialInfo?.email || firebaseUser?.email || 'your account';
  const registeredLabel =
    denialInfo?.registeredDeviceLabel || deviceInfo?.registeredDeviceLabel || 'Registered browser';

  const handleRecheck = async () => {
    if (checking) return;
    setChecking(true);
    try {
      await recheckApproval();
    } finally {
      setChecking(false);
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
            <div className="w-10 h-10 rounded-xl bg-[#D69B44]/12 border border-[#D69B44]/35 flex items-center justify-center shrink-0">
              <ShieldQuestion className="w-5 h-5 text-[#D69B44]" />
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-mono uppercase tracking-wider text-[#D69B44]">
              Browser Security Key Missing
            </p>
            <h1 className="font-display text-2xl font-semibold text-[#F2EBDD]">
              Unable to Verify This Browser
            </h1>
            <p className="text-sm text-[#A7A29A] leading-relaxed">
              Your account is already linked to a registered security key, but this browser no longer holds it. This usually happens if browser site data was cleared, you opened an incognito window, or you switched browsers/devices.
            </p>
          </div>

          <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#A7A29A]">Account</span>
              <span className="font-mono text-[#E8D19A] break-all text-right">{email}</span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#303034]">
              <span className="text-[#A7A29A]">Previously Registered</span>
              <span className="text-[#F2EBDD] font-medium text-right">{registeredLabel}</span>
            </div>
          </div>

          <div className="text-xs text-[#A7A29A] leading-relaxed space-y-1.5">
            <p className="text-[#F2EBDD] font-medium inline-flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-[#D6B15A]" />
              How to restore access
            </p>
            <p>
              For your security, cleared keys cannot reset themselves automatically. Ask your Engi Premium course administrator to reset your device registration and send you a fresh activation code. Once reset, click <strong className="text-[#F2EBDD]">Check Status</strong> below.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              type="button"
              onClick={handleRecheck}
              disabled={checking}
              className="flex-1 py-3 px-4 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
              <span>{checking ? 'Checking...' : 'Check Status'}</span>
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
        </div>
      </div>
    </div>
  );
}

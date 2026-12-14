import { LogOut, RefreshCw, ShieldX } from 'lucide-react';
import { useState } from 'react';
import { EngiLogo } from '../components/EngiLogo';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../context/AuthContext';

interface Props {
  onSignedOut: () => void;
}

export function AccessDeniedPage({ onSignedOut }: Props) {
  const { denialInfo, firebaseUser, recheckApproval, logout } = useAuth();
  const [checking, setChecking] = useState(false);

  const code = denialInfo?.code || 'EMAIL_NOT_APPROVED';
  const email = denialInfo?.email || firebaseUser?.email || 'your account';

  const heading =
    code === 'ACCESS_REVOKED'
      ? 'Course Access Revoked'
      : code === 'ACCOUNT_DISABLED'
      ? 'Account Disabled'
      : 'Student Approval Required';

  const explanation =
    denialInfo?.message ||
    'Your email address is verified, but it has not been approved by the Engi Premium course administrator yet.';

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
            <div className="w-10 h-10 rounded-xl bg-[#CF6666]/10 border border-[#CF6666]/35 flex items-center justify-center shrink-0">
              <ShieldX className="w-5 h-5 text-[#CF6666]" />
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-mono uppercase tracking-wider text-[#CF6666]">
              Access Restricted · {code}
            </p>
            <h1 className="font-display text-2xl font-semibold text-[#F2EBDD]">{heading}</h1>
            <p className="text-sm text-[#A7A29A] leading-relaxed">{explanation}</p>
          </div>

          <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-1.5 text-xs">
            <p className="text-[#A7A29A]">Authenticated &amp; Verified Email</p>
            <p className="font-mono text-sm text-[#E8D19A] break-all">{email}</p>
          </div>

          <div className="text-xs text-[#A7A29A] leading-relaxed space-y-1.5">
            <p className="text-[#F2EBDD] font-medium">How to gain access</p>
            <p>
              Ask your Engi Premium course administrator to approve{' '}
              <span className="font-mono text-[#F2EBDD]">{email}</span> in the student allowlist. Once approved, click{' '}
              <strong className="text-[#F2EBDD]">Re-check Approval Status</strong> below.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            {code !== 'ACCOUNT_DISABLED' && (
              <button
                type="button"
                onClick={handleRecheck}
                disabled={checking}
                className="flex-1 py-3 px-4 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
                <span>{checking ? 'Checking...' : 'Re-check Approval Status'}</span>
              </button>
            )}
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

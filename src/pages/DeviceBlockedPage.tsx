import { Clock, Laptop, LogOut, ShieldAlert } from 'lucide-react';
import { EngiLogo } from '../components/EngiLogo';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../context/AuthContext';

interface Props {
  onSignedOut: () => void;
}

export function DeviceBlockedPage({ onSignedOut }: Props) {
  const { denialInfo, deviceInfo, firebaseUser, logout } = useAuth();
  const email = denialInfo?.email || firebaseUser?.email || 'your account';
  const registeredLabel =
    denialInfo?.registeredDeviceLabel || deviceInfo?.registeredDeviceLabel || 'Another registered browser';
  const lastActiveRaw = denialInfo?.lastActiveAt || deviceInfo?.lastActiveAt;
  const lastActiveLabel = lastActiveRaw
    ? new Date(lastActiveRaw).toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : null;

  const handleSignOut = async () => {
    await logout();
    onSignedOut();
  };

  const code = denialInfo?.code || 'DEVICE_MISMATCH';
  const copyByCode: Record<string, { kicker: string; heading: string; body: string }> = {
    DEVICE_ALREADY_REGISTERED: {
      kicker: 'Device Verification Blocked',
      heading: 'This account is already registered on another device.',
      body: 'To protect course licences against account sharing, each Engi Premium student account is locked to one registered browser installation.',
    },
    DEVICE_MISMATCH: {
      kicker: 'Device Verification Blocked',
      heading: 'This account is already registered on another device.',
      body: 'This browser does not match the browser originally registered for your account. Sign in from your registered device or request an administrator reset.',
    },
    DEVICE_PROOF_INVALID: {
      kicker: 'Verification Failed',
      heading: 'This browser could not verify your account security key.',
      body: 'The cryptographic check did not match your registered browser. Please use your registered browser or contact the administrator for a reset.',
    },
    SESSION_REPLACED: {
      kicker: 'Session Signed Out',
      heading: 'Your active session was replaced by another sign-in.',
      body: 'Only one active study session is allowed per account. Sign out and sign back in from your registered browser to continue.',
    },
    CRYPTO_UNSUPPORTED: {
      kicker: 'Browser Compatibility',
      heading: 'Your browser cannot verify device security.',
      body: 'Please open Engi Premium in an up-to-date Chrome, Safari, Edge, or Firefox browser with site storage enabled.',
    },
  };
  const copy = copyByCode[code] || {
    kicker: 'Device Verification Blocked',
    heading: 'Access from this browser is not authorized.',
    body: 'Each Engi Premium student account is protected by single-device verification. Please use your registered browser or contact your administrator.',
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
              <ShieldAlert className="w-5 h-5 text-[#CF6666]" />
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-mono uppercase tracking-wider text-[#CF6666]">
              {copy.kicker}
            </p>
            <h1 className="font-display text-2xl font-semibold text-[#F2EBDD]">
              {copy.heading}
            </h1>
            <p className="text-sm text-[#A7A29A] leading-relaxed">
              {copy.body}
            </p>
          </div>

          <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#A7A29A]">Account</span>
              <span className="font-mono text-[#E8D19A] break-all text-right">{email}</span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#303034]">
              <span className="text-[#A7A29A] inline-flex items-center gap-1.5">
                <Laptop className="w-3.5 h-3.5" />
                Registered Device
              </span>
              <span className="text-[#F2EBDD] font-medium text-right">{registeredLabel}</span>
            </div>
            {lastActiveLabel && (
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#303034]">
                <span className="text-[#A7A29A] inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  Last Active
                </span>
                <span className="text-[#A7A29A] text-right">{lastActiveLabel}</span>
              </div>
            )}
          </div>

          <div className="text-xs text-[#A7A29A] leading-relaxed space-y-1.5">
            <p className="text-[#F2EBDD] font-medium">Switched phones or laptops?</p>
            <p>
              Please sign in from your registered device, or contact the Engi Premium course administrator to reset your device registration and issue a fresh one-time activation code.
            </p>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            className="w-full py-3 px-4 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}

import { Download, Smartphone, WifiOff, X, CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { EngiLogo } from './EngiLogo';

interface Props {
  open: boolean;
  canPromptInstall: boolean;
  isIOS: boolean;
  isStandalone: boolean;
  onInstall: () => Promise<'accepted' | 'dismissed' | 'manual'>;
  onLater: () => void;
}

export function InstallAppModal({
  open,
  canPromptInstall,
  isIOS,
  isStandalone,
  onInstall,
  onLater,
}: Props) {
  const [showManualSteps, setShowManualSteps] = useState(false);
  const [installedNow, setInstalledNow] = useState(false);

  if (!open || isStandalone) return null;

  const handleInstallClick = async () => {
    const result = await onInstall();
    if (result === 'accepted') {
      setInstalledNow(true);
      setTimeout(() => onLater(), 1200);
    } else if (result === 'manual') {
      setShowManualSteps(true);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-modal-title"
    >
      <div className="relative w-full max-w-md bg-[#18191C] border border-[#303034] rounded-2xl p-6 sm:p-7 shadow-2xl space-y-5">
        <button
          type="button"
          onClick={onLater}
          aria-label="Close install prompt"
          className="absolute top-4 right-4 p-2 rounded-lg text-[#A7A29A] hover:text-[#F2EBDD] hover:bg-[#202124] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3">
          <EngiLogo size={36} />
        </div>

        <div className="space-y-2">
          <h2 id="install-modal-title" className="font-display text-2xl font-semibold text-[#F2EBDD] tracking-tight">
            Take Engi Premium Anywhere.
          </h2>
          <p className="text-sm text-[#A7A29A] leading-relaxed">
            Install Engi Premium on your phone or desktop for distraction-free study, instant home-screen launch, and offline access to all 34 lectures and fixed-answer drills.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2.5 bg-[#111214] border border-[#303034] rounded-xl p-4 text-xs text-[#F2EBDD]">
          <div className="flex items-center gap-2.5">
            <Smartphone className="w-4 h-4 text-[#D6B15A] shrink-0" />
            <span>Launches full-screen like a native study app</span>
          </div>
          <div className="flex items-center gap-2.5">
            <WifiOff className="w-4 h-4 text-[#D6B15A] shrink-0" />
            <span>Study lectures and Core/Reading drills offline</span>
          </div>
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#43A779] shrink-0" />
            <span>Progress saved privately on your device</span>
          </div>
        </div>

        {installedNow ? (
          <div className="rounded-xl bg-[#43A779]/15 border border-[#43A779]/40 p-3.5 text-sm text-[#43A779] font-medium text-center">
            Engi Premium installation initiated. Welcome aboard!
          </div>
        ) : showManualSteps || (!canPromptInstall && isIOS) ? (
          <div className="rounded-xl bg-[#111214] border border-[#303034] p-4 space-y-2 text-xs text-[#A7A29A]">
            <p className="text-[#E8D19A] font-medium">
              {isIOS ? 'Install on iPhone / iPad (Safari):' : 'Install from your browser menu:'}
            </p>
            {isIOS ? (
              <ol className="list-decimal list-inside space-y-1">
                <li>Tap the <strong className="text-[#F2EBDD]">Share</strong> button in Safari.</li>
                <li>Scroll down and tap <strong className="text-[#F2EBDD]">Add to Home Screen</strong>.</li>
                <li>Tap <strong className="text-[#F2EBDD]">Add</strong> in the top-right corner.</li>
              </ol>
            ) : (
              <ol className="list-decimal list-inside space-y-1">
                <li>Open your browser menu (three dots or address-bar install icon).</li>
                <li>Select <strong className="text-[#F2EBDD]">Install Engi Premium</strong> or <strong className="text-[#F2EBDD]">Add to Home Screen</strong>.</li>
              </ol>
            )}
            <p className="pt-1 text-[#A7A29A]">You can also install any time from Profile & Settings.</p>
          </div>
        ) : null}

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleInstallClick}
            className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Install App
          </button>
          <button
            type="button"
            onClick={onLater}
            className="flex-1 py-2.5 px-4 rounded-lg bg-[#202124] border border-[#303034] text-[#F2EBDD] font-medium text-sm hover:bg-[#2A2B30] transition-colors cursor-pointer"
          >
            Maybe Later
          </button>
        </div>
      </div>
    </div>
  );
}

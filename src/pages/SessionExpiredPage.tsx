import { ArrowRight, Clock } from 'lucide-react';
import { EngiLogo } from '../components/EngiLogo';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../context/AuthContext';

interface Props {
  onGoLogin: () => void;
  onGoLanding: () => void;
}

export function SessionExpiredPage({ onGoLogin, onGoLanding }: Props) {
  const { denialInfo } = useAuth();

  return (
    <div className="min-h-screen bg-[#090A0D] text-[#F2EBDD] flex flex-col justify-center px-4 py-10">
      <div className="max-w-md w-full mx-auto space-y-6">
        <div className="flex justify-end">
          <ThemeToggle showLabelOnMobile />
        </div>
        <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex items-start justify-between gap-4">
            <EngiLogo size={34} />
            <div className="w-10 h-10 rounded-xl bg-[#D69B44]/10 border border-[#D69B44]/35 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5 text-[#D69B44]" />
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-mono uppercase tracking-wider text-[#D69B44]">
              Session Locked
            </p>
            <h1 className="font-display text-2xl font-semibold text-[#F2EBDD]">
              Your Session Has Expired
            </h1>
            <p className="text-sm text-[#A7A29A] leading-relaxed">
              {denialInfo?.message ||
                'For your account security, protected course data has been locked and cleared from memory. Please sign in again to continue studying.'}
            </p>
          </div>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={onGoLogin}
              className="w-full py-3 px-4 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Sign In Again</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onGoLanding}
              className="w-full py-2.5 px-4 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs font-medium text-[#A7A29A] hover:text-[#F2EBDD] transition-colors cursor-pointer"
            >
              Return to Overview
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

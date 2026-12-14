import { ShieldAlert } from 'lucide-react';
import React from 'react';
import { useAuth } from '../context/AuthContext';

interface ProtectedRouteProps {
  requireAdmin?: boolean;
  fallback?: React.ReactNode;
  onBackToDashboard?: () => void;
  children: React.ReactNode;
}

export function ProtectedRoute({
  requireAdmin = false,
  fallback = null,
  onBackToDashboard,
  children,
}: ProtectedRouteProps) {
  const { status, session } = useAuth();

  if (status === 'loading') {
    return (
      <div className="min-h-screen bg-[#090A0D] text-[#F2EBDD] flex items-center justify-center p-6">
        <div className="text-center space-y-3 max-w-sm">
          <div className="w-9 h-9 rounded-full border-2 border-[#D6B15A] border-t-transparent animate-spin mx-auto" />
          <p className="font-display text-lg text-[#F2EBDD]">Verifying Student Access</p>
          <p className="text-xs text-[#A7A29A]">
            Confirming your verified email and approved student status...
          </p>
        </div>
      </div>
    );
  }

  if (status !== 'authorized' || !session?.approved) {
    return <>{fallback}</>;
  }

  if (requireAdmin && !session.isAdmin) {
    return (
      <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-8 max-w-lg mx-auto my-12 text-center space-y-4">
        <ShieldAlert className="w-8 h-8 text-[#CF6666] mx-auto" />
        <h2 className="font-display text-2xl text-[#F2EBDD]">Administrator Access Required</h2>
        <p className="text-sm text-[#A7A29A] leading-relaxed">
          This area is restricted to authorized Engi Premium course administrators. Your student account cannot modify allowlist permissions.
        </p>
        {onBackToDashboard && (
          <button
            type="button"
            onClick={onBackToDashboard}
            className="px-5 py-2.5 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] cursor-pointer"
          >
            Return to Dashboard
          </button>
        )}
      </div>
    );
  }

  return <>{children}</>;
}

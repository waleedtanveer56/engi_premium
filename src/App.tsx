import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import type { AppRoute } from './components/AppShell';
import { ProtectedRoute } from './components/ProtectedRoute';
import { useAuth } from './context/AuthContext';
import { AccessDeniedPage } from './pages/AccessDeniedPage';
import { DeviceBlockedPage } from './pages/DeviceBlockedPage';
import { DeviceLostPage } from './pages/DeviceLostPage';
import { DeviceRegistrationPage } from './pages/DeviceRegistrationPage';
import { EmailVerificationPage } from './pages/EmailVerificationPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import type { PracticeMode } from './pages/PracticeArenaPage';
import { SessionExpiredPage } from './pages/SessionExpiredPage';
import type { VocabularyLibraryTab } from './pages/VocabularyLibraryPage';
import { cancelGlobalSpeech } from './services/speechService';
import type { VocabularyStatusFilter } from './services/vocabularyService';
import type {
  VocabularyCategory,
  VocabularyPracticeFormat,
  VocabularyPracticePool,
} from './types';

const ProtectedWorkspace = lazy(() => import('./components/ProtectedWorkspace'));

export interface VocabularyLaunchOptions {
  tab?: VocabularyLibraryTab;
  category?: VocabularyCategory | 'all';
  statusFilter?: VocabularyStatusFilter;
  practiceFormat?: VocabularyPracticeFormat;
  practicePool?: VocabularyPracticePool;
  focusWordId?: string;
  query?: string;
}

type PublicView = 'landing' | 'login' | 'forgot-password';

interface ParsedPath {
  kind: 'public' | 'auth_state' | 'protected';
  publicView?: PublicView;
  authView?: 'verify-email' | 'access-denied' | 'session-expired';
  appRoute?: AppRoute;
  lessonId?: number;
  examId?: string;
}

const PROTECTED_ROUTE_SEGMENTS: Record<string, AppRoute> = {
  dashboard: 'dashboard',
  course: 'course',
  vocabulary: 'vocabulary',
  'knowledge-base': 'knowledge-base',
  'video-library': 'video-library',
  practice: 'practice',
  assessments: 'assessments',
  'writing-workshop': 'writing-workshop',
  errors: 'errors',
  'study-plan': 'study-plan',
  profile: 'profile',
  admin: 'admin',
};

function parsePathname(pathname: string): ParsedPath {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/') return { kind: 'public', publicView: 'landing' };
  if (clean === '/login' || clean === '/register') return { kind: 'public', publicView: 'login' };
  if (clean === '/forgot-password') return { kind: 'public', publicView: 'forgot-password' };
  if (clean === '/verify-email') return { kind: 'auth_state', authView: 'verify-email' };
  if (clean === '/access-denied') return { kind: 'auth_state', authView: 'access-denied' };
  if (clean === '/session-expired') return { kind: 'auth_state', authView: 'session-expired' };

  const parts = clean.slice(1).split('/');
  if (parts[0] === 'lesson') {
    const id = Number(parts[1]);
    return {
      kind: 'protected',
      appRoute: 'lesson',
      lessonId: Number.isInteger(id) && id >= 1 && id <= 34 ? id : 1,
    };
  }
  if (parts[0] === 'exam') {
    return {
      kind: 'protected',
      appRoute: 'exam',
      examId: parts[1] || 'mock-1',
    };
  }
  const matched = PROTECTED_ROUTE_SEGMENTS[parts[0]];
  if (matched) {
    return { kind: 'protected', appRoute: matched };
  }
  return { kind: 'public', publicView: 'landing' };
}

function buildPathForRoute(route: AppRoute, param?: string | number): string {
  if (route === 'lesson') return `/lesson/${typeof param === 'number' ? param : 1}`;
  if (route === 'exam') return `/exam/${typeof param === 'string' ? param : 'mock-1'}`;
  return `/${route}`;
}

function pushBrowserPath(path: string, replace = false) {
  if (typeof window === 'undefined') return;
  if (window.location.pathname === path) return;
  if (replace) {
    window.history.replaceState(null, '', path);
  } else {
    window.history.pushState(null, '', path);
  }
}

export default function App() {
  const { status, session, denialInfo, recheckApproval, logout, clearAuthError } = useAuth();

  const initialParsed = parsePathname(
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );

  const [publicView, setPublicView] = useState<PublicView>(
    initialParsed.publicView ?? (initialParsed.kind === 'protected' ? 'login' : 'landing')
  );
  const [wantsWorkspace, setWantsWorkspace] = useState<boolean>(
    initialParsed.kind === 'protected'
  );
  const [route, setRoute] = useState<AppRoute>(initialParsed.appRoute ?? 'dashboard');
  const [activeLessonId, setActiveLessonId] = useState<number>(initialParsed.lessonId ?? 1);
  const [activeExamId, setActiveExamId] = useState<string>(initialParsed.examId ?? 'mock-1');
  const [practiceMode, setPracticeMode] = useState<PracticeMode>('grammar');

  const [kbQuery, setKbQuery] = useState<string>('');
  const [kbArticleId, setKbArticleId] = useState<string | undefined>(undefined);
  const [vocabLaunch, setVocabLaunch] = useState<VocabularyLaunchOptions & { launchKey: number }>({
    tab: 'browse',
    category: 'all',
    statusFilter: 'all',
    practiceFormat: 'mixed-ecs',
    practicePool: 'all',
    launchKey: 0,
  });

  // Sync browser back/forward history
  useEffect(() => {
    const onPopState = () => {
      cancelGlobalSpeech();
      const parsed = parsePathname(window.location.pathname);
      if (parsed.kind === 'public' && parsed.publicView) {
        setPublicView(parsed.publicView);
        if (parsed.publicView === 'landing') {
          setWantsWorkspace(false);
        }
      } else if (parsed.kind === 'protected' && parsed.appRoute) {
        setRoute(parsed.appRoute);
        if (parsed.lessonId) setActiveLessonId(parsed.lessonId);
        if (parsed.examId) setActiveExamId(parsed.examId);
        setWantsWorkspace(true);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Lock protected local navigation state whenever user leaves authorized state
  useEffect(() => {
    if (status === 'unauthenticated' || status === 'session_expired' || status === 'access_denied') {
      setKbQuery('');
      setKbArticleId(undefined);
    }
    if (status === 'authorized' && publicView !== 'landing') {
      setWantsWorkspace(true);
      pushBrowserPath(
        buildPathForRoute(route, route === 'lesson' ? activeLessonId : activeExamId),
        true
      );
    }
  }, [status, publicView, route, activeLessonId, activeExamId]);

  const navigatePublic = useCallback(
    (next: PublicView) => {
      cancelGlobalSpeech();
      clearAuthError();
      setPublicView(next);
      setWantsWorkspace(false);
      pushBrowserPath(next === 'landing' ? '/' : `/${next}`);
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    },
    [clearAuthError]
  );

  const handleNavigate = useCallback((nextRoute: AppRoute, param?: string | number) => {
    cancelGlobalSpeech();
    if (nextRoute === 'lesson' && typeof param === 'number') {
      setActiveLessonId(param);
    } else if (nextRoute === 'exam' && typeof param === 'string') {
      setActiveExamId(param);
    } else if (nextRoute === 'knowledge-base') {
      setKbQuery('');
      setKbArticleId(undefined);
    } else if (nextRoute === 'vocabulary') {
      setVocabLaunch((prev) => ({
        tab: 'browse',
        category: 'all',
        statusFilter: 'all',
        practiceFormat: 'mixed-ecs',
        practicePool: 'all',
        launchKey: prev.launchKey + 1,
      }));
    }
    setRoute(nextRoute);
    setWantsWorkspace(true);
    pushBrowserPath(buildPathForRoute(nextRoute, param));
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const handleOpenKnowledgeBase = useCallback((query?: string, articleId?: string) => {
    cancelGlobalSpeech();
    setKbQuery(query || '');
    setKbArticleId(articleId);
    setRoute('knowledge-base');
    setWantsWorkspace(true);
    pushBrowserPath('/knowledge-base');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const handleOpenVocabulary = useCallback((options: VocabularyLaunchOptions = {}) => {
    cancelGlobalSpeech();
    setVocabLaunch((prev) => ({
      tab: options.tab ?? 'browse',
      category: options.category ?? 'all',
      statusFilter: options.statusFilter ?? 'all',
      practiceFormat: options.practiceFormat ?? 'mixed-ecs',
      practicePool: options.practicePool ?? 'all',
      focusWordId: options.focusWordId,
      query: options.query ?? '',
      launchKey: prev.launchKey + 1,
    }));
    setRoute('vocabulary');
    setWantsWorkspace(true);
    pushBrowserPath('/vocabulary');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const handleLaunchPractice = useCallback((mode: PracticeMode) => {
    cancelGlobalSpeech();
    setPracticeMode(mode);
    setRoute('practice');
    setWantsWorkspace(true);
    pushBrowserPath('/practice');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  // 1. Always show verification loading screen during auth/allowlist handshake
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

  // 2. Hard gate: unverified Firebase accounts cannot bypass the Email Verification screen
  if (status === 'unverified') {
    return (
      <EmailVerificationPage
        onBackToLogin={() => navigatePublic('login')}
      />
    );
  }

  // 3. Hard gate: verified but unapproved, revoked, or disabled accounts
  if (status === 'access_denied') {
    return (
      <AccessDeniedPage
        onSignedOut={() => navigatePublic('login')}
      />
    );
  }

  // 4. Hard gate: expired or invalidated tokens
  if (status === 'session_expired') {
    return (
      <SessionExpiredPage
        onGoLogin={() => navigatePublic('login')}
        onGoLanding={() => navigatePublic('landing')}
      />
    );
  }

  // 4b. Hard gate: single-device registration required
  if (status === 'device_registration_required') {
    return <DeviceRegistrationPage onSignedOut={() => navigatePublic('login')} />;
  }

  // 4c. Hard gate: account already registered to a different device/key
  if (status === 'device_blocked') {
    return <DeviceBlockedPage onSignedOut={() => navigatePublic('login')} />;
  }

  // 4d. Hard gate: local browser key missing (e.g. cleared site data or incognito)
  if (status === 'device_lost') {
    return <DeviceLostPage onSignedOut={() => navigatePublic('login')} />;
  }

  // 4e. Transient backend verification outage (fail-closed but retryable)
  if (status === 'service_unavailable') {
    return (
      <div className="min-h-screen bg-[#090A0D] text-[#F2EBDD] flex items-center justify-center px-4 py-10">
        <div className="max-w-md w-full bg-[#18191C] border border-[#303034] rounded-2xl p-6 sm:p-8 space-y-5 text-center">
          <p className="text-xs font-mono uppercase tracking-wider text-[#D69B44]">
            Verification Temporarily Unavailable
          </p>
          <h1 className="font-display text-2xl font-semibold text-[#F2EBDD]">
            Unable to Complete Security Check
          </h1>
          <p className="text-sm text-[#A7A29A] leading-relaxed">
            {denialInfo?.message ||
              'Our verification service could not be reached right now. Your account and progress are safe — please try again in a moment.'}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              type="button"
              onClick={() => void recheckApproval()}
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] cursor-pointer"
            >
              Try Again
            </button>
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigatePublic('login');
              }}
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-sm font-medium text-[#F2EBDD] cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 5. Authorized student wants landing page overview explicitly
  if (status === 'authorized' && session?.approved && !wantsWorkspace && publicView === 'landing') {
    return (
      <LandingPage
        isAuthenticated
        onSignIn={() => handleNavigate('dashboard')}
        onOpenApp={() => {
          setPublicView('login');
          handleNavigate(route);
        }}
      />
    );
  }

  // 6. Unauthenticated user or direct route attempt to a protected route
  if (status !== 'authorized') {
    if (wantsWorkspace || publicView === 'login') {
      return (
        <ProtectedRoute
          fallback={
            <LoginPage
              onGoForgotPassword={() => navigatePublic('forgot-password')}
              onBackToLanding={() => navigatePublic('landing')}
            />
          }
        >
          {null}
        </ProtectedRoute>
      );
    }

    if (publicView === 'forgot-password') {
      return (
        <ForgotPasswordPage
          onBackToLogin={() => navigatePublic('login')}
        />
      );
    }

    return (
      <LandingPage
        isAuthenticated={false}
        onSignIn={() => navigatePublic('login')}
        onOpenApp={() => navigatePublic('login')}
      />
    );
  }

  // 7. Authorized user entering the protected Engi Premium workspace
  return (
    <ProtectedRoute
      fallback={
        <LoginPage
          onGoForgotPassword={() => navigatePublic('forgot-password')}
          onBackToLanding={() => navigatePublic('landing')}
        />
      }
    >
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#090A0D] text-[#F2EBDD] flex items-center justify-center p-6">
            <div className="text-center space-y-3">
              <div className="w-8 h-8 rounded-full border-2 border-[#D6B15A] border-t-transparent animate-spin mx-auto" />
              <p className="text-xs text-[#A7A29A]">Loading Engi Premium Workspace...</p>
            </div>
          </div>
        }
      >
        <ProtectedWorkspace
          route={route}
          activeLessonId={activeLessonId}
          activeExamId={activeExamId}
          practiceMode={practiceMode}
          kbQuery={kbQuery}
          kbArticleId={kbArticleId}
          vocabLaunch={vocabLaunch}
          onNavigate={handleNavigate}
          onOpenKnowledgeBase={handleOpenKnowledgeBase}
          onOpenVocabulary={handleOpenVocabulary}
          onLaunchPractice={handleLaunchPractice}
        />
      </Suspense>
    </ProtectedRoute>
  );
}

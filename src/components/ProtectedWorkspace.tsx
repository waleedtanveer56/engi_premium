import { Suspense, lazy, useEffect, useState } from 'react';
import type { VocabularyLaunchOptions } from '../App';
import { useAuth } from '../context/AuthContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { PracticeMode } from '../pages/PracticeArenaPage';
import {
  hasProtectedCourseBundle,
  subscribeProtectedContent,
} from '../services/protectedContentStore';
import {
  getInstallPromptDismissed,
  markInstallPromptHandled,
  updateLastActive,
} from '../storage/preferences';
import { AppShell, type AppRoute } from './AppShell';
import { InstallAppModal } from './InstallAppModal';
import { ProtectedRoute } from './ProtectedRoute';

const AssessmentsHubPage = lazy(() =>
  import('../pages/AssessmentsHubPage').then((m) => ({ default: m.AssessmentsHubPage }))
);
const AdminAllowlistPage = lazy(() =>
  import('../pages/AdminAllowlistPage').then((m) => ({ default: m.AdminAllowlistPage }))
);
const CoursePage = lazy(() =>
  import('../pages/CoursePage').then((m) => ({ default: m.CoursePage }))
);
const DashboardPage = lazy(() =>
  import('../pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const ErrorNotebookPage = lazy(() =>
  import('../pages/ErrorNotebookPage').then((m) => ({ default: m.ErrorNotebookPage }))
);
const ExamEnginePage = lazy(() =>
  import('../pages/ExamEnginePage').then((m) => ({ default: m.ExamEnginePage }))
);
const KnowledgeBasePage = lazy(() =>
  import('../pages/KnowledgeBasePage').then((m) => ({ default: m.KnowledgeBasePage }))
);
const LessonRoomPage = lazy(() =>
  import('../pages/LessonRoomPage').then((m) => ({ default: m.LessonRoomPage }))
);
const PracticeArenaPage = lazy(() =>
  import('../pages/PracticeArenaPage').then((m) => ({ default: m.PracticeArenaPage }))
);
const ProfileSettingsPage = lazy(() =>
  import('../pages/ProfileSettingsPage').then((m) => ({ default: m.ProfileSettingsPage }))
);
const StudyPlanPage = lazy(() =>
  import('../pages/StudyPlanPage').then((m) => ({ default: m.StudyPlanPage }))
);
const VocabularyLibraryPage = lazy(() =>
  import('../pages/VocabularyLibraryPage').then((m) => ({ default: m.VocabularyLibraryPage }))
);
const WritingWorkshopPage = lazy(() =>
  import('../pages/WritingWorkshopPage').then((m) => ({ default: m.WritingWorkshopPage }))
);
const VideoLibrary = lazy(() =>
  import('./VideoLibrary').then((m) => ({ default: m.VideoLibrary }))
);

function RouteLoadingFallback() {
  return (
    <div
      className="flex min-h-[280px] items-center justify-center rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)]/60 p-8 text-sm text-[var(--color-text-muted)]"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-3">
        <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[var(--color-accent-primary)] border-t-transparent" />
        <span>Loading workspace…</span>
      </div>
    </div>
  );
}

interface ProtectedWorkspaceProps {
  route: AppRoute;
  activeLessonId: number;
  activeExamId: string;
  practiceMode: PracticeMode;
  kbQuery: string;
  kbArticleId?: string;
  vocabLaunch: VocabularyLaunchOptions & { launchKey: number };
  onNavigate: (nextRoute: AppRoute, param?: string | number) => void;
  onOpenKnowledgeBase: (query?: string, articleId?: string) => void;
  onOpenVocabulary: (options?: VocabularyLaunchOptions) => void;
  onLaunchPractice: (mode: PracticeMode) => void;
}

export default function ProtectedWorkspace({
  route,
  activeLessonId,
  activeExamId,
  practiceMode,
  kbQuery,
  kbArticleId,
  vocabLaunch,
  onNavigate,
  onOpenKnowledgeBase,
  onOpenVocabulary,
  onLaunchPractice,
}: ProtectedWorkspaceProps) {
  const {
    status,
    session,
    courseBootstrap,
    studentProfile,
    setStudentProfileState,
    logout,
  } = useAuth();

  const [showInstallModal, setShowInstallModal] = useState(false);
  const [bundleReady, setBundleReady] = useState(() => hasProtectedCourseBundle());
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  useEffect(() => {
    setBundleReady(hasProtectedCourseBundle());
    return subscribeProtectedContent(() => {
      setBundleReady(hasProtectedCourseBundle());
    });
  }, []);

  useEffect(() => {
    if (status === 'authorized' && studentProfile) {
      updateLastActive();
      if (!getInstallPromptDismissed() && !isInstalled) {
        const timer = window.setTimeout(() => setShowInstallModal(true), 1200);
        return () => window.clearTimeout(timer);
      }
    }
  }, [status, studentProfile, isInstalled]);

  if (status !== 'authorized' || !session?.approved || !studentProfile || !bundleReady) {
    return null;
  }

  const handleModalInstall = async (): Promise<'accepted' | 'dismissed' | 'manual'> => {
    const res = await install();
    if (res === 'accepted') {
      markInstallPromptHandled();
      return 'accepted';
    }
    if (res === 'dismissed') {
      markInstallPromptHandled();
      return 'dismissed';
    }
    return 'manual';
  };

  const handleModalLater = () => {
    markInstallPromptHandled();
    setShowInstallModal(false);
  };

  return (
    <>
      <AppShell
        route={route}
        profile={studentProfile}
        isAdmin={Boolean(session.isAdmin)}
        userEmail={session.user.email}
        onNavigate={onNavigate}
        onOpenKnowledgeBase={onOpenKnowledgeBase}
        onLogout={() => void logout()}
      >
        <Suspense fallback={<RouteLoadingFallback />}>
          {route === 'dashboard' && (
            <DashboardPage
              profile={studentProfile}
              onNavigate={onNavigate}
              onLaunchPracticeMode={(mode) => onLaunchPractice(mode)}
              onOpenVocabulary={onOpenVocabulary}
            />
          )}

          {route === 'course' && (
            <CoursePage
              onOpenLesson={(id) => onNavigate('lesson', id)}
              onOpenVocabulary={onOpenVocabulary}
            />
          )}

          {route === 'vocabulary' && (
            <VocabularyLibraryPage
              key={vocabLaunch.launchKey}
              initialTab={vocabLaunch.tab}
              initialCategory={vocabLaunch.category}
              initialStatusFilter={vocabLaunch.statusFilter}
              initialPracticeFormat={vocabLaunch.practiceFormat}
              initialPracticePool={vocabLaunch.practicePool}
              initialFocusWordId={vocabLaunch.focusWordId}
              initialQuery={vocabLaunch.query}
              onOpenLesson={(id) => onNavigate('lesson', id)}
            />
          )}

          {route === 'knowledge-base' && (
            <KnowledgeBasePage
              initialQuery={kbQuery}
              initialArticleId={kbArticleId}
              onOpenLesson={(id) => onNavigate('lesson', id)}
              onStartPractice={(mode) => onLaunchPractice(mode)}
              onOpenWritingWorkshop={() => onNavigate('writing-workshop')}
            />
          )}

          {route === 'video-library' && (
            <VideoLibrary onOpenLesson={(id) => onNavigate('lesson', id)} />
          )}

          {route === 'lesson' && (
            <LessonRoomPage
              lessonId={activeLessonId}
              onBackToCourse={() => onNavigate('course')}
              onNavigateLesson={(nextId) => onNavigate('lesson', nextId)}
              onOpenKnowledgeBase={(topic) => onOpenKnowledgeBase(topic)}
              onOpenWritingWorkshop={() => onNavigate('writing-workshop')}
              onOpenVideoLibrary={() => onNavigate('video-library')}
              onOpenVocabulary={onOpenVocabulary}
            />
          )}

          {route === 'practice' && (
            <PracticeArenaPage
              key={practiceMode}
              initialMode={practiceMode}
              onOpenWritingWorkshop={() => onNavigate('writing-workshop')}
              onOpenLesson={(id) => onNavigate('lesson', id)}
              onOpenKnowledgeBase={(topic) => onOpenKnowledgeBase(topic)}
              onOpenVocabulary={onOpenVocabulary}
            />
          )}

          {route === 'assessments' && (
            <AssessmentsHubPage onStartExam={(examId) => onNavigate('exam', examId)} />
          )}

          {route === 'exam' && (
            <ExamEnginePage
              examId={activeExamId}
              onExit={() => onNavigate('assessments')}
              onOpenLesson={(id) => onNavigate('lesson', id)}
              onOpenWritingWorkshop={() => onNavigate('writing-workshop')}
              onOpenKnowledgeBase={(topic) => onOpenKnowledgeBase(topic)}
            />
          )}

          {route === 'writing-workshop' && <WritingWorkshopPage />}

          {route === 'errors' && (
            <ErrorNotebookPage
              onOpenLesson={(id) => onNavigate('lesson', id)}
              onFixWeaknesses={() => onLaunchPractice('weak')}
              onOpenKnowledgeBase={(topic) => onOpenKnowledgeBase(topic)}
            />
          )}

          {route === 'study-plan' && (
            <StudyPlanPage
              profile={studentProfile}
              onProfileUpdate={setStudentProfileState}
              onOpenLesson={(id) => onNavigate('lesson', id)}
              onStartAssessment={(examId) => onNavigate('exam', examId)}
              onOpenWritingWorkshop={() => onNavigate('writing-workshop')}
              onStartPractice={(mode) => onLaunchPractice(mode)}
              onOpenErrors={() => onNavigate('errors')}
              onOpenKnowledgeBase={(topic) => onOpenKnowledgeBase(topic)}
              onOpenVocabulary={onOpenVocabulary}
            />
          )}

          {route === 'profile' && (
            <ProfileSettingsPage
              profile={studentProfile}
              resources={courseBootstrap?.resources}
              onProfileUpdate={setStudentProfileState}
              onLogout={() => void logout()}
            />
          )}

          {route === 'admin' && (
            <ProtectedRoute
              requireAdmin
              onBackToDashboard={() => onNavigate('dashboard')}
            >
              <AdminAllowlistPage />
            </ProtectedRoute>
          )}
        </Suspense>
      </AppShell>

      <InstallAppModal
        open={showInstallModal}
        canPromptInstall={isInstallable}
        isIOS={isIOS}
        isStandalone={isInstalled}
        onInstall={handleModalInstall}
        onLater={handleModalLater}
      />
    </>
  );
}

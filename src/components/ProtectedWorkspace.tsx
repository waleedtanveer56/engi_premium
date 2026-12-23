import { useEffect, useState } from 'react';
import type { VocabularyLaunchOptions } from '../App';
import { useAuth } from '../context/AuthContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { AssessmentsHubPage } from '../pages/AssessmentsHubPage';
import { AdminAllowlistPage } from '../pages/AdminAllowlistPage';
import { CoursePage } from '../pages/CoursePage';
import { DashboardPage } from '../pages/DashboardPage';
import { ErrorNotebookPage } from '../pages/ErrorNotebookPage';
import { ExamEnginePage } from '../pages/ExamEnginePage';
import { KnowledgeBasePage } from '../pages/KnowledgeBasePage';
import { LessonRoomPage } from '../pages/LessonRoomPage';
import { PracticeArenaPage, type PracticeMode } from '../pages/PracticeArenaPage';
import { ProfileSettingsPage } from '../pages/ProfileSettingsPage';
import { StudyPlanPage } from '../pages/StudyPlanPage';
import { VocabularyLibraryPage } from '../pages/VocabularyLibraryPage';
import { WritingWorkshopPage } from '../pages/WritingWorkshopPage';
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
import { VideoLibrary } from './VideoLibrary';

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

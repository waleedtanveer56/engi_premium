import {
  AlertTriangle,
  BookMarked,
  BookOpen,
  Calendar,
  ClipboardCheck,
  Dumbbell,
  Film,
  LayoutDashboard,
  Library,
  LogOut,
  Menu,
  PenTool,
  Search,
  ShieldCheck,
  User,
  WifiOff,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { searchKnowledgeBase } from '../services/knowledgeBaseService';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import type { StudentProfile } from '../types';
import { EngiLogo } from './EngiLogo';
import { SocialLinks } from './SocialLinks';
import { ThemeToggle } from './ThemeToggle';

export type AppRoute =
  | 'dashboard'
  | 'course'
  | 'lesson'
  | 'vocabulary'
  | 'knowledge-base'
  | 'video-library'
  | 'practice'
  | 'assessments'
  | 'exam'
  | 'writing-workshop'
  | 'errors'
  | 'study-plan'
  | 'profile'
  | 'admin';

interface Props {
  route: AppRoute;
  profile: StudentProfile;
  isAdmin?: boolean;
  userEmail?: string;
  onNavigate: (route: AppRoute, param?: string | number) => void;
  onOpenKnowledgeBase: (query?: string, articleId?: string) => void;
  onLogout: () => void;
  children: React.ReactNode;
}

const BASE_NAV_ITEMS: Array<{
  id: AppRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'course', label: 'My Course (34)', icon: BookOpen },
  { id: 'vocabulary', label: 'Vocabulary Library', icon: BookMarked },
  { id: 'knowledge-base', label: 'Knowledge Base', icon: Library },
  { id: 'video-library', label: 'My Video Library', icon: Film },
  { id: 'practice', label: 'Practice Arena', icon: Dumbbell },
  { id: 'assessments', label: 'Term & Mock Exams', icon: ClipboardCheck },
  { id: 'writing-workshop', label: 'Writing Workshop', icon: PenTool },
  { id: 'errors', label: 'Error Notebook', icon: AlertTriangle },
  { id: 'study-plan', label: '8-Week Study Plan', icon: Calendar },
  { id: 'profile', label: 'Profile & Backup', icon: User },
];

export function AppShell({
  route,
  profile,
  isAdmin = false,
  userEmail,
  onNavigate,
  onOpenKnowledgeBase,
  onLogout,
  children,
}: Props) {
  const isOnline = useOnlineStatus();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const navItems = useMemo(
    () =>
      isAdmin
        ? [...BASE_NAV_ITEMS, { id: 'admin' as AppRoute, label: 'Admin Allowlist', icon: ShieldCheck }]
        : BASE_NAV_ITEMS,
    [isAdmin]
  );

  const searchResults = useMemo(
    () => searchKnowledgeBase(searchQuery, 'all').slice(0, 10),
    [searchQuery]
  );

  const activeNav = route === 'lesson' ? 'course' : route === 'exam' ? 'assessments' : route;

  return (
    <div className="min-h-screen bg-[#090A0D] text-[#F2EBDD] flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#111214] border-r border-[#303034] sticky top-0 h-screen">
        <div className="p-5 border-b border-[#303034]">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="text-left cursor-pointer"
          >
            <EngiLogo size={34} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1" aria-label="Main navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#202124] text-[#E8D19A] border border-[#303034]'
                    : 'text-[#A7A29A] hover:text-[#F2EBDD] hover:bg-[#18191C] border border-transparent'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${active ? 'text-[#D6B15A]' : 'text-[#A7A29A]'}`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#303034] space-y-3">
          <button
            type="button"
            onClick={() => onOpenKnowledgeBase()}
            className="w-full py-2.5 px-3.5 rounded-xl bg-[#18191C] border border-[#303034] hover:border-[#D6B15A] text-xs font-semibold text-[#E8D19A] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Library className="w-3.5 h-3.5 text-[#D6B15A]" />
            Open Knowledge Base
          </button>
          <div className="px-1 space-y-0.5">
            <p className="text-xs font-medium text-[#F2EBDD] truncate">{profile.fullName}</p>
            <p className="text-[11px] font-mono text-[#A7A29A] truncate">
              {userEmail || profile.email || `CRN: ${profile.crn}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full py-2 px-3 rounded-xl bg-[#18191C] border border-[#303034] hover:border-[#CF6666] text-xs font-medium text-[#A7A29A] hover:text-[#F2EBDD] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-14 bg-[#090A0D]/90 backdrop-blur-md border-b border-[#303034] px-4 sm:px-6 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg text-[#F2EBDD] hover:bg-[#18191C] cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="lg:hidden shrink-0">
              <EngiLogo compact size={28} />
            </div>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#111214] border border-[#303034] text-xs text-[#A7A29A] hover:text-[#F2EBDD] hover:border-[#A98238] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span>Search Knowledge Base &amp; 34 lectures...</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search course"
              className="sm:hidden p-2 rounded-lg text-[#A7A29A] hover:text-[#F2EBDD] hover:bg-[#18191C] cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>
            <SocialLinks variant="header" />
            <ThemeToggle />
            <button
              type="button"
              onClick={() => onOpenKnowledgeBase()}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#18191C] border border-[#303034] hover:border-[#D6B15A] text-xs font-medium text-[#E8D19A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Library className="w-3.5 h-3.5 text-[#D6B15A]" />
              <span className="hidden sm:inline">Knowledge Base</span>
            </button>
          </div>
        </header>

        {/* Offline Notice Banner (only shown when actually offline) */}
        {!isOnline && (
          <div className="bg-[#18191C] border-b border-[#303034] px-4 sm:px-6 py-2 flex items-center gap-2 text-xs text-[#E8D19A]">
            <WifiOff className="w-3.5 h-3.5 text-[#D69B44] shrink-0" />
            <span>
              Offline Study Mode — all 34 lectures, Knowledge Base, Writing Workshop, Practice Arena drills, and Mocks 1–3 continue working locally.
            </span>
          </div>
        )}

        {/* Active Page Content */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-20 lg:pb-10">
          {children}
        </main>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Mobile quick navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-[#111214]/95 backdrop-blur-md border-t border-[#303034] grid grid-cols-5"
        >
          {[
            { id: 'dashboard' as AppRoute, label: 'Home', icon: LayoutDashboard },
            { id: 'course' as AppRoute, label: 'Course', icon: BookOpen },
            { id: 'vocabulary' as AppRoute, label: 'Vocab', icon: BookMarked },
            { id: 'assessments' as AppRoute, label: 'Mocks', icon: ClipboardCheck },
            { id: 'writing-workshop' as AppRoute, label: 'Writing', icon: PenTool },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                  active ? 'text-[#D6B15A]' : 'text-[#A7A29A]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex bg-black/70 backdrop-blur-xs">
          <div className="w-72 max-w-[85vw] bg-[#111214] border-r border-[#303034] h-full flex flex-col">
            <div className="p-4 border-b border-[#303034] flex items-center justify-between">
              <EngiLogo size={30} />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 rounded-lg text-[#A7A29A] hover:text-[#F2EBDD] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigate(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium cursor-pointer ${
                      active ? 'bg-[#202124] text-[#E8D19A]' : 'text-[#A7A29A] hover:text-[#F2EBDD]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${active ? 'text-[#D6B15A]' : 'text-[#A7A29A]'}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="p-4 border-t border-[#303034] text-xs space-y-2.5">
              <div>
                <p className="text-[#F2EBDD] font-medium truncate">{profile.fullName}</p>
                <p className="font-mono text-[#A7A29A] truncate">
                  {userEmail || profile.email || (profile.crn !== 'UNSET' ? `CRN: ${profile.crn}` : 'Verified Student')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onLogout();
                }}
                className="w-full py-2 px-3 rounded-xl bg-[#18191C] border border-[#303034] hover:border-[#CF6666] text-xs font-medium text-[#A7A29A] hover:text-[#F2EBDD] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Global Knowledge Base & Course Search Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 backdrop-blur-xs p-4 pt-20"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-xl bg-[#18191C] border border-[#303034] rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-[#303034]">
              <Search className="w-4 h-4 text-[#D6B15A]" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Knowledge Base rules, B2 passing marks, lessons, or email templates..."
                className="flex-1 bg-transparent text-sm text-[#F2EBDD] placeholder-[#A7A29A] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="p-1 text-[#A7A29A] hover:text-[#F2EBDD] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-[#303034]/60">
              {searchResults.map((res) => (
                <button
                  key={res.id}
                  type="button"
                  onClick={() => {
                    if (res.type === 'article' && res.article) {
                      onOpenKnowledgeBase(undefined, res.article.id);
                    } else if (res.type === 'lesson' && res.lesson) {
                      onNavigate('lesson', res.lesson.id);
                    } else if (res.type === 'revision' && res.revisionCard) {
                      onNavigate('lesson', res.revisionCard.lessonId);
                    }
                    setSearchOpen(false);
                    setSearchQuery('');
                  }}
                  className="w-full text-left px-4 py-3 hover:bg-[#202124] flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-mono text-[#D6B15A]">{res.categoryLabel}</p>
                    <p className="text-sm text-[#F2EBDD] font-medium truncate">{res.title}</p>
                  </div>
                  <span className="text-[11px] uppercase tracking-wider text-[#A7A29A] shrink-0">
                    {res.type === 'article' ? 'Guide' : res.type === 'lesson' ? 'Lesson' : 'Rule'}
                  </span>
                </button>
              ))}
              {searchResults.length === 0 && (
                <p className="p-6 text-center text-sm text-[#A7A29A]">
                  No guides or lessons matched "{searchQuery}".
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

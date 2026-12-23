import {
  CheckCircle2,
  Download,
  FileText,
  KeyRound,
  Laptop,
  LogOut,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  Upload,
} from 'lucide-react';
import React, { useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { OFFICIAL_ICAP_ECS_GUIDE } from '../content/modules';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { authenticatedFetch } from '../services/authApiClient';
import { db, exportLocalBackup, importLocalBackup } from '../storage/db';
import {
  getLicenceStatus,
  getMasteryThreshold,
  saveLicenceStatus,
  saveStudentProfile,
  setMasteryThreshold,
} from '../storage/preferences';
import type { BackupPayload, LicenceStatus, StudentProfile } from '../types';
import { getLocalDateKey } from '../utils/date';
import { getEngiPerformanceBand, validateBackupPayload } from '../utils/scoring';

interface PrivateResourceMeta {
  id: string;
  title: string;
  filename: string;
  category: string;
}

interface Props {
  profile: StudentProfile;
  resources?: PrivateResourceMeta[];
  onProfileUpdate: (updated: StudentProfile) => void;
  onLogout?: () => void;
}

export function ProfileSettingsPage({ profile, resources = [], onProfileUpdate, onLogout }: Props) {
  const { theme, setTheme } = useTheme();
  const { deviceInfo, registerCurrentDevice } = useAuth();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [enrollingDevice, setEnrollingDevice] = useState(false);
  const [deviceCode, setDeviceCode] = useState('');
  const [deviceFeedback, setDeviceFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Profile form
  const [fullName, setFullName] = useState(profile.fullName);
  const [crn, setCrn] = useState(profile.crn === 'UNSET' ? '' : profile.crn);
  const [dailyTargetMinutes, setDailyTargetMinutes] = useState(profile.dailyTargetMinutes);
  const [threshold, setThreshold] = useState(() => getMasteryThreshold());
  const [profileSaved, setProfileSaved] = useState(false);

  // Licence
  const [licence, setLicence] = useState<LicenceStatus>(() => getLicenceStatus());
  const [accessCode, setAccessCode] = useState('');
  const [licenceMsg, setLicenceMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [verifyingCode, setVerifyingCode] = useState(false);

  const handleVoluntaryEnroll = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (enrollingDevice || !deviceInfo?.cryptoSupported) return;
    const needsCode = Boolean(deviceInfo.requireEnrollmentCode);
    const trimmedCode = deviceCode.trim();
    if (needsCode && !trimmedCode) {
      setDeviceFeedback({
        ok: false,
        text: 'Enter the single-use activation code issued by your administrator to register this browser.',
      });
      return;
    }

    setEnrollingDevice(true);
    setDeviceFeedback(null);
    try {
      const res = await registerCurrentDevice(trimmedCode || undefined);
      if (res.ok) {
        setDeviceCode('');
        setDeviceFeedback({
          ok: true,
          text: 'This browser is now registered to your account with a browser-stored cryptographic security key.',
        });
      } else {
        let message = res.message || 'Unable to register this browser right now. Please try again.';
        if (res.code === 'ENROLLMENT_CODE_INVALID') {
          message = 'That activation code was not recognized. Check the code or ask your administrator for a new one.';
        } else if (res.code === 'ENROLLMENT_CODE_EXPIRED') {
          message = 'That activation code has expired. Request a fresh code from your administrator.';
        } else if (res.code === 'RATE_LIMITED') {
          message = 'Too many attempts. Please wait 15 minutes before trying again.';
        }
        setDeviceFeedback({ ok: false, text: message });
      }
    } finally {
      setEnrollingDevice(false);
    }
  };

  // Private resources download
  const [downloadingResourceId, setDownloadingResourceId] = useState<string | null>(null);
  const [resourceError, setResourceError] = useState<string | null>(null);

  // PWA install info
  const [pwaFeedback, setPwaFeedback] = useState<string | null>(null);

  // Backup & restore
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingBackup, setPendingBackup] = useState<BackupPayload | null>(null);
  const [backupStatus, setBackupStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 3) return;
    const normalizedCrn = crn.trim() || 'UNSET';
    const updated: StudentProfile = {
      ...profile,
      fullName: fullName.trim(),
      crn: normalizedCrn,
      dailyTargetMinutes,
      lastActiveAt: new Date().toISOString(),
    };
    saveStudentProfile(updated);
    setMasteryThreshold(threshold);
    onProfileUpdate(updated);
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2000);
  };

  const handleVerifyLicence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessCode.trim() || verifyingCode) return;
    setVerifyingCode(true);
    setLicenceMsg(null);
    try {
      const res = await authenticatedFetch('/api/licence/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: accessCode.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.valid) {
        const next: LicenceStatus = {
          active: true,
          mode: data.mode,
          code: accessCode.trim().toUpperCase(),
          planName: data.planName,
          activatedAt: new Date().toISOString(),
          expiresAt: data.expiresAt,
        };
        saveLicenceStatus(next);
        setLicence(next);
        setAccessCode('');
        setLicenceMsg({ ok: true, text: data.message });
      } else {
        setLicenceMsg({ ok: false, text: data.message || data.error || 'Invalid access code.' });
      }
    } catch {
      setLicenceMsg({ ok: false, text: 'Could not reach verification endpoint right now.' });
    } finally {
      setVerifyingCode(false);
    }
  };

  const handleDownloadPrivateResource = async (resMeta: PrivateResourceMeta) => {
    if (downloadingResourceId) return;
    setDownloadingResourceId(resMeta.id);
    setResourceError(null);
    try {
      const resp = await authenticatedFetch(`/assets/aistudio/${encodeURIComponent(resMeta.filename)}`, {
        method: 'GET',
      });
      if (!resp.ok) {
        const errBody = (await resp.json().catch(() => ({}))) as { error?: string };
        setResourceError(errBody.error || `Unable to download ${resMeta.title} (HTTP ${resp.status}).`);
        return;
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = resMeta.filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setResourceError('Network error while fetching protected course PDF.');
    } finally {
      setDownloadingResourceId(null);
    }
  };

  const handleInstallClick = async () => {
    const res = await install();
    if (res === 'accepted') {
      setPwaFeedback('Engi Premium installation initiated.');
    } else if (res === 'unavailable') {
      setPwaFeedback(
        isIOS
          ? 'On Safari (iPhone/iPad): tap the Share icon, then select "Add to Home Screen".'
          : 'Open your browser menu (three dots or address-bar install icon) and select "Install Engi Premium".'
      );
    }
  };

  const handleExportBackup = async () => {
    const payload = await exportLocalBackup();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `engi-premium-backup-${profile.crn}-${getLocalDateKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupStatus({ ok: true, text: 'Local progress backup downloaded to your device.' });
  };

  const handleDownloadProgressReport = async () => {
    const [progress, quizzes, mocks, errors] = await Promise.all([
      db.lessonProgress.toArray(),
      db.quizAttempts.toArray(),
      db.mockAttempts.orderBy('completedAt').reverse().toArray(),
      db.errorRecords.toArray(),
    ]);

    const mastered = progress.filter((p) => p.mastered).length;
    const avgQuiz = quizzes.length
      ? Math.round(quizzes.reduce((a, b) => a + b.accuracyPercent, 0) / quizzes.length)
      : 0;

    const lines = [
      'ENGI PREMIUM — STUDENT PRACTICE PROGRESS REPORT',
      '================================================',
      `Student Name: ${profile.fullName}`,
      `ICAP CRN: ${profile.crn}`,
      `Generated: ${new Date().toLocaleString()}`,
      `Target Exam Date: ${profile.targetExamDate}`,
      '',
      'CURRICULUM PROGRESS',
      `- Lectures Mastered: ${mastered} / 34 (${Math.round((mastered / 34) * 100)}%)`,
      `- Completed Quizzes & Drills: ${quizzes.length} (Average Practice Accuracy: ${avgQuiz}% — ${getEngiPerformanceBand(avgQuiz)})`,
      `- Active Unresolved Error Notebook Entries: ${errors.filter((e) => !e.resolved).length}`,
      '',
      'TIMED MOCK & TERM EXAM HISTORY',
      ...(mocks.length === 0
        ? ['- No timed mocks recorded yet.']
        : mocks.map(
            (m) =>
              `- ${m.title} (${new Date(m.completedAt).toLocaleDateString()}): Overall ${m.overallPercent}% [${getEngiPerformanceBand(
                m.overallPercent
              )}] | Weakest Area: ${m.weakestComponent}`
          )),
      '',
      'IMPORTANT NOTICE',
      OFFICIAL_ICAP_ECS_GUIDE.disclaimer,
      'Engi Premium practice percentages and bands measure internal preparation progress and do not represent official Aptis skill scores or CEFR B1/B2 certification.',
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `engi-premium-progress-report-${profile.crn}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupStatus({ ok: true, text: 'Progress report downloaded.' });
  };

  const handleSelectRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupStatus(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const validation = validateBackupPayload(parsed);
      if (!validation.valid || !validation.payload) {
        setBackupStatus({ ok: false, text: validation.error || 'Invalid backup file.' });
        return;
      }
      setPendingBackup(validation.payload);
    } catch {
      setBackupStatus({ ok: false, text: 'Could not read JSON backup file. Please verify the file.' });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const confirmRestore = async () => {
    if (!pendingBackup) return;
    await importLocalBackup(pendingBackup);
    if (pendingBackup.profile) {
      onProfileUpdate(pendingBackup.profile);
      setFullName(pendingBackup.profile.fullName);
    }
    setPendingBackup(null);
    setBackupStatus({ ok: true, text: 'Local backup restored successfully.' });
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="pb-5 border-b border-[#303034]">
        <p className="text-xs font-mono uppercase tracking-widest text-[#D6B15A]">
          Account &amp; Local Privacy
        </p>
        <h1 className="font-display text-3xl font-semibold text-[#F2EBDD] mt-1">
          Profile, Settings &amp; Backup
        </h1>
        <p className="text-sm text-[#A7A29A] mt-1">
          Manage your preferences, mastery criteria, PWA installation, access licence, and private local backups.
        </p>
      </div>

      {/* Student Profile & Mastery Threshold */}
      <form
        onSubmit={handleSaveProfile}
        className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-semibold text-[#F2EBDD]">
            Student Identity &amp; Mastery Rules
          </h2>
          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111214] border border-[#303034] hover:border-[#CF6666] text-xs font-medium text-[#A7A29A] hover:text-[#F2EBDD] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="profile-fullname" className="block text-xs text-[#A7A29A] mb-1.5">
              Full Name
            </label>
            <input
              id="profile-fullname"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full bg-[#111214] border border-[#303034] rounded-lg px-3.5 py-2.5 text-sm text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
            />
          </div>
          <div>
            <label htmlFor="profile-email" className="block text-xs text-[#A7A29A] mb-1.5">
              Verified Student Email
            </label>
            <input
              id="profile-email"
              type="email"
              value={profile.email || ''}
              disabled
              className="w-full bg-[#111214]/70 border border-[#303034] rounded-lg px-3.5 py-2.5 text-sm font-mono text-[#A7A29A]"
            />
          </div>
          <div>
            <label htmlFor="profile-crn" className="block text-xs text-[#A7A29A] mb-1.5">
              ICAP CRN (Optional Local Identifier)
            </label>
            <input
              id="profile-crn"
              type="text"
              value={crn}
              onChange={(e) => setCrn(e.target.value)}
              placeholder="e.g. 123456"
              className="w-full bg-[#111214] border border-[#303034] rounded-lg px-3.5 py-2.5 text-sm font-mono text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
            />
          </div>
          <div>
            <label htmlFor="profile-daily-target" className="block text-xs text-[#A7A29A] mb-1.5">
              Daily Target (minutes)
            </label>
            <input
              id="profile-daily-target"
              type="number"
              min={15}
              max={240}
              value={dailyTargetMinutes}
              onChange={(e) => setDailyTargetMinutes(Number(e.target.value) || 45)}
              className="w-full bg-[#111214] border border-[#303034] rounded-lg px-3.5 py-2.5 text-sm text-[#F2EBDD]"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="profile-mastery-threshold" className="block text-xs text-[#A7A29A] mb-1.5">
              Lesson Mastery Threshold ({threshold}%)
            </label>
            <input
              id="profile-mastery-threshold"
              type="range"
              min={60}
              max={90}
              step={5}
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              className="w-full accent-[#D6B15A] mt-2"
            />
            <p className="text-[11px] text-[#A7A29A] mt-1">
              Minimum lecture quiz accuracy required to mark a lesson as Mastered (default 75%).
            </p>
          </div>
        </div>
        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] transition-colors cursor-pointer"
        >
          {profileSaved ? 'Changes Saved' : 'Save Preferences'}
        </button>
      </form>

      {/* Appearance & Reading Theme */}
      <section className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#F2EBDD]">
            Appearance &amp; Reading Theme
          </h2>
          <p className="text-xs text-[#A7A29A] mt-0.5">
            Switch between Engi Signature Dark and Warm Academic Light across the entire portal.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setTheme('dark')}
            aria-pressed={theme === 'dark'}
            className={`text-left rounded-xl p-4 border transition-colors cursor-pointer flex items-start gap-3 ${
              theme === 'dark'
                ? 'bg-[#202124] border-[#D6B15A]'
                : 'bg-[#111214] border-[#303034] hover:border-[#A98238]'
            }`}
          >
            <div className="w-9 h-9 rounded-lg bg-[#18191C] border border-[#303034] flex items-center justify-center shrink-0">
              <Moon className="w-4 h-4 text-[#D6B15A]" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#F2EBDD]">Signature Dark</p>
              <p className="text-xs text-[#A7A29A] mt-0.5">
                Low-glare charcoal canvas with warm gold accents for evening study.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTheme('light')}
            aria-pressed={theme === 'light'}
            className={`text-left rounded-xl p-4 border transition-colors cursor-pointer flex items-start gap-3 ${
              theme === 'light'
                ? 'bg-[#202124] border-[#D6B15A]'
                : 'bg-[#111214] border-[#303034] hover:border-[#A98238]'
            }`}
          >
            <div className="w-9 h-9 rounded-lg bg-[#18191C] border border-[#303034] flex items-center justify-center shrink-0">
              <Sun className="w-4 h-4 text-[#D6B15A]" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#F2EBDD]">Academic Light</p>
              <p className="text-xs text-[#A7A29A] mt-0.5">
                Warm ivory parchment surfaces with crisp ink for daytime reading.
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* PWA Install App Section */}
      <section className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-3">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-semibold text-[#F2EBDD] inline-flex items-center gap-2">
              <Smartphone className="w-5 h-5 text-[#D6B15A]" />
              Install Engi Premium App (PWA)
            </h2>
            <p className="text-xs text-[#A7A29A] leading-relaxed">
              Install to your phone or computer home screen for full-screen focus and fast loading. Protected course content, assessments, and PDF resources require an active verified online connection to confirm your account and device.
            </p>
          </div>
          {isInstalled ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#43A779] shrink-0">
              <CheckCircle2 className="w-4 h-4" />
              Installed
            </span>
          ) : (
            <button
              type="button"
              onClick={handleInstallClick}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-xs hover:bg-[#E8D19A] shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isInstallable ? 'Install Now' : 'Install Instructions'}</span>
            </button>
          )}
        </div>
        {pwaFeedback && (
          <p className="text-xs text-[#E8D19A] bg-[#111214] border border-[#303034] rounded-xl p-3">
            {pwaFeedback}
          </p>
        )}
      </section>

      {/* Registered Device & Active Session Status */}
      {deviceInfo && (
        <section className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-display text-xl font-semibold text-[#F2EBDD] inline-flex items-center gap-2">
                <Laptop className="w-5 h-5 text-[#D6B15A]" />
                Registered Device
              </h2>
              <p className="text-xs text-[#A7A29A] leading-relaxed">
                {deviceInfo.hasRegisteredDevice
                  ? `Bound to ${deviceInfo.registeredDeviceLabel || deviceInfo.detectedDeviceLabel} using a browser-stored cryptographic security key. Switching devices requires an administrator reset.`
                  : 'This browser is not bound yet. Register this primary browser so your account stays protected without signing you out.'}
              </p>
            </div>
            {deviceInfo.hasRegisteredDevice && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#43A779] shrink-0">
                <CheckCircle2 className="w-4 h-4" />
                Verified Device
              </span>
            )}
          </div>

          {!deviceInfo.hasRegisteredDevice && deviceInfo.enforcementMode !== 'off' && (
            <form onSubmit={(e) => void handleVoluntaryEnroll(e)} className="space-y-3 pt-1">
              {(deviceInfo.requireEnrollmentCode || deviceInfo.hasPendingEnrollmentCode) && (
                <div className="space-y-1.5">
                  <label htmlFor="profile-device-code" className="block text-xs text-[#E8D19A]">
                    One-Time Activation Code{' '}
                    {deviceInfo.requireEnrollmentCode ? '(required)' : '(if provided by admin)'}
                  </label>
                  <div className="relative max-w-sm">
                    <KeyRound className="w-4 h-4 text-[#A7A29A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="profile-device-code"
                      type="text"
                      value={deviceCode}
                      onChange={(e) => setDeviceCode(e.target.value.toUpperCase())}
                      placeholder="XXXX-XXXX-XXXX"
                      autoComplete="one-time-code"
                      className="w-full bg-[#111214] border border-[#303034] rounded-xl pl-10 pr-4 py-2 text-sm font-mono tracking-wider text-[#F2EBDD] placeholder-[#A7A29A]/60 focus:outline-none focus:border-[#D6B15A]"
                    />
                  </div>
                  <p className="text-[11px] text-[#A7A29A]">
                    Ask your Engi Premium administrator for your single-use activation code. Codes are never stored in browser storage.
                  </p>
                </div>
              )}

              {!deviceInfo.cryptoSupported && (
                <p className="text-xs text-[#CF6666]">
                  {deviceInfo.compatibilityError ||
                    'Your browser does not support Web Crypto and IndexedDB security storage.'}
                </p>
              )}

              <button
                type="submit"
                disabled={enrollingDevice || !deviceInfo.cryptoSupported}
                className="px-4 py-2.5 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-xs hover:bg-[#E8D19A] disabled:opacity-60 cursor-pointer"
              >
                {enrollingDevice ? 'Registering Browser...' : 'Register This Browser'}
              </button>
            </form>
          )}

          {deviceFeedback && (
            <p
              role={deviceFeedback.ok ? 'status' : 'alert'}
              className={`text-xs ${deviceFeedback.ok ? 'text-[#43A779]' : 'text-[#CF6666]'}`}
            >
              {deviceFeedback.text}
            </p>
          )}
        </section>
      )}

      {/* Access & Licence Verification */}
      <section className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#F2EBDD] inline-flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#D6B15A]" />
              Access & Licence Status
            </h2>
            <p className="text-xs text-[#A7A29A] mt-0.5">
              Current status: <span className="text-[#E8D19A] font-medium">{licence.planName}</span>
            </p>
          </div>
        </div>

        <form onSubmit={handleVerifyLicence} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={accessCode}
            onChange={(e) => setAccessCode(e.target.value)}
            placeholder="Enter commercial licence code"
            className="flex-1 bg-[#111214] border border-[#303034] rounded-lg px-3.5 py-2 text-sm font-mono text-[#F2EBDD] placeholder-[#A7A29A] focus:outline-none focus:border-[#D6B15A]"
          />
          <button
            type="submit"
            disabled={verifyingCode || !accessCode.trim()}
            className="px-4 py-2 rounded-lg bg-[#202124] border border-[#303034] hover:border-[#D6B15A] text-xs font-semibold text-[#F2EBDD] cursor-pointer"
          >
            {verifyingCode ? 'Verifying...' : 'Verify Access Code'}
          </button>
        </form>

        {licenceMsg && (
          <p className={`text-xs ${licenceMsg.ok ? 'text-[#43A779]' : 'text-[#CF6666]'}`}>
            {licenceMsg.text}
          </p>
        )}
      </section>

      {/* Progress Report & Local Backup / Restore */}
      <section className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-semibold text-[#F2EBDD]">
            Local Progress Backup & Report
          </h2>
          <p className="text-xs text-[#A7A29A] leading-relaxed">
            All study progress, notes, bookmarks, error logs, and mock scores live privately inside this browser&apos;s IndexedDB storage. Export a JSON backup anytime before switching devices or clearing browser storage.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#202124] border border-[#303034] hover:border-[#D6B15A] text-xs font-semibold text-[#F2EBDD] cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#D6B15A]" />
            <span>Export JSON Backup</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#202124] border border-[#303034] hover:border-[#D6B15A] text-xs font-semibold text-[#F2EBDD] cursor-pointer"
          >
            <Upload className="w-4 h-4 text-[#D6B15A]" />
            <span>Restore From Backup</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadProgressReport}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#A98238] text-xs font-semibold text-[#E8D19A] cursor-pointer"
          >
            <FileText className="w-4 h-4 text-[#D6B15A]" />
            <span>Download Progress Report (.txt)</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleSelectRestoreFile}
            className="hidden"
          />
        </div>

        {backupStatus && (
          <p className={`text-xs ${backupStatus.ok ? 'text-[#43A779]' : 'text-[#CF6666]'}`}>
            {backupStatus.text}
          </p>
        )}
      </section>

      {resources.length > 0 && (
        <section className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-semibold text-[#F2EBDD]">
              Approved Student Syllabi &amp; Guides
            </h2>
            <p className="text-xs text-[#A7A29A] leading-relaxed">
              Protected official ICAP ECS &amp; Core Inventory PDF documents, authorized per session via your verified Firebase token.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {resources.map((resMeta) => (
              <button
                key={resMeta.id}
                type="button"
                disabled={downloadingResourceId !== null}
                onClick={() => void handleDownloadPrivateResource(resMeta)}
                className="text-left bg-[#111214] border border-[#303034] hover:border-[#D6B15A] rounded-xl p-3.5 flex items-center justify-between gap-3 cursor-pointer disabled:opacity-60"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-mono uppercase text-[#D6B15A]">{resMeta.category}</p>
                  <p className="text-xs font-medium text-[#F2EBDD] truncate mt-0.5">{resMeta.title}</p>
                </div>
                <Download className="w-4 h-4 text-[#D6B15A] shrink-0" />
              </button>
            ))}
          </div>
          {resourceError && <p className="text-xs text-[#CF6666]">{resourceError}</p>}
        </section>
      )}

      {/* Privacy & Official Disclaimer */}
      <section className="bg-[#111214] border border-[#303034] rounded-2xl p-5 flex items-start gap-3 text-xs text-[#A7A29A] leading-relaxed">
        <ShieldCheck className="w-4 h-4 text-[#D6B15A] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="text-[#F2EBDD] font-medium">Privacy & Independence Notice</p>
          <p>
            Your name, ICAP CRN, writing drafts, and study history remain strictly on your device and are never transmitted to external AI servers. {OFFICIAL_ICAP_ECS_GUIDE.disclaimer}
          </p>
        </div>
      </section>

      {/* In-app Confirmation Modal for Backup Restore (no window.confirm) */}
      {pendingBackup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-xl font-semibold text-[#F2EBDD]">
              Confirm Local Backup Restore
            </h3>
            <p className="text-xs text-[#A7A29A] leading-relaxed">
              This verified backup from{' '}
              <span className="text-[#F2EBDD]">
                {new Date(pendingBackup.exportedAt).toLocaleString()}
              </span>{' '}
              contains {pendingBackup.lessonProgress.length} lecture progress entries,{' '}
              {pendingBackup.quizAttempts.length} quizzes, and {pendingBackup.mockAttempts.length} mock
              attempts. Restoring will replace current local study records on this device.
            </p>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={confirmRestore}
                className="flex-1 py-2.5 rounded-lg bg-[#D6B15A] text-[#090A0D] font-semibold text-xs hover:bg-[#E8D19A] cursor-pointer"
              >
                Replace & Restore
              </button>
              <button
                type="button"
                onClick={() => setPendingBackup(null)}
                className="flex-1 py-2.5 rounded-lg bg-[#202124] border border-[#303034] text-[#F2EBDD] text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

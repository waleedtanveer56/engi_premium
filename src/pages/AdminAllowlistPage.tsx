import {
  Ban,
  Check,
  CheckCircle2,
  ClipboardCopy,
  History,
  KeyRound,
  Laptop,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  authenticatedFetch,
  type DeviceEnforcementMode,
  type PublicDeviceSummary,
} from '../services/authApiClient';

interface AllowlistEntry {
  email: string;
  status: 'approved' | 'revoked';
  fullName?: string;
  note?: string;
  addedBy: string;
  addedAt: string;
  updatedAt: string;
  revokedBy?: string;
  revokedAt?: string;
  disabled?: boolean;
}

interface AdminDeviceRow {
  email: string;
  fullName?: string;
  note?: string;
  status: 'approved' | 'revoked';
  disabled: boolean;
  uid: string | null;
  device: PublicDeviceSummary | null;
  hasPendingEnrollmentCode: boolean;
  enrollmentCodeExpiresAt: string | null;
}

interface DeviceAuditEntry {
  id?: number;
  eventType: string;
  actor: string;
  detail: string;
  createdAt: string;
}

type PendingSensitiveAction =
  | { type: 'approve-emails'; emails: string[]; fullName?: string; note?: string }
  | { type: 'reset'; email: string }
  | { type: 'revoke-sessions'; email: string }
  | { type: 'issue-code'; email: string }
  | { type: 'revoke-access'; email: string; purge: boolean }
  | { type: 'restore-access'; entry: AllowlistEntry }
  | { type: 'toggle-disable'; email: string; nextDisabled: boolean };

export function AdminAllowlistPage() {
  const { reauthAdminWithPassword } = useAuth();

  const [activeTab, setActiveTab] = useState<'allowlist' | 'devices'>('allowlist');

  // Allowlist state
  const [entries, setEntries] = useState<AllowlistEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'approved' | 'revoked'>('all');

  const [emailInput, setEmailInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [busyEmail, setBusyEmail] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Device management state
  const [deviceRows, setDeviceRows] = useState<AdminDeviceRow[]>([]);
  const [devicesLoading, setDevicesLoading] = useState(false);
  const [enforcementMode, setEnforcementMode] = useState<DeviceEnforcementMode>('observe');
  const [requireEnrollmentCode, setRequireEnrollmentCode] = useState(true);
  const [requireAdminDevice, setRequireAdminDevice] = useState(true);
  const [deviceSearch, setDeviceSearch] = useState('');
  const [deviceFilter, setDeviceFilter] = useState<'all' | 'registered' | 'unregistered' | 'pending_code'>('all');
  const [deviceBusyEmail, setDeviceBusyEmail] = useState<string | null>(null);

  // One-time code display modal
  const [issuedCodeModal, setIssuedCodeModal] = useState<{
    email: string;
    code: string;
    expiresAt: string;
    note?: string;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Confirm & password reauth modal
  const [confirmAction, setConfirmAction] = useState<PendingSensitiveAction | null>(null);
  const [resetReason, setResetReason] = useState('Administrator device replacement');
  const [reauthRequired, setReauthRequired] = useState(false);
  const [reauthPassword, setReauthPassword] = useState('');
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  // Audit log modal
  const [auditModal, setAuditModal] = useState<{
    email: string;
    loading: boolean;
    entries: DeviceAuditEntry[];
    error?: string;
  } | null>(null);

  const loadAllowlist = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await authenticatedFetch('/api/admin/allowlist', { method: 'GET' });
      const data = (await resp.json()) as {
        ok?: boolean;
        entries?: AllowlistEntry[];
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        setFeedback({ ok: false, text: data.error || 'Unable to load student allowlist.' });
        return;
      }
      setEntries(Array.isArray(data.entries) ? data.entries : []);
    } catch {
      setFeedback({ ok: false, text: 'Could not reach the administrator allowlist service.' });
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDevices = useCallback(async () => {
    setDevicesLoading(true);
    try {
      const params = new URLSearchParams();
      if (deviceSearch.trim()) params.set('q', deviceSearch.trim());
      if (deviceFilter !== 'all') params.set('filter', deviceFilter);
      const resp = await authenticatedFetch(`/api/admin/devices?${params.toString()}`, {
        method: 'GET',
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        enforcementMode?: DeviceEnforcementMode;
        requireEnrollmentCode?: boolean;
        requireAdminDevice?: boolean;
        entries?: AdminDeviceRow[];
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        setFeedback({ ok: false, text: data.error || 'Unable to load student devices.' });
        return;
      }
      setDeviceRows(Array.isArray(data.entries) ? data.entries : []);
      if (data.enforcementMode) setEnforcementMode(data.enforcementMode);
      if (typeof data.requireEnrollmentCode === 'boolean') {
        setRequireEnrollmentCode(data.requireEnrollmentCode);
      }
      if (typeof data.requireAdminDevice === 'boolean') {
        setRequireAdminDevice(data.requireAdminDevice);
      }
    } catch {
      setFeedback({ ok: false, text: 'Could not reach the device management service.' });
    } finally {
      setDevicesLoading(false);
    }
  }, [deviceSearch, deviceFilter]);

  useEffect(() => {
    void loadAllowlist();
  }, [loadAllowlist]);

  useEffect(() => {
    if (activeTab === 'devices') {
      void loadDevices();
    }
  }, [activeTab, loadDevices]);

  const submitApproveEmails = async (
    payload: { emails: string[]; fullName?: string; note?: string },
    skipReauthPrompt = false
  ): Promise<{ ok: boolean; error?: string }> => {
    if (submitting) return { ok: false, error: 'Already submitting.' };
    setSubmitting(true);
    setFeedback(null);
    try {
      const resp = await authenticatedFetch(
        '/api/admin/allowlist',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            payload.emails.length === 1
              ? {
                  email: payload.emails[0],
                  fullName: payload.fullName || undefined,
                  note: payload.note || undefined,
                }
              : {
                  emails: payload.emails,
                  note: payload.note || undefined,
                }
          ),
        },
        { skipGlobalInvalidation: true }
      );
      const data = (await resp.json()) as {
        ok?: boolean;
        count?: number;
        code?: string;
        error?: string;
      };
      if (resp.status === 403 && data.code === 'REAUTH_REQUIRED' && !skipReauthPrompt) {
        promptReauthForAction({ type: 'approve-emails', ...payload }, data.error);
        return { ok: false, error: data.error };
      }
      if (!resp.ok || !data.ok) {
        const msg = data.error || 'Unable to approve email address.';
        setFeedback({ ok: false, text: msg });
        return { ok: false, error: msg };
      }
      setEmailInput('');
      setNameInput('');
      setNoteInput('');
      setFeedback({
        ok: true,
        text: `Approved ${data.count || payload.emails.length} student email${(data.count || payload.emails.length) === 1 ? '' : 's'} in Cloudflare KV.`,
      });
      await loadAllowlist();
      return { ok: true };
    } catch {
      const msg = 'Network error while updating allowlist.';
      setFeedback({ ok: false, text: msg });
      return { ok: false, error: msg };
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddEmails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const rawTokens = emailInput
      .split(/[\n,;]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    if (rawTokens.length === 0) {
      setFeedback({ ok: false, text: 'Enter at least one student email address to approve.' });
      return;
    }

    await submitApproveEmails({
      emails: rawTokens,
      fullName: nameInput.trim() || undefined,
      note: noteInput.trim() || undefined,
    });
  };

  const promptReauthForAction = (action: PendingSensitiveAction, message?: string) => {
    setConfirmAction(action);
    setReauthRequired(true);
    setReauthPassword('');
    setConfirmError(
      message ||
        'Please re-enter your administrator password to verify your identity before completing this sensitive action.'
    );
  };

  const handleRevoke = async (email: string, purge = false, skipReauthPrompt = false): Promise<boolean> => {
    setBusyEmail(email);
    setFeedback(null);
    try {
      const resp = await authenticatedFetch(
        '/api/admin/allowlist',
        {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, purge }),
        },
        { skipGlobalInvalidation: true }
      );
      const data = (await resp.json()) as { ok?: boolean; code?: string; error?: string };
      if (resp.status === 403 && data.code === 'REAUTH_REQUIRED' && !skipReauthPrompt) {
        promptReauthForAction({ type: 'revoke-access', email, purge }, data.error);
        return false;
      }
      if (!resp.ok || !data.ok) {
        setFeedback({ ok: false, text: data.error || 'Failed to update access.' });
        return false;
      }
      setFeedback({
        ok: true,
        text: purge
          ? `Removed ${email} from allowlist.`
          : `Revoked course access and active sessions for ${email}.`,
      });
      await loadAllowlist();
      return true;
    } catch {
      setFeedback({ ok: false, text: 'Network error while updating student access.' });
      return false;
    } finally {
      setBusyEmail(null);
    }
  };

  const handleReapprove = async (entry: AllowlistEntry, skipReauthPrompt = false): Promise<boolean> => {
    setBusyEmail(entry.email);
    setFeedback(null);
    try {
      const resp = await authenticatedFetch(
        '/api/admin/allowlist',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: entry.email,
            fullName: entry.fullName,
            note: entry.note,
          }),
        },
        { skipGlobalInvalidation: true }
      );
      const data = (await resp.json()) as { ok?: boolean; code?: string; error?: string };
      if (resp.status === 403 && data.code === 'REAUTH_REQUIRED' && !skipReauthPrompt) {
        promptReauthForAction({ type: 'restore-access', entry }, data.error);
        return false;
      }
      if (!resp.ok || !data.ok) {
        setFeedback({ ok: false, text: data.error || 'Failed to restore approval.' });
        return false;
      }
      setFeedback({ ok: true, text: `Restored approved access for ${entry.email}.` });
      await loadAllowlist();
      return true;
    } catch {
      setFeedback({ ok: false, text: 'Network error while restoring approval.' });
      return false;
    } finally {
      setBusyEmail(null);
    }
  };

  const handleToggleDisable = async (
    email: string,
    nextDisabled: boolean,
    skipReauthPrompt = false
  ): Promise<boolean> => {
    setBusyEmail(email);
    setFeedback(null);
    try {
      const resp = await authenticatedFetch(
        '/api/admin/users/status',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, disabled: nextDisabled }),
        },
        { skipGlobalInvalidation: true }
      );
      const data = (await resp.json()) as { ok?: boolean; code?: string; error?: string };
      if (resp.status === 403 && data.code === 'REAUTH_REQUIRED' && !skipReauthPrompt) {
        promptReauthForAction({ type: 'toggle-disable', email, nextDisabled }, data.error);
        return false;
      }
      if (!resp.ok || !data.ok) {
        setFeedback({ ok: false, text: data.error || 'Failed to update account status.' });
        return false;
      }
      setFeedback({
        ok: true,
        text: nextDisabled ? `Disabled account and revoked sessions for ${email}.` : `Re-enabled account ${email}.`,
      });
      await loadAllowlist();
      return true;
    } catch {
      setFeedback({ ok: false, text: 'Network error while updating account status.' });
      return false;
    } finally {
      setBusyEmail(null);
    }
  };

  const handleIssueCode = async (email: string, skipReauthPrompt = false): Promise<boolean> => {
    setDeviceBusyEmail(email);
    setFeedback(null);
    try {
      const resp = await authenticatedFetch(
        '/api/admin/devices/issue-code',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, expiresInHours: 168 }),
        },
        { skipGlobalInvalidation: true }
      );
      const data = (await resp.json()) as {
        ok?: boolean;
        code?: string;
        enrollmentCode?: string;
        expiresAt?: string;
        note?: string;
        error?: string;
      };
      if (resp.status === 403 && data.code === 'REAUTH_REQUIRED' && !skipReauthPrompt) {
        promptReauthForAction({ type: 'issue-code', email }, data.error);
        return false;
      }
      if (!resp.ok || !data.ok || !data.enrollmentCode) {
        setFeedback({ ok: false, text: data.error || 'Unable to generate activation code.' });
        return false;
      }
      setCopiedCode(false);
      setIssuedCodeModal({
        email,
        code: data.enrollmentCode,
        expiresAt: data.expiresAt || new Date(Date.now() + 7 * 86400_000).toISOString(),
        note: data.note,
      });
      await loadDevices();
      return true;
    } catch {
      setFeedback({ ok: false, text: 'Network error while generating activation code.' });
      return false;
    } finally {
      setDeviceBusyEmail(null);
    }
  };

  const handleCopyCode = async () => {
    if (!issuedCodeModal) return;
    try {
      await navigator.clipboard.writeText(issuedCodeModal.code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Clipboard may be unavailable; user can select manually
    }
  };

  const openConfirmAction = (action: PendingSensitiveAction) => {
    setConfirmAction(action);
    setResetReason('Administrator device replacement');
    setReauthRequired(false);
    setReauthPassword('');
    setConfirmError(null);
  };

  const executeConfirmAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmAction || confirmBusy) return;
    setConfirmBusy(true);
    setConfirmError(null);
    try {
      if (reauthRequired) {
        if (!reauthPassword) {
          setConfirmError('Enter your administrator password to confirm this sensitive action.');
          return;
        }
        const submittedPwd = reauthPassword;
        setReauthPassword('');
        const reauth = await reauthAdminWithPassword(submittedPwd);
        if (!reauth.ok) {
          setConfirmError(reauth.message);
          return;
        }
        setReauthRequired(false);
      }

      if (confirmAction.type === 'approve-emails') {
        const res = await submitApproveEmails(
          {
            emails: confirmAction.emails,
            fullName: confirmAction.fullName,
            note: confirmAction.note,
          },
          true
        );
        if (res.ok) setConfirmAction(null);
        else setConfirmError(res.error || 'Unable to approve student email(s). Please retry.');
        return;
      }
      if (confirmAction.type === 'issue-code') {
        const ok = await handleIssueCode(confirmAction.email, true);
        if (ok) setConfirmAction(null);
        else setConfirmError('Unable to issue activation code. Please check status and retry.');
        return;
      }
      if (confirmAction.type === 'revoke-access') {
        const ok = await handleRevoke(confirmAction.email, confirmAction.purge, true);
        if (ok) setConfirmAction(null);
        else setConfirmError('Unable to update student access. Please retry.');
        return;
      }
      if (confirmAction.type === 'restore-access') {
        const ok = await handleReapprove(confirmAction.entry, true);
        if (ok) setConfirmAction(null);
        else setConfirmError('Unable to restore student access. Please retry.');
        return;
      }
      if (confirmAction.type === 'toggle-disable') {
        const ok = await handleToggleDisable(confirmAction.email, confirmAction.nextDisabled, true);
        if (ok) setConfirmAction(null);
        else setConfirmError('Unable to update account status. Please retry.');
        return;
      }

      const endpoint =
        confirmAction.type === 'reset'
          ? '/api/admin/devices/reset'
          : '/api/admin/devices/revoke-sessions';
      const payload =
        confirmAction.type === 'reset'
          ? { email: confirmAction.email, reason: resetReason.trim() || 'Administrator device reset' }
          : { email: confirmAction.email };

      const resp = await authenticatedFetch(
        endpoint,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
        { skipGlobalInvalidation: true }
      );
      const data = (await resp.json()) as {
        ok?: boolean;
        code?: string;
        message?: string;
        error?: string;
      };

      if (resp.status === 403 && data.code === 'REAUTH_REQUIRED') {
        setReauthRequired(true);
        setConfirmError('Please re-enter your administrator password to verify your identity before continuing.');
        return;
      }

      if (!resp.ok || !data.ok) {
        setConfirmError(data.error || 'Action could not be completed.');
        return;
      }

      setFeedback({ ok: true, text: data.message || 'Device security state updated.' });
      setConfirmAction(null);
      await loadDevices();
    } catch {
      setConfirmError('Network error while contacting the server.');
    } finally {
      setConfirmBusy(false);
    }
  };

  const openAuditModal = async (email: string) => {
    setAuditModal({ email, loading: true, entries: [] });
    try {
      const resp = await authenticatedFetch(
        `/api/admin/devices/audit?email=${encodeURIComponent(email)}`,
        { method: 'GET' }
      );
      const data = (await resp.json()) as {
        ok?: boolean;
        auditLog?: DeviceAuditEntry[];
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        setAuditModal({
          email,
          loading: false,
          entries: [],
          error: data.error || 'Could not load audit history.',
        });
        return;
      }
      setAuditModal({
        email,
        loading: false,
        entries: Array.isArray(data.auditLog) ? data.auditLog : [],
      });
    } catch {
      setAuditModal({
        email,
        loading: false,
        entries: [],
        error: 'Network error while fetching audit history.',
      });
    }
  };

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (statusFilter !== 'all' && entry.status !== statusFilter) return false;
      if (!q) return true;
      return (
        entry.email.includes(q) ||
        (entry.fullName && entry.fullName.toLowerCase().includes(q)) ||
        (entry.note && entry.note.toLowerCase().includes(q))
      );
    });
  }, [entries, search, statusFilter]);

  const approvedCount = useMemo(
    () => entries.filter((e) => e.status === 'approved' && !e.disabled).length,
    [entries]
  );
  const revokedCount = useMemo(
    () => entries.filter((e) => e.status === 'revoked' || e.disabled).length,
    [entries]
  );

  const registeredDeviceCount = useMemo(
    () => deviceRows.filter((r) => r.device?.hasRegisteredDevice).length,
    [deviceRows]
  );
  const pendingCodeCount = useMemo(
    () => deviceRows.filter((r) => r.hasPendingEnrollmentCode).length,
    [deviceRows]
  );

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#303034]">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-[#D6B15A]">
            Administrator Control · Access &amp; Devices
          </p>
          <h1 className="font-display text-3xl font-semibold text-[#F2EBDD] mt-1">
            {activeTab === 'allowlist' ? 'Approved Student Allowlist' : 'Device & Session Security'}
          </h1>
          <p className="text-sm text-[#A7A29A] mt-1">
            {activeTab === 'allowlist'
              ? 'Only verified Firebase accounts whose lowercase email is approved here can access protected Engi Premium routes and course APIs.'
              : `Student mode: ${enforcementMode.toUpperCase()} · Activation code required: ${requireEnrollmentCode ? 'YES' : 'NO'} · Admin device required: ${requireAdminDevice ? 'YES' : 'NO'}.`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void (activeTab === 'allowlist' ? loadAllowlist() : loadDevices())}
          disabled={loading || devicesLoading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#18191C] border border-[#303034] hover:border-[#D6B15A] text-xs font-semibold text-[#E8D19A] cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading || devicesLoading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Section Tabs */}
      <div className="flex items-center gap-2 border-b border-[#303034]">
        <button
          type="button"
          onClick={() => setActiveTab('allowlist')}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
            activeTab === 'allowlist'
              ? 'border-[#D6B15A] text-[#E8D19A]'
              : 'border-transparent text-[#A7A29A] hover:text-[#F2EBDD]'
          }`}
        >
          Student Allowlist ({entries.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('devices')}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer inline-flex items-center gap-2 ${
            activeTab === 'devices'
              ? 'border-[#D6B15A] text-[#E8D19A]'
              : 'border-transparent text-[#A7A29A] hover:text-[#F2EBDD]'
          }`}
        >
          <Laptop className="w-4 h-4" />
          <span>Device Management</span>
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className={`text-xs rounded-xl p-3.5 border flex items-center justify-between gap-3 ${
            feedback.ok
              ? 'bg-[#43A779]/10 border-[#43A779]/35 text-[#43A779]'
              : 'bg-[#CF6666]/10 border-[#CF6666]/35 text-[#CF6666]'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {activeTab === 'allowlist' ? (
        <>
          {/* Summary Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-4">
              <p className="text-xs text-[#A7A29A]">Total Records</p>
              <p className="text-2xl font-semibold text-[#F2EBDD] tabular-nums mt-1">{entries.length}</p>
            </div>
            <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-4">
              <p className="text-xs text-[#A7A29A]">Active Approved Students</p>
              <p className="text-2xl font-semibold text-[#43A779] tabular-nums mt-1">{approvedCount}</p>
            </div>
            <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-4">
              <p className="text-xs text-[#A7A29A]">Revoked or Disabled</p>
              <p className="text-2xl font-semibold text-[#CF6666] tabular-nums mt-1">{revokedCount}</p>
            </div>
          </div>

          {/* Add Student Email Form */}
          <form
            onSubmit={handleAddEmails}
            className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-semibold text-[#F2EBDD] inline-flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#D6B15A]" />
                Approve Student Email(s)
              </h2>
              <span className="text-xs text-[#A7A29A]">Normalized lowercase automatically</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2 space-y-1.5">
                <label htmlFor="admin-approve-emails" className="block text-xs text-[#E8D19A]">
                  Student Email Address(es) — single email, or comma/newline separated for batch
                </label>
                <textarea
                  id="admin-approve-emails"
                  rows={2}
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="student1@example.com, student2@example.com"
                  className="w-full bg-[#111214] border border-[#303034] rounded-xl px-3.5 py-2.5 text-sm font-mono text-[#F2EBDD] placeholder-[#A7A29A]/60 focus:outline-none focus:border-[#D6B15A]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-approve-name" className="block text-xs text-[#A7A29A]">
                  Student Name (optional, single email)
                </label>
                <input
                  id="admin-approve-name"
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="e.g. Ayesha Khan"
                  className="w-full bg-[#111214] border border-[#303034] rounded-xl px-3.5 py-2.5 text-sm text-[#F2EBDD] placeholder-[#A7A29A]/60 focus:outline-none focus:border-[#D6B15A]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-approve-note" className="block text-xs text-[#A7A29A]">
                  Batch / Cohort Note (optional)
                </label>
                <input
                  id="admin-approve-note"
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="e.g. March 2027 ICAP ECS Batch"
                  className="w-full bg-[#111214] border border-[#303034] rounded-xl px-3.5 py-2.5 text-sm text-[#F2EBDD] placeholder-[#A7A29A]/60 focus:outline-none focus:border-[#D6B15A]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{submitting ? 'Saving to Allowlist...' : 'Approve Email Access'}</span>
            </button>
          </form>

          {/* Allowlist Table */}
          <section className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#A7A29A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search approved emails, names, or cohort notes..."
                  className="w-full bg-[#111214] border border-[#303034] rounded-xl pl-10 pr-4 py-2 text-sm text-[#F2EBDD] placeholder-[#A7A29A]/60 focus:outline-none focus:border-[#D6B15A]"
                />
              </div>

              <div className="flex items-center gap-1.5 bg-[#111214] border border-[#303034] rounded-xl p-1">
                {(['all', 'approved', 'revoked'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setStatusFilter(tab)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer whitespace-nowrap ${
                      statusFilter === tab
                        ? 'bg-[#202124] text-[#E8D19A]'
                        : 'text-[#A7A29A] hover:text-[#F2EBDD]'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="py-10 text-center text-sm text-[#A7A29A]">
                Loading approved student list...
              </div>
            ) : filteredEntries.length === 0 ? (
              <div className="bg-[#111214] border border-[#303034] rounded-xl p-8 text-center space-y-2">
                <p className="text-sm font-medium text-[#F2EBDD]">No student emails found</p>
                <p className="text-xs text-[#A7A29A]">
                  Add student emails above to grant verified accounts access to Engi Premium.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#303034] border border-[#303034] rounded-xl overflow-hidden">
                {filteredEntries.map((entry) => {
                  const isBusy = busyEmail === entry.email;
                  return (
                    <div
                      key={entry.email}
                      className="bg-[#111214] px-4 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-mono text-sm text-[#F2EBDD] break-all">
                            {entry.email}
                          </span>
                          {entry.disabled ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#CF6666]">
                              <Ban className="w-3.5 h-3.5" />
                              Disabled
                            </span>
                          ) : entry.status === 'approved' ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#43A779]">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Approved
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#D69B44]">
                              <UserX className="w-3.5 h-3.5" />
                              Revoked
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#A7A29A]">
                          {entry.fullName ? `${entry.fullName} · ` : ''}
                          {entry.note ? `${entry.note} · ` : ''}
                          Added by {entry.addedBy} · Updated{' '}
                          {new Date(entry.updatedAt).toLocaleDateString()}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {entry.status === 'approved' ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleRevoke(entry.email, false)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18191C] border border-[#303034] hover:border-[#D69B44] text-xs font-medium text-[#E8D19A] cursor-pointer disabled:opacity-50"
                          >
                            <UserX className="w-3.5 h-3.5" />
                            <span>Revoke</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleReapprove(entry)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18191C] border border-[#303034] hover:border-[#43A779] text-xs font-medium text-[#43A779] cursor-pointer disabled:opacity-50"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleDisable(entry.email, !entry.disabled)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18191C] border border-[#303034] hover:border-[#CF6666] text-xs font-medium text-[#A7A29A] hover:text-[#F2EBDD] cursor-pointer disabled:opacity-50"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>{entry.disabled ? 'Enable' : 'Disable'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleRevoke(entry.email, true)}
                          aria-label={`Delete ${entry.email} from allowlist`}
                          className="p-1.5 rounded-lg bg-[#18191C] border border-[#303034] hover:border-[#CF6666] text-[#A7A29A] hover:text-[#CF6666] cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      ) : (
        <>
          {/* Device Summary Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-4">
              <p className="text-xs text-[#A7A29A]">Enforcement Mode</p>
              <p className="text-2xl font-semibold text-[#E8D19A] uppercase mt-1">{enforcementMode}</p>
            </div>
            <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-4">
              <p className="text-xs text-[#A7A29A]">Registered Devices</p>
              <p className="text-2xl font-semibold text-[#43A779] tabular-nums mt-1">
                {registeredDeviceCount}
              </p>
            </div>
            <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-4">
              <p className="text-xs text-[#A7A29A]">Pending Activation Codes</p>
              <p className="text-2xl font-semibold text-[#D6B15A] tabular-nums mt-1">
                {pendingCodeCount}
              </p>
            </div>
          </div>

          {/* Device Table */}
          <section className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#A7A29A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={deviceSearch}
                  onChange={(e) => setDeviceSearch(e.target.value)}
                  placeholder="Search students by email, name, or cohort note..."
                  className="w-full bg-[#111214] border border-[#303034] rounded-xl pl-10 pr-4 py-2 text-sm text-[#F2EBDD] placeholder-[#A7A29A]/60 focus:outline-none focus:border-[#D6B15A]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5 bg-[#111214] border border-[#303034] rounded-xl p-1">
                {([
                  { id: 'all', label: 'All' },
                  { id: 'registered', label: 'Registered' },
                  { id: 'unregistered', label: 'Unregistered' },
                  { id: 'pending_code', label: 'Pending Code' },
                ] as const).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDeviceFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
                      deviceFilter === tab.id
                        ? 'bg-[#202124] text-[#E8D19A]'
                        : 'text-[#A7A29A] hover:text-[#F2EBDD]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {devicesLoading ? (
              <div className="py-10 text-center text-sm text-[#A7A29A]">
                Loading registered device status...
              </div>
            ) : deviceRows.length === 0 ? (
              <div className="bg-[#111214] border border-[#303034] rounded-xl p-8 text-center space-y-2">
                <p className="text-sm font-medium text-[#F2EBDD]">No matching student records</p>
                <p className="text-xs text-[#A7A29A]">
                  Approve student emails first, then issue one-time activation codes or manage their registered browsers here.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#303034] border border-[#303034] rounded-xl overflow-hidden">
                {deviceRows.map((row) => {
                  const busy = deviceBusyEmail === row.email;
                  const registered = Boolean(row.device?.hasRegisteredDevice);
                  return (
                    <div
                      key={row.email}
                      className="bg-[#111214] px-4 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-mono text-sm text-[#F2EBDD] break-all">
                            {row.email}
                          </span>
                          {registered ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#43A779]">
                              <Laptop className="w-3.5 h-3.5" />
                              Registered
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#A7A29A]">
                              Unregistered
                            </span>
                          )}
                          {row.hasPendingEnrollmentCode && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#D6B15A]">
                              <KeyRound className="w-3.5 h-3.5" />
                              Code Pending
                            </span>
                          )}
                          {row.device?.hasActiveSession && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#E8D19A]">
                              Active Session
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#A7A29A]">
                          {row.device?.deviceLabel ? `${row.device.deviceLabel} · ` : ''}
                          {row.device?.lastActiveAt
                            ? `Last active ${new Date(row.device.lastActiveAt).toLocaleString()} · `
                            : ''}
                          {row.hasPendingEnrollmentCode && row.enrollmentCodeExpiresAt
                            ? `Code expires ${new Date(row.enrollmentCodeExpiresAt).toLocaleDateString()}`
                            : !registered
                            ? 'No browser security key bound yet'
                            : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busy || row.status !== 'approved'}
                          onClick={() => void handleIssueCode(row.email)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18191C] border border-[#303034] hover:border-[#D6B15A] text-xs font-medium text-[#E8D19A] cursor-pointer disabled:opacity-50"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>{row.hasPendingEnrollmentCode ? 'Replace Code' : 'Issue Code'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={busy || !row.device?.hasActiveSession}
                          onClick={() => openConfirmAction({ type: 'revoke-sessions', email: row.email })}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18191C] border border-[#303034] hover:border-[#D69B44] text-xs font-medium text-[#A7A29A] hover:text-[#F2EBDD] cursor-pointer disabled:opacity-50"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Revoke Sessions</span>
                        </button>

                        <button
                          type="button"
                          disabled={busy || (!registered && !row.hasPendingEnrollmentCode)}
                          onClick={() => openConfirmAction({ type: 'reset', email: row.email })}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18191C] border border-[#303034] hover:border-[#CF6666] text-xs font-medium text-[#CF6666] cursor-pointer disabled:opacity-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reset Device</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void openAuditModal(row.email)}
                          aria-label={`View audit log for ${row.email}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18191C] border border-[#303034] hover:border-[#D6B15A] text-xs font-medium text-[#A7A29A] hover:text-[#F2EBDD] cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5" />
                          <span>Audit</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {/* One-Time Activation Code Modal */}
      {issuedCodeModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-[#18191C] border border-[#303034] rounded-2xl max-w-md w-full p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-mono uppercase tracking-wider text-[#D6B15A]">
                  One-Time Activation Code
                </p>
                <h2 className="font-display text-xl font-semibold text-[#F2EBDD] mt-1">
                  Share Securely With Student
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIssuedCodeModal(null)}
                aria-label="Close modal"
                className="text-[#A7A29A] hover:text-[#F2EBDD] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 text-xs text-[#A7A29A]">
              <p>
                Issued for <span className="font-mono text-[#F2EBDD]">{issuedCodeModal.email}</span>
              </p>
              <p>
                Expires {new Date(issuedCodeModal.expiresAt).toLocaleString()}. Only a salted hash is stored on the server, so this plaintext code <strong className="text-[#E8D19A]">will not be shown again</strong>.
              </p>
              {issuedCodeModal.note && (
                <p className="rounded-xl bg-[#D69B44]/10 border border-[#D69B44]/35 text-[#E8D19A] p-2.5">
                  {issuedCodeModal.note}
                </p>
              )}
            </div>

            <div className="bg-[#111214] border border-[#D6B15A]/45 rounded-xl p-4 flex items-center justify-between gap-3">
              <span className="font-mono text-lg font-semibold tracking-widest text-[#E8D19A] select-all">
                {issuedCodeModal.code}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D6B15A] text-[#090A0D] text-xs font-semibold hover:bg-[#E8D19A] cursor-pointer shrink-0"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
                <span>{copiedCode ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIssuedCodeModal(null)}
              className="w-full py-2.5 rounded-xl bg-[#202124] border border-[#303034] hover:border-[#D6B15A] text-sm font-medium text-[#F2EBDD] cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Confirm Reset / Revoke Sessions Modal (with fresh password reauth support) */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={executeConfirmAction}
            className="bg-[#18191C] border border-[#303034] rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-mono uppercase tracking-wider text-[#CF6666]">
                  Confirm Sensitive Action
                </p>
                <h2 className="font-display text-xl font-semibold text-[#F2EBDD] mt-1">
                  {confirmAction.type === 'approve-emails'
                    ? confirmAction.emails.length === 1
                      ? 'Confirm Student Approval'
                      : `Confirm Bulk Approval (${confirmAction.emails.length})`
                    : confirmAction.type === 'reset'
                    ? 'Reset Registered Device'
                    : confirmAction.type === 'revoke-sessions'
                    ? 'Revoke Active Sessions'
                    : confirmAction.type === 'issue-code'
                    ? 'Confirm Activation Code'
                    : confirmAction.type === 'revoke-access'
                    ? confirmAction.purge
                      ? 'Delete Student Record'
                      : 'Revoke Student Access'
                    : confirmAction.type === 'restore-access'
                    ? 'Restore Student Access'
                    : confirmAction.nextDisabled
                    ? 'Disable Student Account'
                    : 'Re-enable Student Account'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setReauthPassword('');
                  setConfirmAction(null);
                }}
                aria-label="Close modal"
                className="text-[#A7A29A] hover:text-[#F2EBDD] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-[#A7A29A] leading-relaxed">
              {confirmAction.type === 'approve-emails'
                ? `Re-confirm your administrator password once to approve ${confirmAction.emails.length} student email${confirmAction.emails.length === 1 ? '' : 's'} (${confirmAction.emails.slice(0, 3).join(', ')}${confirmAction.emails.length > 3 ? ` +${confirmAction.emails.length - 3} more` : ''}). Your form entries are preserved.`
                : confirmAction.type === 'reset'
                ? `This will unbind the registered browser key, invalidate all active sessions, and clear any pending code for ${confirmAction.email}. Course approval will be preserved so they can register a replacement device after receiving a new activation code.`
                : confirmAction.type === 'revoke-sessions'
                ? `This will immediately sign out all active sessions for ${confirmAction.email}. Their registered device key remains bound.`
                : confirmAction.type === 'issue-code'
                ? `Confirm your administrator password to issue a new single-use activation code for ${confirmAction.email}.`
                : confirmAction.type === 'revoke-access'
                ? confirmAction.purge
                  ? `Confirm your administrator password to remove ${confirmAction.email} from the allowlist and revoke active sessions.`
                  : `Confirm your administrator password to revoke course access and sign out active sessions for ${confirmAction.email}.`
                : confirmAction.type === 'restore-access'
                ? `Confirm your administrator password to restore course access for ${confirmAction.entry.email}.`
                : `Confirm your administrator password to ${confirmAction.nextDisabled ? 'disable' : 're-enable'} ${confirmAction.email}.`}
            </p>

            {confirmAction.type === 'reset' && (
              <div className="space-y-1.5">
                <label htmlFor="admin-reset-reason" className="block text-xs text-[#E8D19A]">
                  Audit Reason
                </label>
                <input
                  id="admin-reset-reason"
                  type="text"
                  value={resetReason}
                  onChange={(e) => setResetReason(e.target.value)}
                  className="w-full bg-[#111214] border border-[#303034] rounded-xl px-3.5 py-2 text-sm text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
                />
              </div>
            )}

            {reauthRequired && (
              <div className="space-y-1.5 pt-1">
                <label htmlFor="admin-reauth-password" className="block text-xs text-[#E8D19A]">
                  Re-enter Your Admin Password
                </label>
                <input
                  id="admin-reauth-password"
                  type="password"
                  autoComplete="current-password"
                  value={reauthPassword}
                  onChange={(e) => setReauthPassword(e.target.value)}
                  placeholder="Administrator password"
                  className="w-full bg-[#111214] border border-[#303034] rounded-xl px-3.5 py-2 text-sm text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
                />
              </div>
            )}

            {confirmError && (
              <div
                role="alert"
                className="text-xs rounded-xl p-3 border bg-[#CF6666]/10 border-[#CF6666]/35 text-[#CF6666]"
              >
                {confirmError}
              </div>
            )}

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setReauthPassword('');
                  setConfirmAction(null);
                }}
                className="flex-1 py-2.5 rounded-xl bg-[#111214] border border-[#303034] text-sm text-[#F2EBDD] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={confirmBusy}
                className="flex-1 py-2.5 rounded-xl bg-[#CF6666] text-[#090A0D] font-semibold text-sm hover:opacity-90 disabled:opacity-60 cursor-pointer"
              >
                {confirmBusy
                  ? 'Processing...'
                  : reauthRequired
                  ? 'Verify & Execute'
                  : confirmAction.type === 'reset'
                  ? 'Reset Device'
                  : confirmAction.type === 'revoke-sessions'
                  ? 'Revoke Sessions'
                  : 'Confirm Action'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Audit Log Modal */}
      {auditModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-[#18191C] border border-[#303034] rounded-2xl max-w-xl w-full p-6 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-mono uppercase tracking-wider text-[#D6B15A]">
                  Device Security Audit Log
                </p>
                <h2 className="font-display text-lg font-semibold text-[#F2EBDD] break-all mt-1">
                  {auditModal.email}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAuditModal(null)}
                aria-label="Close audit log"
                className="text-[#A7A29A] hover:text-[#F2EBDD] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 space-y-2 pr-1">
              {auditModal.loading ? (
                <p className="text-xs text-[#A7A29A] py-8 text-center">Loading audit events...</p>
              ) : auditModal.error ? (
                <p className="text-xs text-[#CF6666] py-6 text-center">{auditModal.error}</p>
              ) : auditModal.entries.length === 0 ? (
                <p className="text-xs text-[#A7A29A] py-8 text-center">
                  No device security events recorded yet for this student.
                </p>
              ) : (
                auditModal.entries.map((ev, idx) => (
                  <div
                    key={ev.id ?? idx}
                    className="bg-[#111214] border border-[#303034] rounded-xl p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[#E8D19A]">{ev.eventType}</span>
                      <span className="text-[#A7A29A]">
                        {new Date(ev.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-[#F2EBDD]">{ev.detail}</p>
                    <p className="text-[#A7A29A]">Actor: {ev.actor}</p>
                  </div>
                ))
              )}
            </div>

            <button
              type="button"
              onClick={() => setAuditModal(null)}
              className="w-full py-2.5 rounded-xl bg-[#202124] border border-[#303034] text-sm font-medium text-[#F2EBDD] cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

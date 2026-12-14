import {
  Ban,
  CheckCircle2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { authenticatedFetch } from '../services/authApiClient';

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

export function AdminAllowlistPage() {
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

  useEffect(() => {
    void loadAllowlist();
  }, [loadAllowlist]);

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

    setSubmitting(true);
    setFeedback(null);
    try {
      const resp = await authenticatedFetch('/api/admin/allowlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          rawTokens.length === 1
            ? {
                email: rawTokens[0],
                fullName: nameInput.trim() || undefined,
                note: noteInput.trim() || undefined,
              }
            : {
                emails: rawTokens,
                note: noteInput.trim() || undefined,
              }
        ),
      });
      const data = (await resp.json()) as { ok?: boolean; count?: number; error?: string };
      if (!resp.ok || !data.ok) {
        setFeedback({ ok: false, text: data.error || 'Unable to approve email address.' });
        return;
      }
      setEmailInput('');
      setNameInput('');
      setNoteInput('');
      setFeedback({
        ok: true,
        text: `Approved ${data.count || rawTokens.length} student email${(data.count || rawTokens.length) === 1 ? '' : 's'} in Cloudflare KV.`,
      });
      await loadAllowlist();
    } catch {
      setFeedback({ ok: false, text: 'Network error while updating allowlist.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = async (email: string, purge = false) => {
    setBusyEmail(email);
    setFeedback(null);
    try {
      const resp = await authenticatedFetch('/api/admin/allowlist', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, purge }),
      });
      const data = (await resp.json()) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        setFeedback({ ok: false, text: data.error || 'Failed to update access.' });
        return;
      }
      setFeedback({
        ok: true,
        text: purge ? `Removed ${email} from allowlist.` : `Revoked course access for ${email}.`,
      });
      await loadAllowlist();
    } finally {
      setBusyEmail(null);
    }
  };

  const handleReapprove = async (entry: AllowlistEntry) => {
    setBusyEmail(entry.email);
    setFeedback(null);
    try {
      const resp = await authenticatedFetch('/api/admin/allowlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: entry.email,
          fullName: entry.fullName,
          note: entry.note,
        }),
      });
      const data = (await resp.json()) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        setFeedback({ ok: false, text: data.error || 'Failed to restore approval.' });
        return;
      }
      setFeedback({ ok: true, text: `Restored approved access for ${entry.email}.` });
      await loadAllowlist();
    } finally {
      setBusyEmail(null);
    }
  };

  const handleToggleDisable = async (email: string, nextDisabled: boolean) => {
    setBusyEmail(email);
    setFeedback(null);
    try {
      const resp = await authenticatedFetch('/api/admin/users/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, disabled: nextDisabled }),
      });
      const data = (await resp.json()) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        setFeedback({ ok: false, text: data.error || 'Failed to update account status.' });
        return;
      }
      setFeedback({
        ok: true,
        text: nextDisabled ? `Disabled account ${email}.` : `Re-enabled account ${email}.`,
      });
      await loadAllowlist();
    } finally {
      setBusyEmail(null);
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

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#303034]">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-[#D6B15A]">
            Administrator Control · Cloudflare KV
          </p>
          <h1 className="font-display text-3xl font-semibold text-[#F2EBDD] mt-1">
            Approved Student Allowlist
          </h1>
          <p className="text-sm text-[#A7A29A] mt-1">
            Only verified Firebase accounts whose lowercase email is approved here can access protected Engi Premium routes and course APIs.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAllowlist()}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#18191C] border border-[#303034] hover:border-[#D6B15A] text-xs font-semibold text-[#E8D19A] cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh List</span>
        </button>
      </div>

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

      {feedback && (
        <div
          role="status"
          className={`text-xs rounded-xl p-3.5 border ${
            feedback.ok
              ? 'bg-[#43A779]/10 border-[#43A779]/35 text-[#43A779]'
              : 'bg-[#CF6666]/10 border-[#CF6666]/35 text-[#CF6666]'
          }`}
        >
          {feedback.text}
        </div>
      )}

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
    </div>
  );
}

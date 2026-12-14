import { useEffect, useState, type FormEvent } from 'react';
import { api, extractErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { WorkspaceLayout } from '../components/Layouts';
import {
  ConfirmModal,
  EmptyState,
  LoadingSkeleton,
  ModalDialog,
  PaginationBar,
  StatusTag,
  UrgencyTag,
} from '../components/UiPrimitives';
import type { BloodRequest, PageResponse, UrgencyLevel } from '../types/lifeflow';

const GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

export function BloodRequestsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.role === 'ADMIN';

  const [data, setData] = useState<PageResponse<BloodRequest> | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [urgencyFilter, setUrgencyFilter] = useState('');
  const [search, setSearch] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    bloodGroup: 'O+',
    unitsRequested: '2',
    urgency: 'NORMAL' as UrgencyLevel,
    patientReference: '',
    clinicalIndication: '',
    requiredByDate: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
  });

  const [rejectTarget, setRejectTarget] = useState<BloodRequest | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [issueTarget, setIssueTarget] = useState<BloodRequest | null>(null);
  const [crossmatchChecked, setCrossmatchChecked] = useState(false);
  const [clinicalNotes, setClinicalNotes] = useState('Major crossmatch compatible; antibody screen negative.');
  const [cancelTarget, setCancelTarget] = useState<BloodRequest | null>(null);
  const [detailTarget, setDetailTarget] = useState<BloodRequest | null>(null);

  const load = () => {
    setLoading(true);
    const endpoint = isAdmin ? '/requests' : '/requests/me';
    api
      .get<PageResponse<BloodRequest>>(endpoint, {
        params: {
          page,
          size: 15,
          status: statusFilter || undefined,
          urgency: urgencyFilter || undefined,
          search: search || undefined,
        },
      })
      .then((res) => setData(res.data))
      .catch((err) => showToast(extractErrorMessage(err), 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [page, statusFilter, urgencyFilter, isAdmin]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/requests', { ...createForm, unitsRequested: Number(createForm.unitsRequested) });
      showToast('Blood request submitted', 'success');
      setCreateOpen(false);
      setCreateForm({ ...createForm, patientReference: '', clinicalIndication: '' });
      load();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const handleApproveReserve = async (r: BloodRequest) => {
    try {
      await api.patch(`/requests/${r.id}/approve`, {
        clinicalVerificationNotes: 'Units atomically reserved pending pre-transfusion crossmatch.',
      });
      showToast(`Reserved ${r.unitsRequested}x ${r.bloodGroup} units for ${r.requestCode}`, 'success');
      load();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const handleReject = async (e: FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    try {
      await api.patch(`/requests/${rejectTarget.id}/reject`, { rejectionReason: rejectReason });
      showToast(`Request ${rejectTarget.requestCode} rejected`, 'info');
      setRejectTarget(null);
      setRejectReason('');
      load();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const handleIssue = async (e: FormEvent) => {
    e.preventDefault();
    if (!issueTarget) return;
    try {
      await api.patch(`/requests/${issueTarget.id}/issue`, {
        crossmatchVerified: crossmatchChecked,
        clinicalVerificationNotes: clinicalNotes,
      });
      showToast(`Units issued for ${issueTarget.requestCode}`, 'success');
      setIssueTarget(null);
      setCrossmatchChecked(false);
      load();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const handleCancel = async () => {
    if (!cancelTarget) return;
    try {
      await api.patch(`/requests/${cancelTarget.id}/cancel`);
      showToast(`Request ${cancelTarget.requestCode} cancelled; reserved units released`, 'success');
      setCancelTarget(null);
      load();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  return (
    <WorkspaceLayout title="Blood Request Management">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4">
          {isAdmin ? (
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="search"
                placeholder="Search code, hospital, patient..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (setPage(0), load())}
                className="w-60 rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
              <select
                value={statusFilter}
                onChange={(e) => { setStatusFilter(e.target.value); setPage(0); }}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                <option value="">All Statuses</option>
                <option value="PENDING">PENDING</option>
                <option value="RESERVED">RESERVED</option>
                <option value="ISSUED">ISSUED</option>
                <option value="REJECTED">REJECTED</option>
                <option value="CANCELLED">CANCELLED</option>
              </select>
              <select
                value={urgencyFilter}
                onChange={(e) => { setUrgencyFilter(e.target.value); setPage(0); }}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                <option value="">All Urgencies</option>
                <option value="CRITICAL">CRITICAL</option>
                <option value="URGENT">URGENT</option>
                <option value="NORMAL">NORMAL</option>
              </select>
              <button
                type="button"
                onClick={() => { setPage(0); load(); }}
                className="rounded-md bg-blue-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-800"
              >
                Filter
              </button>
            </div>
          ) : (
            <p className="text-sm text-slate-600">
              Track blood requests, view reserved unit IDs, or cancel eligible pending/reserved orders.
            </p>
          )}

          {!isAdmin && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="rounded-md bg-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-red-800 whitespace-nowrap"
            >
              Submit Blood Request
            </button>
          )}
        </div>

        {loading ? (
          <LoadingSkeleton rows={7} />
        ) : !data || data.content.length === 0 ? (
          <EmptyState title="No blood requests found" description="Requests matching your filter criteria will appear here." />
        ) : (
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Request Code</th>
                    {isAdmin && <th className="px-4 py-3">Hospital</th>}
                    <th className="px-4 py-3">Group</th>
                    <th className="px-4 py-3 text-right">Units</th>
                    <th className="px-4 py-3">Urgency</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Required By</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.content.map((r) => (
                    <tr
                      key={r.id}
                      className={`hover:bg-slate-50 ${
                        r.urgency === 'CRITICAL' && r.status === 'PENDING' ? 'bg-red-50/40' : ''
                      }`}
                    >
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setDetailTarget(r)}
                          className="font-mono-tabular font-semibold text-blue-700 hover:underline"
                        >
                          {r.requestCode}
                        </button>
                        <p className="text-xs text-slate-500">{r.patientReference}</p>
                      </td>
                      {isAdmin && <td className="px-4 py-3 text-slate-800">{r.hospitalName}</td>}
                      <td className="px-4 py-3 font-display font-bold text-red-700">{r.bloodGroup}</td>
                      <td className="px-4 py-3 text-right font-mono-tabular font-semibold">{r.unitsRequested}</td>
                      <td className="px-4 py-3"><UrgencyTag urgency={r.urgency} /></td>
                      <td className="px-4 py-3"><StatusTag status={r.status} /></td>
                      <td className="px-4 py-3 font-mono-tabular text-xs text-slate-600">{r.requiredByDate}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {isAdmin && r.status === 'PENDING' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleApproveReserve(r)}
                                className="rounded bg-blue-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-800"
                              >
                                Approve & Reserve
                              </button>
                              <button
                                type="button"
                                onClick={() => setRejectTarget(r)}
                                className="rounded border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {isAdmin && r.status === 'RESERVED' && (
                            <button
                              type="button"
                              onClick={() => { setIssueTarget(r); setCrossmatchChecked(false); }}
                              className="rounded bg-emerald-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-800"
                            >
                              Verify & Issue
                            </button>
                          )}
                          {(r.status === 'PENDING' || r.status === 'RESERVED') && (
                            <button
                              type="button"
                              onClick={() => setCancelTarget(r)}
                              className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={data.page}
              totalPages={data.totalPages}
              totalElements={data.totalElements}
              onPageChange={setPage}
            />
          </div>
        )}
      </div>

      {/* Create Request Modal */}
      <ModalDialog open={createOpen} title="Submit Blood Request" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Blood Group</label>
              <select
                value={createForm.bloodGroup}
                onChange={(e) => setCreateForm({ ...createForm, bloodGroup: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Units Requested</label>
              <input
                type="number"
                min={1}
                max={20}
                required
                value={createForm.unitsRequested}
                onChange={(e) => setCreateForm({ ...createForm, unitsRequested: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Urgency</label>
              <select
                value={createForm.urgency}
                onChange={(e) => setCreateForm({ ...createForm, urgency: e.target.value as UrgencyLevel })}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="NORMAL">NORMAL</option>
                <option value="URGENT">URGENT</option>
                <option value="CRITICAL">CRITICAL</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Required By</label>
              <input
                type="date"
                required
                value={createForm.requiredByDate}
                onChange={(e) => setCreateForm({ ...createForm, requiredByDate: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Patient Reference</label>
            <input
              required
              placeholder="PAT-9104"
              value={createForm.patientReference}
              onChange={(e) => setCreateForm({ ...createForm, patientReference: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Clinical Indication</label>
            <input
              required
              placeholder="Surgical standby"
              value={createForm.clinicalIndication}
              onChange={(e) => setCreateForm({ ...createForm, clinicalIndication: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-md border border-slate-200 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" className="rounded-md bg-red-700 px-4 py-2 text-sm font-semibold text-white">Submit Request</button>
          </div>
        </form>
      </ModalDialog>

      {/* Reject Modal */}
      <ModalDialog open={Boolean(rejectTarget)} title={`Reject ${rejectTarget?.requestCode}`} onClose={() => setRejectTarget(null)}>
        <form onSubmit={handleReject} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Clinical / Operational Rejection Reason</label>
            <textarea
              required
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Specify reason for rejecting this blood request..."
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setRejectTarget(null)} className="rounded-md border border-slate-200 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" className="rounded-md bg-red-700 px-4 py-2 text-sm font-semibold text-white">Confirm Rejection</button>
          </div>
        </form>
      </ModalDialog>

      {/* Crossmatch & Issue Modal */}
      <ModalDialog open={Boolean(issueTarget)} title={`Clinical Crossmatch & Issue (${issueTarget?.requestCode})`} onClose={() => setIssueTarget(null)}>
        <form onSubmit={handleIssue} className="space-y-4">
          <div className="rounded border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
            <p className="font-semibold text-slate-900">Reserved Units Assigned:</p>
            <p className="mt-1 font-mono-tabular">
              {issueTarget?.allocatedUnits.map((u) => u.unitCode).join(', ') || 'None'}
            </p>
          </div>
          <label className="flex items-start gap-2.5 text-sm text-slate-800">
            <input
              type="checkbox"
              required
              checked={crossmatchChecked}
              onChange={(e) => setCrossmatchChecked(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300"
            />
            <span>
              I confirm pre-transfusion ABO/Rh verification and major crossmatch compatibility have been clinically completed.
            </span>
          </label>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Clinical Verification Notes</label>
            <input
              required
              value={clinicalNotes}
              onChange={(e) => setClinicalNotes(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setIssueTarget(null)} className="rounded-md border border-slate-200 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800">
              Issue Blood Units
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Request Detail Modal */}
      <ModalDialog open={Boolean(detailTarget)} title={`Request Details · ${detailTarget?.requestCode}`} onClose={() => setDetailTarget(null)}>
        {detailTarget && (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div><span className="text-xs text-slate-500">Hospital</span><p className="font-medium">{detailTarget.hospitalName}</p></div>
              <div><span className="text-xs text-slate-500">Blood Group & Units</span><p className="font-bold text-red-700">{detailTarget.unitsRequested} × {detailTarget.bloodGroup}</p></div>
              <div><span className="text-xs text-slate-500">Patient Reference</span><p className="font-mono-tabular">{detailTarget.patientReference}</p></div>
              <div><span className="text-xs text-slate-500">Status</span><div className="mt-0.5"><StatusTag status={detailTarget.status} /></div></div>
            </div>
            <div><span className="text-xs text-slate-500">Clinical Indication</span><p>{detailTarget.clinicalIndication}</p></div>
            {detailTarget.clinicalVerificationNotes && (
              <div><span className="text-xs text-slate-500">Verification Notes</span><p>{detailTarget.clinicalVerificationNotes}</p></div>
            )}
            {detailTarget.rejectionReason && (
              <div className="rounded border border-red-200 bg-red-50 p-2.5 text-red-800">{detailTarget.rejectionReason}</div>
            )}
            <div>
              <span className="text-xs text-slate-500">Allocated Blood Units</span>
              {detailTarget.allocatedUnits.length === 0 ? (
                <p className="text-xs text-slate-500">No units currently allocated.</p>
              ) : (
                <ul className="mt-1 space-y-1">
                  {detailTarget.allocatedUnits.map((u) => (
                    <li key={u.unitId} className="flex items-center justify-between rounded border border-slate-200 px-3 py-1.5 font-mono-tabular text-xs">
                      <span>{u.unitCode} ({u.bloodGroup})</span>
                      <span>Exp {u.expirationDate} · {u.allocationStatus}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </ModalDialog>

      <ConfirmModal
        open={Boolean(cancelTarget)}
        title={`Cancel Request ${cancelTarget?.requestCode}`}
        message="Cancelling a reserved blood request will automatically release all reserved blood units back to available inventory. Continue?"
        destructive
        confirmLabel="Cancel & Release Units"
        onConfirm={handleCancel}
        onCancel={() => setCancelTarget(null)}
      />
    </WorkspaceLayout>
  );
}

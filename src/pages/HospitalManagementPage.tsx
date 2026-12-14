import { useEffect, useState } from 'react';
import { api, extractErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import { WorkspaceLayout } from '../components/Layouts';
import { ConfirmModal, EmptyState, LoadingSkeleton, PaginationBar, StatusTag } from '../components/UiPrimitives';
import type { HospitalApprovalStatus, HospitalProfile, PageResponse } from '../types/lifeflow';

export function HospitalManagementPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<PageResponse<HospitalProfile> | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [pendingAction, setPendingAction] = useState<{ hospital: HospitalProfile; next: HospitalApprovalStatus } | null>(null);

  const load = () => {
    setLoading(true);
    api
      .get<PageResponse<HospitalProfile>>('/hospitals', {
        params: {
          page,
          size: 12,
          status: statusFilter || undefined,
          search: search || undefined,
        },
      })
      .then((res) => setData(res.data))
      .catch((err) => showToast(extractErrorMessage(err), 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [page, statusFilter]);

  const handleApproval = async () => {
    if (!pendingAction) return;
    try {
      await api.patch(`/hospitals/${pendingAction.hospital.id}/approval`, {
        approvalStatus: pendingAction.next,
      });
      showToast(`Hospital marked as ${pendingAction.next}`, 'success');
      setPendingAction(null);
      load();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  return (
    <WorkspaceLayout title="Hospital Account Management">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="search"
              placeholder="Search hospital, license, or city..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (setPage(0), load())}
              className="w-64 rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(0);
              }}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
            >
              <option value="">All Approval Statuses</option>
              <option value="PENDING">PENDING</option>
              <option value="APPROVED">APPROVED</option>
              <option value="REJECTED">REJECTED</option>
            </select>
            <button
              type="button"
              onClick={() => { setPage(0); load(); }}
              className="rounded-md bg-blue-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-800"
            >
              Search
            </button>
          </div>
          <span className="font-mono-tabular text-xs text-slate-500">
            {data ? `${data.totalElements} hospitals` : ''}
          </span>
        </div>

        {loading ? (
          <LoadingSkeleton rows={6} />
        ) : !data || data.content.length === 0 ? (
          <EmptyState title="No hospitals found" description="No hospitals match your active filter criteria." />
        ) : (
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Hospital Name</th>
                    <th className="px-4 py-3">License</th>
                    <th className="px-4 py-3">Contact</th>
                    <th className="px-4 py-3">City</th>
                    <th className="px-4 py-3">Approval</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.content.map((h) => (
                    <tr key={h.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{h.hospitalName}</p>
                        <p className="text-xs text-slate-500">{h.email}</p>
                      </td>
                      <td className="px-4 py-3 font-mono-tabular text-xs font-semibold text-slate-700">
                        {h.licenseNumber}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{h.contactPerson}</td>
                      <td className="px-4 py-3 text-slate-700">{h.city}</td>
                      <td className="px-4 py-3"><StatusTag status={h.approvalStatus} /></td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-2">
                          {h.approvalStatus !== 'APPROVED' && (
                            <button
                              type="button"
                              onClick={() => setPendingAction({ hospital: h, next: 'APPROVED' })}
                              className="rounded bg-blue-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-800"
                            >
                              Approve
                            </button>
                          )}
                          {h.approvalStatus !== 'REJECTED' && (
                            <button
                              type="button"
                              onClick={() => setPendingAction({ hospital: h, next: 'REJECTED' })}
                              className="rounded border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
                            >
                              Reject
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

      <ConfirmModal
        open={Boolean(pendingAction)}
        title={`Set Hospital Status to ${pendingAction?.next}`}
        message={`Confirm changing verification status for ${pendingAction?.hospital.hospitalName} (${pendingAction?.hospital.licenseNumber}) to ${pendingAction?.next}?`}
        destructive={pendingAction?.next === 'REJECTED'}
        confirmLabel={pendingAction?.next === 'APPROVED' ? 'Approve Hospital' : 'Reject Hospital'}
        onConfirm={handleApproval}
        onCancel={() => setPendingAction(null)}
      />
    </WorkspaceLayout>
  );
}

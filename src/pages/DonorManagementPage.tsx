import { useEffect, useState } from 'react';
import { api, extractErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import { WorkspaceLayout } from '../components/Layouts';
import { ConfirmModal, EmptyState, LoadingSkeleton, PaginationBar } from '../components/UiPrimitives';
import type { DonorProfile, PageResponse } from '../types/lifeflow';

const GROUPS = ['', 'O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

export function DonorManagementPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<PageResponse<DonorProfile> | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [bloodGroup, setBloodGroup] = useState('');
  const [search, setSearch] = useState('');
  const [confirmTarget, setConfirmTarget] = useState<DonorProfile | null>(null);

  const load = () => {
    setLoading(true);
    api
      .get<PageResponse<DonorProfile>>('/donors', {
        params: {
          page,
          size: 12,
          bloodGroup: bloodGroup || undefined,
          search: search || undefined,
        },
      })
      .then((res) => setData(res.data))
      .catch((err) => showToast(extractErrorMessage(err), 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [page, bloodGroup]);

  const handleToggle = async () => {
    if (!confirmTarget) return;
    try {
      await api.patch(`/donors/${confirmTarget.id}/status`, { active: !confirmTarget.active });
      showToast(`Donor account ${confirmTarget.active ? 'deactivated' : 'activated'}`, 'success');
      setConfirmTarget(null);
      load();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  return (
    <WorkspaceLayout title="Donor Management">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="search"
              placeholder="Search name, email, or city..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (setPage(0), load())}
              className="w-64 rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
            <select
              value={bloodGroup}
              onChange={(e) => {
                setBloodGroup(e.target.value);
                setPage(0);
              }}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
            >
              <option value="">All Blood Groups</option>
              {GROUPS.filter(Boolean).map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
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
            {data ? `${data.totalElements} registered donors` : ''}
          </span>
        </div>

        {loading ? (
          <LoadingSkeleton rows={7} />
        ) : !data || data.content.length === 0 ? (
          <EmptyState title="No donors found" description="Adjust your search term or blood group filter." />
        ) : (
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Donor Name</th>
                    <th className="px-4 py-3">Blood</th>
                    <th className="px-4 py-3">City</th>
                    <th className="px-4 py-3">Weight</th>
                    <th className="px-4 py-3">Eligibility</th>
                    <th className="px-4 py-3">Last Donation</th>
                    <th className="px-4 py-3">Account</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.content.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{d.fullName}</p>
                        <p className="text-xs text-slate-500">{d.email}</p>
                      </td>
                      <td className="px-4 py-3 font-display font-bold text-red-700">{d.bloodGroup}</td>
                      <td className="px-4 py-3 text-slate-700">{d.city}</td>
                      <td className="px-4 py-3 font-mono-tabular text-slate-700">{d.weightKg} kg</td>
                      <td className="px-4 py-3">
                        {d.eligible ? (
                          <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                            ELIGIBLE
                          </span>
                        ) : (
                          <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
                            DEFERRED
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono-tabular text-xs text-slate-600">
                        {d.lastDonationDate || 'Never'}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setConfirmTarget(d)}
                          className={`rounded border px-2.5 py-1 text-xs font-medium ${
                            d.active
                              ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                              : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          }`}
                        >
                          {d.active ? 'Deactivate' : 'Activate'}
                        </button>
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
        open={Boolean(confirmTarget)}
        title={confirmTarget?.active ? 'Deactivate Donor Account' : 'Activate Donor Account'}
        message={`Are you sure you want to ${confirmTarget?.active ? 'deactivate' : 'activate'} ${confirmTarget?.fullName}?`}
        destructive={Boolean(confirmTarget?.active)}
        confirmLabel={confirmTarget?.active ? 'Deactivate' : 'Activate'}
        onConfirm={handleToggle}
        onCancel={() => setConfirmTarget(null)}
      />
    </WorkspaceLayout>
  );
}

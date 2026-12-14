import { useEffect, useState, type FormEvent } from 'react';
import { api, extractErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { WorkspaceLayout } from '../components/Layouts';
import {
  EmptyState,
  LoadingSkeleton,
  ModalDialog,
  PaginationBar,
  StatusTag,
} from '../components/UiPrimitives';
import type { InventoryTransaction, InventoryUnit, PageResponse, UnitStatus } from '../types/lifeflow';

const GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

export function InventoryPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.role === 'ADMIN';

  const [tab, setTab] = useState<'units' | 'expiring' | 'transactions'>('units');
  const [unitsPage, setUnitsPage] = useState<PageResponse<InventoryUnit> | null>(null);
  const [expiringUnits, setExpiringUnits] = useState<InventoryUnit[]>([]);
  const [txPage, setTxPage] = useState<PageResponse<InventoryTransaction> | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [bloodGroup, setBloodGroup] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [addOpen, setAddOpen] = useState(false);

  const today = new Date().toISOString().slice(0, 10);
  const expDefault = new Date(Date.now() + 42 * 86_400_000).toISOString().slice(0, 10);
  const [form, setForm] = useState({
    unitCode: '',
    bloodGroup: 'O+',
    volumeMl: '450',
    collectionDate: today,
    expirationDate: expDefault,
    storageLocation: 'Cold Bank A-1',
    verified: true,
  });

  const loadUnits = () => {
    setLoading(true);
    api
      .get<PageResponse<InventoryUnit>>('/inventory', {
        params: {
          page,
          size: 15,
          bloodGroup: bloodGroup || undefined,
          status: status || undefined,
          search: search || undefined,
        },
      })
      .then((res) => setUnitsPage(res.data))
      .catch((err) => showToast(extractErrorMessage(err), 'error'))
      .finally(() => setLoading(false));
  };

  const loadExpiring = () => {
    setLoading(true);
    api
      .get<InventoryUnit[]>('/inventory/expiring')
      .then((res) => setExpiringUnits(res.data))
      .catch((err) => showToast(extractErrorMessage(err), 'error'))
      .finally(() => setLoading(false));
  };

  const loadTransactions = () => {
    setLoading(true);
    api
      .get<PageResponse<InventoryTransaction>>('/inventory/transactions', { params: { page, size: 15 } })
      .then((res) => setTxPage(res.data))
      .catch((err) => showToast(extractErrorMessage(err), 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (tab === 'units') loadUnits();
    else if (tab === 'expiring') loadExpiring();
    else loadTransactions();
  }, [tab, page, bloodGroup, status]);

  const handleAddUnit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/inventory', { ...form, volumeMl: Number(form.volumeMl) });
      showToast(`Registered blood unit ${form.unitCode.toUpperCase()}`, 'success');
      setAddOpen(false);
      setForm({ ...form, unitCode: '' });
      loadUnits();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const handleStatusChange = async (unitId: number, nextStatus: UnitStatus) => {
    try {
      await api.patch(`/inventory/${unitId}/status`, { status: nextStatus, notes: `Updated to ${nextStatus} via console` });
      showToast(`Unit updated to ${nextStatus}`, 'success');
      if (tab === 'units') loadUnits();
      else loadExpiring();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  return (
    <WorkspaceLayout title="Blood Inventory Management">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => { setTab('units'); setPage(0); }}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold ${
                tab === 'units' ? 'bg-blue-700 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Blood Units
            </button>
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => { setTab('expiring'); setPage(0); }}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-semibold ${
                    tab === 'expiring' ? 'bg-blue-700 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Expiring Within 7 Days
                </button>
                <button
                  type="button"
                  onClick={() => { setTab('transactions'); setPage(0); }}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-semibold ${
                    tab === 'transactions' ? 'bg-blue-700 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Transaction Ledger
                </button>
              </>
            )}
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="rounded-md bg-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-red-800 whitespace-nowrap"
            >
              Add Blood Unit
            </button>
          )}
        </div>

        {tab === 'units' && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-4">
            <input
              type="search"
              placeholder="Search unit code or bank..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (setPage(0), loadUnits())}
              className="w-60 rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
            <select
              value={bloodGroup}
              onChange={(e) => { setBloodGroup(e.target.value); setPage(0); }}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
            >
              <option value="">All Blood Groups</option>
              {GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
            <select
              value={status}
              onChange={(e) => { setStatus(e.target.value); setPage(0); }}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
            >
              <option value="">All Statuses</option>
              <option value="AVAILABLE">AVAILABLE</option>
              <option value="RESERVED">RESERVED</option>
              <option value="ISSUED">ISSUED</option>
              <option value="EXPIRED">EXPIRED</option>
              <option value="QUARANTINED">QUARANTINED</option>
            </select>
            <button
              type="button"
              onClick={() => { setPage(0); loadUnits(); }}
              className="rounded-md bg-blue-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-800"
            >
              Filter
            </button>
          </div>
        )}

        {loading ? (
          <LoadingSkeleton rows={7} />
        ) : tab === 'units' ? (
          !unitsPage || unitsPage.content.length === 0 ? (
            <EmptyState title="No blood units found" description="Adjust filters or add a verified blood unit." />
          ) : (
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Unit Code</th>
                      <th className="px-4 py-3">Blood Group</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Volume</th>
                      <th className="px-4 py-3">Collected</th>
                      <th className="px-4 py-3">Expires</th>
                      <th className="px-4 py-3">Storage</th>
                      {isAdmin && <th className="px-4 py-3 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {unitsPage.content.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono-tabular font-semibold text-slate-900">{u.unitCode}</td>
                        <td className="px-4 py-3 font-display font-bold text-red-700">{u.bloodGroup}</td>
                        <td className="px-4 py-3"><StatusTag status={u.status} /></td>
                        <td className="px-4 py-3 text-right font-mono-tabular">{u.volumeMl} mL</td>
                        <td className="px-4 py-3 font-mono-tabular text-xs text-slate-600">{u.collectionDate}</td>
                        <td className="px-4 py-3 font-mono-tabular text-xs">
                          <span className={u.expiringSoon ? 'font-bold text-amber-700' : 'text-slate-600'}>
                            {u.expirationDate}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">{u.storageLocation}</td>
                        {isAdmin && (
                          <td className="px-4 py-3 text-right">
                            {u.status === 'AVAILABLE' && (
                              <div className="inline-flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(u.id, 'QUARANTINED')}
                                  className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
                                >
                                  Quarantine
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(u.id, 'EXPIRED')}
                                  className="rounded border border-red-200 bg-red-50 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
                                >
                                  Expire
                                </button>
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                page={unitsPage.page}
                totalPages={unitsPage.totalPages}
                totalElements={unitsPage.totalElements}
                onPageChange={setPage}
              />
            </div>
          )
        ) : tab === 'expiring' ? (
          expiringUnits.length === 0 ? (
            <EmptyState title="No units expiring soon" description="All available units have more than 7 days of shelf life remaining." />
          ) : (
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Unit Code</th>
                    <th className="px-4 py-3">Group</th>
                    <th className="px-4 py-3">Expiration Date</th>
                    <th className="px-4 py-3">Storage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expiringUnits.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono-tabular font-semibold">{u.unitCode}</td>
                      <td className="px-4 py-3 font-bold text-red-700">{u.bloodGroup}</td>
                      <td className="px-4 py-3 font-mono-tabular text-amber-800">{u.expirationDate}</td>
                      <td className="px-4 py-3 text-slate-700">{u.storageLocation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : !txPage || txPage.content.length === 0 ? (
          <EmptyState title="No transactions yet" description="Inventory ledger movements appear here." />
        ) : (
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Unit Code</th>
                    <th className="px-4 py-3">Group</th>
                    <th className="px-4 py-3">Transaction</th>
                    <th className="px-4 py-3">Request Ref</th>
                    <th className="px-4 py-3">Performed By</th>
                    <th className="px-4 py-3">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {txPage.content.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono-tabular font-semibold">{t.unitCode}</td>
                      <td className="px-4 py-3 font-bold text-red-700">{t.bloodGroup}</td>
                      <td className="px-4 py-3"><StatusTag status={t.transactionType} /></td>
                      <td className="px-4 py-3 font-mono-tabular text-xs">{t.requestCode || '—'}</td>
                      <td className="px-4 py-3 text-slate-700">{t.performedByName}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{t.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={txPage.page}
              totalPages={txPage.totalPages}
              totalElements={txPage.totalElements}
              onPageChange={setPage}
            />
          </div>
        )}
      </div>

      <ModalDialog open={addOpen} title="Register Blood Unit" onClose={() => setAddOpen(false)}>
        <form onSubmit={handleAddUnit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Unique Unit Code</label>
              <input
                required
                placeholder="LF-90001"
                value={form.unitCode}
                onChange={(e) => setForm({ ...form, unitCode: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Blood Group</label>
              <select
                value={form.bloodGroup}
                onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Collection Date</label>
              <input
                type="date"
                required
                value={form.collectionDate}
                onChange={(e) => setForm({ ...form, collectionDate: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Expiration Date</label>
              <input
                type="date"
                required
                value={form.expirationDate}
                onChange={(e) => setForm({ ...form, expirationDate: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Volume (mL)</label>
              <input
                type="number"
                min={250}
                max={550}
                required
                value={form.volumeMl}
                onChange={(e) => setForm({ ...form, volumeMl: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Storage Bank</label>
              <input
                required
                value={form.storageLocation}
                onChange={(e) => setForm({ ...form, storageLocation: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              id="unitVerified"
              type="checkbox"
              checked={form.verified}
              onChange={(e) => setForm({ ...form, verified: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300"
            />
            <label htmlFor="unitVerified" className="text-sm text-slate-700">
              Serological screening & infectious disease testing verified
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="rounded-md border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800"
            >
              Save Unit
            </button>
          </div>
        </form>
      </ModalDialog>
    </WorkspaceLayout>
  );
}

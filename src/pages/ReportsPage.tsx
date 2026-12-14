import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { api, extractErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { WorkspaceLayout } from '../components/Layouts';
import { LoadingSkeleton, PaginationBar } from '../components/UiPrimitives';
import type { AuditLogItem, PageResponse } from '../types/lifeflow';

interface FulfillmentRow {
  blood_group: string;
  total_requests: number;
  issued_count: number;
  pending_count: number;
  total_units_requested: number;
}

export function ReportsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.role === 'ADMIN';

  const [fulfillment, setFulfillment] = useState<FulfillmentRow[]>([]);
  const [auditPage, setAuditPage] = useState<PageResponse<AuditLogItem> | null>(null);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(isAdmin);

  useEffect(() => {
    if (!isAdmin) return;
    setLoading(true);
    Promise.all([
      api.get<FulfillmentRow[]>('/reports/fulfillment'),
      api.get<PageResponse<AuditLogItem>>('/audit-logs', { params: { page, size: 15 } }),
    ])
      .then(([fulRes, auditRes]) => {
        setFulfillment(fulRes.data);
        setAuditPage(auditRes.data);
      })
      .catch((err) => showToast(extractErrorMessage(err), 'error'))
      .finally(() => setLoading(false));
  }, [isAdmin, page]);

  const downloadCsv = async (endpoint: string, filename: string) => {
    try {
      const res = await api.get(endpoint, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Downloaded ${filename}`, 'success');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  return (
    <WorkspaceLayout title="Reports & System Audit">
      <div className="space-y-6">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="font-display text-base font-semibold text-slate-950">Downloadable CSV Reports</h2>
          <p className="mt-1 text-sm text-slate-600">
            Export real-time operational records directly from the blood bank database.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => downloadCsv('/reports/requests/csv', 'lifeflow-requests.csv')}
              className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <Download className="h-3.5 w-3.5" />
              Blood Requests CSV
            </button>
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => downloadCsv('/reports/inventory/csv', 'lifeflow-inventory.csv')}
                  className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Blood Inventory CSV
                </button>
                <button
                  type="button"
                  onClick={() => downloadCsv('/reports/donations/csv', 'lifeflow-donations.csv')}
                  className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Donations Ledger CSV
                </button>
              </>
            )}
          </div>
        </div>

        {isAdmin && (
          loading ? (
            <LoadingSkeleton rows={6} />
          ) : (
            <>
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                <div className="border-b border-slate-200 px-5 py-4">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Blood Group Request Fulfillment Matrix (SQL Aggregation)
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <tr>
                        <th className="px-4 py-3">Blood Group</th>
                        <th className="px-4 py-3 text-right">Total Requests</th>
                        <th className="px-4 py-3 text-right">Issued</th>
                        <th className="px-4 py-3 text-right">Pending</th>
                        <th className="px-4 py-3 text-right">Total Units Requested</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {fulfillment.map((row) => (
                        <tr key={row.blood_group} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-display font-bold text-red-700">{row.blood_group}</td>
                          <td className="px-4 py-2.5 text-right font-mono-tabular">{row.total_requests}</td>
                          <td className="px-4 py-2.5 text-right font-mono-tabular">{row.issued_count}</td>
                          <td className="px-4 py-2.5 text-right font-mono-tabular">{row.pending_count}</td>
                          <td className="px-4 py-2.5 text-right font-mono-tabular font-semibold">{row.total_units_requested}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {auditPage && (
                <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                  <div className="border-b border-slate-200 px-5 py-4">
                    <h3 className="font-display text-sm font-semibold text-slate-900">
                      Security & Clinical Audit Trail
                    </h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <tr>
                          <th className="px-4 py-2.5">Timestamp</th>
                          <th className="px-4 py-2.5">Actor</th>
                          <th className="px-4 py-2.5">Action</th>
                          <th className="px-4 py-2.5">Entity</th>
                          <th className="px-4 py-2.5">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {auditPage.content.map((log) => (
                          <tr key={log.id} className="hover:bg-slate-50">
                            <td className="px-4 py-2.5 font-mono-tabular text-xs text-slate-600">
                              {log.createdAt.replace('T', ' ').slice(0, 19)}
                            </td>
                            <td className="px-4 py-2.5 text-xs text-slate-800">{log.actorEmail}</td>
                            <td className="px-4 py-2.5 font-mono-tabular text-xs font-semibold text-blue-800">{log.action}</td>
                            <td className="px-4 py-2.5 text-xs text-slate-600">{log.entityType} #{log.entityId}</td>
                            <td className="px-4 py-2.5 text-xs text-slate-600">{log.details}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <PaginationBar
                    page={auditPage.page}
                    totalPages={auditPage.totalPages}
                    totalElements={auditPage.totalElements}
                    onPageChange={setPage}
                  />
                </div>
              )}
            </>
          )
        )}
      </div>
    </WorkspaceLayout>
  );
}

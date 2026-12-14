import { useEffect, useState } from 'react';
import { api, extractErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import { WorkspaceLayout } from '../components/Layouts';
import { EmptyState, LoadingSkeleton, PaginationBar } from '../components/UiPrimitives';
import type { NotificationItem, PageResponse } from '../types/lifeflow';

export function NotificationsPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<PageResponse<NotificationItem> | null>(null);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    api
      .get<PageResponse<NotificationItem>>('/notifications', { params: { page, size: 15 } })
      .then((res) => setData(res.data))
      .catch((err) => showToast(extractErrorMessage(err), 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [page]);

  const markRead = async (id: number) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      load();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  return (
    <WorkspaceLayout title="Notifications & Clinical Alerts">
      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : !data || data.content.length === 0 ? (
        <EmptyState title="No notifications" description="Alerts about blood shortages, appointments, and requests will appear here." />
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="divide-y divide-slate-100">
            {data.content.map((n) => (
              <div key={n.id} className={`flex flex-wrap items-start justify-between gap-4 p-5 ${n.read ? 'bg-white' : 'bg-blue-50/40'}`}>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-slate-700">{n.category}</span>
                    <span>·</span>
                    <span className="font-mono-tabular">{n.createdAt.replace('T', ' ').slice(0, 16)}</span>
                    {!n.read && (
                      <>
                        <span>·</span>
                        <span className="font-semibold text-blue-700">Unread</span>
                      </>
                    )}
                  </div>
                  <h3 className="font-display text-sm font-semibold text-slate-950">{n.title}</h3>
                  <p className="text-sm text-slate-600">{n.message}</p>
                </div>
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => markRead(n.id)}
                    className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    Mark as Read
                  </button>
                )}
              </div>
            ))}
          </div>
          <PaginationBar
            page={data.page}
            totalPages={data.totalPages}
            totalElements={data.totalElements}
            onPageChange={setPage}
          />
        </div>
      )}
    </WorkspaceLayout>
  );
}

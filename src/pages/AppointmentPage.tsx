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
} from '../components/UiPrimitives';
import type { Appointment, PageResponse } from '../types/lifeflow';

const CENTERS = [
  'LifeFlow Central Blood Bank',
  'Austin North Donor Suite',
  'Metro Clinical Annex',
];

export function AppointmentPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.role === 'ADMIN';

  const [donorAppointments, setDonorAppointments] = useState<Appointment[]>([]);
  const [adminPage, setAdminPage] = useState<PageResponse<Appointment> | null>(null);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);

  const [bookOpen, setBookOpen] = useState(false);
  const defaultSlot = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 16);
  const [bookForm, setBookForm] = useState({
    scheduledAt: defaultSlot,
    centerName: CENTERS[0],
    notes: '',
  });

  const [verifyTarget, setVerifyTarget] = useState<Appointment | null>(null);
  const [verifyForm, setVerifyForm] = useState({
    hemoglobinLevel: '13.8',
    volumeMl: '450',
    storageLocation: 'Cold Bank A-1',
  });
  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null);

  const load = () => {
    setLoading(true);
    if (isAdmin) {
      api
        .get<PageResponse<Appointment>>('/appointments', { params: { page, size: 15 } })
        .then((res) => setAdminPage(res.data))
        .catch((err) => showToast(extractErrorMessage(err), 'error'))
        .finally(() => setLoading(false));
    } else {
      api
        .get<Appointment[]>('/appointments/me')
        .then((res) => setDonorAppointments(res.data))
        .catch((err) => showToast(extractErrorMessage(err), 'error'))
        .finally(() => setLoading(false));
    }
  };

  useEffect(() => {
    load();
  }, [page, isAdmin]);

  const handleBook = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/appointments', {
        scheduledAt: bookForm.scheduledAt.length === 16 ? `${bookForm.scheduledAt}:00` : bookForm.scheduledAt,
        centerName: bookForm.centerName,
        notes: bookForm.notes || null,
      });
      showToast('Donation appointment scheduled', 'success');
      setBookOpen(false);
      load();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const handleVerifyDonation = async (e: FormEvent) => {
    e.preventDefault();
    if (!verifyTarget) return;
    try {
      await api.patch(`/appointments/${verifyTarget.id}/status`, {
        status: 'COMPLETED',
        hemoglobinLevel: Number(verifyForm.hemoglobinLevel),
        volumeMl: Number(verifyForm.volumeMl),
        storageLocation: verifyForm.storageLocation,
      });
      showToast('Donation verified and blood unit added to inventory', 'success');
      setVerifyTarget(null);
      load();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const handleCancel = async () => {
    if (!cancelTarget) return;
    try {
      await api.delete(`/appointments/${cancelTarget.id}`);
      showToast('Appointment cancelled', 'success');
      setCancelTarget(null);
      load();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const rows = isAdmin ? adminPage?.content || [] : donorAppointments;

  return (
    <WorkspaceLayout title="Blood Donation Appointments">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-slate-600">
            {isAdmin
              ? 'Verify completed donor appointments to generate certificates and register new blood units.'
              : 'Schedule upcoming donation appointments or cancel pending slots.'}
          </p>
          {!isAdmin && (
            <button
              type="button"
              onClick={() => setBookOpen(true)}
              className="rounded-md bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 whitespace-nowrap"
            >
              Schedule Appointment
            </button>
          )}
        </div>

        {loading ? (
          <LoadingSkeleton rows={6} />
        ) : rows.length === 0 ? (
          <EmptyState
            title="No donation appointments"
            description={isAdmin ? 'Donor appointments will appear here.' : 'Book your next voluntary blood donation appointment.'}
          />
        ) : (
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Donor</th>
                    <th className="px-4 py-3">Blood Group</th>
                    <th className="px-4 py-3">Donation Center</th>
                    <th className="px-4 py-3">Scheduled Time</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900">{a.donorName}</td>
                      <td className="px-4 py-3 font-display font-bold text-red-700">{a.donorBloodGroup}</td>
                      <td className="px-4 py-3 text-slate-700">{a.centerName}</td>
                      <td className="px-4 py-3 font-mono-tabular text-xs text-slate-600">
                        {a.scheduledAt.replace('T', ' ').slice(0, 16)}
                      </td>
                      <td className="px-4 py-3"><StatusTag status={a.status} /></td>
                      <td className="px-4 py-3 text-right">
                        {a.status === 'SCHEDULED' && isAdmin && (
                          <button
                            type="button"
                            onClick={() => setVerifyTarget(a)}
                            className="rounded bg-blue-700 px-3 py-1 text-xs font-medium text-white hover:bg-blue-800"
                          >
                            Verify Donation
                          </button>
                        )}
                        {a.status === 'SCHEDULED' && !isAdmin && (
                          <button
                            type="button"
                            onClick={() => setCancelTarget(a)}
                            className="rounded border border-red-200 bg-red-50 px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
                          >
                            Cancel
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {isAdmin && adminPage && (
              <PaginationBar
                page={adminPage.page}
                totalPages={adminPage.totalPages}
                totalElements={adminPage.totalElements}
                onPageChange={setPage}
              />
            )}
          </div>
        )}
      </div>

      <ModalDialog open={bookOpen} title="Schedule Blood Donation" onClose={() => setBookOpen(false)}>
        <form onSubmit={handleBook} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Donation Center</label>
            <select
              value={bookForm.centerName}
              onChange={(e) => setBookForm({ ...bookForm, centerName: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {CENTERS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Preferred Date & Time</label>
            <input
              type="datetime-local"
              required
              value={bookForm.scheduledAt}
              onChange={(e) => setBookForm({ ...bookForm, scheduledAt: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Notes (optional)</label>
            <input
              value={bookForm.notes}
              onChange={(e) => setBookForm({ ...bookForm, notes: e.target.value })}
              placeholder="Morning preference"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setBookOpen(false)} className="rounded-md border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
              Cancel
            </button>
            <button type="submit" className="rounded-md bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800">
              Confirm Slot
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog open={Boolean(verifyTarget)} title="Verify Completed Blood Donation" onClose={() => setVerifyTarget(null)}>
        <form onSubmit={handleVerifyDonation} className="space-y-4">
          <p className="text-sm text-slate-600">
            Recording verification for <span className="font-semibold text-slate-900">{verifyTarget?.donorName}</span> ({verifyTarget?.donorBloodGroup}). This creates a verified donation certificate and adds a 42-day blood unit to inventory.
          </p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Hemoglobin (g/dL, min 12.5)</label>
              <input
                type="number"
                step="0.1"
                min="11.0"
                max="20.0"
                required
                value={verifyForm.hemoglobinLevel}
                onChange={(e) => setVerifyForm({ ...verifyForm, hemoglobinLevel: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Volume (mL)</label>
              <input
                type="number"
                min={350}
                max={500}
                required
                value={verifyForm.volumeMl}
                onChange={(e) => setVerifyForm({ ...verifyForm, volumeMl: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Cold Storage Bank</label>
            <input
              required
              value={verifyForm.storageLocation}
              onChange={(e) => setVerifyForm({ ...verifyForm, storageLocation: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setVerifyTarget(null)} className="rounded-md border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
              Cancel
            </button>
            <button type="submit" className="rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">
              Complete & Verify
            </button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmModal
        open={Boolean(cancelTarget)}
        title="Cancel Donation Appointment"
        message={`Cancel your appointment at ${cancelTarget?.centerName}?`}
        destructive
        confirmLabel="Cancel Appointment"
        onConfirm={handleCancel}
        onCancel={() => setCancelTarget(null)}
      />
    </WorkspaceLayout>
  );
}

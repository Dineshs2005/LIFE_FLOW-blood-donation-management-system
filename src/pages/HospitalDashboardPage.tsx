import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, extractErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import { WorkspaceLayout } from '../components/Layouts';
import { LoadingSkeleton, ModalDialog, StatusTag, UrgencyTag } from '../components/UiPrimitives';
import type { HospitalDashboard, UrgencyLevel } from '../types/lifeflow';

const GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

export function HospitalDashboardPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<HospitalDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    bloodGroup: 'O+',
    unitsRequested: '2',
    urgency: 'NORMAL' as UrgencyLevel,
    patientReference: '',
    clinicalIndication: '',
    requiredByDate: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
  });

  const loadDashboard = () => {
    api
      .get<HospitalDashboard>('/dashboard/hospital')
      .then((res) => setData(res.data))
      .catch((err) => showToast(extractErrorMessage(err), 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleSubmitRequest = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/requests', {
        ...form,
        unitsRequested: Number(form.unitsRequested),
      });
      showToast('Blood request submitted for blood bank review', 'success');
      setModalOpen(false);
      setForm({ ...form, patientReference: '', clinicalIndication: '' });
      loadDashboard();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !data) {
    return (
      <WorkspaceLayout title="Hospital Operations Dashboard">
        <LoadingSkeleton rows={6} />
      </WorkspaceLayout>
    );
  }

  const { profile } = data;
  const approved = profile.approvalStatus === 'APPROVED';

  return (
    <WorkspaceLayout title="Hospital Operations Dashboard">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white p-5">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="font-display text-lg font-bold text-slate-950">{profile.hospitalName}</h2>
              <StatusTag status={profile.approvalStatus} />
            </div>
            <p className="mt-1 text-xs text-slate-600">
              License {profile.licenseNumber} · Contact {profile.contactPerson} · {profile.city}
            </p>
          </div>
          <button
            type="button"
            disabled={!approved}
            onClick={() => setModalOpen(true)}
            className="rounded-md bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
          >
            Submit Blood Request
          </button>
        </div>

        {!approved && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 px-5 py-3.5 text-sm text-amber-950">
            Your hospital account is currently <span className="font-semibold">{profile.approvalStatus}</span>. Blood requests are enabled once an administrator approves your clinical license.
          </div>
        )}

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Total Requests</p>
            <p className="mt-2 font-mono-tabular text-2xl font-bold text-slate-950">{data.totalRequestsCount}</p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Pending Review</p>
            <p className="mt-2 font-mono-tabular text-2xl font-bold text-slate-950">{data.pendingRequestsCount}</p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Reserved / Issued</p>
            <p className="mt-2 font-mono-tabular text-2xl font-bold text-slate-950">{data.reservedOrIssuedRequestsCount}</p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Unread Alerts</p>
            <p className="mt-2 font-mono-tabular text-2xl font-bold text-slate-950">{data.unreadNotificationsCount}</p>
          </div>
        </div>

        {/* Blood Availability Quick Grid */}
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Current Blood Bank Stock
            </h3>
            <Link to="/inventory" className="text-xs font-semibold text-blue-700 hover:underline">
              Search Unit Records
            </Link>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {data.bloodAvailability.map((g) => (
              <div key={g.bloodGroup} className="rounded border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-display text-base font-bold text-red-700">{g.bloodGroup}</span>
                  {g.lowStock && <span className="text-[10px] font-semibold text-amber-800">LOW</span>}
                </div>
                <p className="mt-2 font-mono-tabular text-xl font-bold text-slate-900">{g.availableUnits}</p>
                <p className="text-[11px] text-slate-500">available</p>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Hospital Requests */}
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h3 className="font-display text-sm font-semibold text-slate-900">Recent Blood Requests</h3>
            <Link to="/requests" className="text-xs font-semibold text-blue-700 hover:underline">
              View All Requests
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Code</th>
                  <th className="px-4 py-2.5">Group</th>
                  <th className="px-4 py-2.5 text-right">Units</th>
                  <th className="px-4 py-2.5">Urgency</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Patient Ref</th>
                  <th className="px-4 py-2.5">Required By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recentRequests.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono-tabular font-semibold text-slate-900">{r.requestCode}</td>
                    <td className="px-4 py-2.5 font-bold text-red-700">{r.bloodGroup}</td>
                    <td className="px-4 py-2.5 text-right font-mono-tabular">{r.unitsRequested}</td>
                    <td className="px-4 py-2.5"><UrgencyTag urgency={r.urgency} /></td>
                    <td className="px-4 py-2.5"><StatusTag status={r.status} /></td>
                    <td className="px-4 py-2.5 font-mono-tabular text-xs text-slate-600">{r.patientReference}</td>
                    <td className="px-4 py-2.5 font-mono-tabular text-xs text-slate-600">{r.requiredByDate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <ModalDialog open={modalOpen} title="Submit New Blood Request" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSubmitRequest} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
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
            <div>
              <label className="block text-xs font-semibold text-slate-700">Units Required</label>
              <input
                type="number"
                min={1}
                max={20}
                required
                value={form.unitsRequested}
                onChange={(e) => setForm({ ...form, unitsRequested: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Urgency Level</label>
              <select
                value={form.urgency}
                onChange={(e) => setForm({ ...form, urgency: e.target.value as UrgencyLevel })}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="NORMAL">NORMAL</option>
                <option value="URGENT">URGENT</option>
                <option value="CRITICAL">CRITICAL</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Required By Date</label>
              <input
                type="date"
                required
                value={form.requiredByDate}
                onChange={(e) => setForm({ ...form, requiredByDate: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Patient Reference ID</label>
            <input
              required
              placeholder="PAT-8421"
              value={form.patientReference}
              onChange={(e) => setForm({ ...form, patientReference: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Clinical Indication</label>
            <input
              required
              placeholder="e.g. Emergency trauma resuscitation"
              value={form.clinicalIndication}
              onChange={(e) => setForm({ ...form, clinicalIndication: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-md border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </WorkspaceLayout>
  );
}

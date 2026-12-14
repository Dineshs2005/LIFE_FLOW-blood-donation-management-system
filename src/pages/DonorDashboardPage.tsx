import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, extractErrorMessage } from '../api/client';
import { WorkspaceLayout } from '../components/Layouts';
import { LoadingSkeleton, StatusTag } from '../components/UiPrimitives';
import type { DonorDashboard } from '../types/lifeflow';

export function DonorDashboardPage() {
  const [data, setData] = useState<DonorDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get<DonorDashboard>('/dashboard/donor')
      .then((res) => setData(res.data))
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <WorkspaceLayout title="Donor Dashboard">
        <LoadingSkeleton rows={6} />
      </WorkspaceLayout>
    );
  }

  if (error || !data) {
    return (
      <WorkspaceLayout title="Donor Dashboard">
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error || 'Unable to load donor dashboard'}
        </div>
      </WorkspaceLayout>
    );
  }

  const { profile } = data;

  return (
    <WorkspaceLayout title="Donor Dashboard">
      <div className="space-y-6">
        <div
          className={`rounded-lg border p-5 ${
            profile.eligible ? 'border-emerald-200 bg-emerald-50' : 'border-amber-300 bg-amber-50'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                Donation Eligibility Status
              </p>
              <h2 className="mt-1 font-display text-lg font-bold text-slate-950">
                {profile.eligible ? 'Eligible to Donate Whole Blood' : 'Temporarily Deferred'} · Blood Group{' '}
                <span className="text-red-700">{profile.bloodGroup}</span>
              </h2>
              <p className="mt-1 text-sm text-slate-700">{profile.eligibilityNotes}</p>
            </div>
            {profile.eligible && (
              <Link
                to="/appointments"
                className="rounded-md bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 whitespace-nowrap"
              >
                Schedule Appointment
              </Link>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Upcoming Appointments</p>
            <p className="mt-2 font-mono-tabular text-2xl font-bold text-slate-950">
              {data.upcomingAppointmentsCount}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Verified Donations</p>
            <p className="mt-2 font-mono-tabular text-2xl font-bold text-slate-950">
              {data.completedDonationsCount}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Unread Notifications</p>
            <p className="mt-2 font-mono-tabular text-2xl font-bold text-slate-950">
              {data.unreadNotificationsCount}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="font-display text-sm font-semibold text-slate-900">Recent Appointments</h3>
              <Link to="/appointments" className="text-xs font-semibold text-blue-700 hover:underline">
                Manage
              </Link>
            </div>
            <div className="divide-y divide-slate-100">
              {data.upcomingAppointments.length === 0 ? (
                <p className="p-5 text-sm text-slate-500">No appointments recorded yet.</p>
              ) : (
                data.upcomingAppointments.map((appt) => (
                  <div key={appt.id} className="flex items-center justify-between px-5 py-3.5 text-sm">
                    <div>
                      <p className="font-medium text-slate-900">{appt.centerName}</p>
                      <p className="font-mono-tabular text-xs text-slate-500">
                        {appt.scheduledAt.replace('T', ' ').slice(0, 16)}
                      </p>
                    </div>
                    <StatusTag status={appt.status} />
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="font-display text-sm font-semibold text-slate-900">Verified Donation History</h3>
              <Link to="/donations" className="text-xs font-semibold text-blue-700 hover:underline">
                Certificates
              </Link>
            </div>
            <div className="divide-y divide-slate-100">
              {data.recentDonations.length === 0 ? (
                <p className="p-5 text-sm text-slate-500">No completed donations yet.</p>
              ) : (
                data.recentDonations.map((d) => (
                  <div key={d.id} className="flex items-center justify-between px-5 py-3.5 text-sm">
                    <div>
                      <p className="font-mono-tabular font-semibold text-slate-900">{d.certificateCode}</p>
                      <p className="text-xs text-slate-500">
                        {d.donationDate} · {d.volumeMl} mL · Hb {d.hemoglobinLevel} g/dL
                      </p>
                    </div>
                    <span className="font-display font-bold text-red-700">{d.bloodGroup}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </WorkspaceLayout>
  );
}

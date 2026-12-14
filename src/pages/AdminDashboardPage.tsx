import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Chart as ChartJS,
  ArcElement,
  BarElement,
  CategoryScale,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import { api, extractErrorMessage } from '../api/client';
import { WorkspaceLayout } from '../components/Layouts';
import { LoadingSkeleton, StatusTag } from '../components/UiPrimitives';
import type { AdminDashboard } from '../types/lifeflow';

ChartJS.register(
  ArcElement,
  BarElement,
  CategoryScale,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
  Legend
);

export function AdminDashboardPage() {
  const [data, setData] = useState<AdminDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get<AdminDashboard>('/dashboard/admin')
      .then((res) => setData(res.data))
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <WorkspaceLayout title="Administrator Healthcare Analytics">
        <LoadingSkeleton rows={8} />
      </WorkspaceLayout>
    );
  }

  if (error || !data) {
    return (
      <WorkspaceLayout title="Administrator Healthcare Analytics">
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error || 'Unable to load analytics dashboard'}
        </div>
      </WorkspaceLayout>
    );
  }

  const totalReserved = data.bloodGroupAvailability.reduce((s, g) => s + g.reservedUnits, 0);
  const totalIssued = data.bloodGroupAvailability.reduce((s, g) => s + g.issuedUnits, 0);
  const totalQuarantined = data.bloodGroupAvailability.reduce((s, g) => s + g.quarantinedUnits, 0);

  const barData = {
    labels: data.bloodGroupAvailability.map((g) => g.bloodGroup),
    datasets: [
      {
        label: 'Available Units',
        data: data.bloodGroupAvailability.map((g) => g.availableUnits),
        backgroundColor: '#1d4ed8',
        borderRadius: 4,
      },
      {
        label: 'Reserved Units',
        data: data.bloodGroupAvailability.map((g) => g.reservedUnits),
        backgroundColor: '#b91c1c',
        borderRadius: 4,
      },
    ],
  };

  const doughnutData = {
    labels: ['Available', 'Reserved', 'Issued', 'Expired', 'Quarantined'],
    datasets: [
      {
        data: [
          data.availableBloodUnits,
          totalReserved,
          totalIssued,
          data.expiredBloodUnits,
          totalQuarantined,
        ],
        backgroundColor: ['#1d4ed8', '#6366f1', '#0f766e', '#dc2626', '#d97706'],
        borderWidth: 1,
      },
    ],
  };

  const lineData = {
    labels: data.monthlyTrends.map((t) => t.month),
    datasets: [
      {
        label: 'Verified Donations',
        data: data.monthlyTrends.map((t) => t.donationsCount),
        borderColor: '#1d4ed8',
        backgroundColor: 'rgba(29, 78, 216, 0.12)',
        tension: 0.25,
      },
      {
        label: 'Hospital Requests',
        data: data.monthlyTrends.map((t) => t.requestsCount),
        borderColor: '#b91c1c',
        backgroundColor: 'rgba(185, 28, 28, 0.12)',
        tension: 0.25,
      },
    ],
  };

  const kpis = [
    { label: 'Registered Donors', value: data.totalDonors },
    { label: 'Registered Hospitals', value: data.totalHospitals },
    { label: 'Available Blood Units', value: data.availableBloodUnits },
    { label: 'Completed Donations', value: data.completedDonations },
    { label: 'Pending Requests', value: data.pendingRequests },
    { label: 'Approved / Reserved', value: data.approvedOrReservedRequests },
    { label: 'Critical Active Requests', value: data.criticalRequests, alert: data.criticalRequests > 0 },
    { label: 'Expired Blood Units', value: data.expiredBloodUnits },
  ];

  return (
    <WorkspaceLayout title="Administrator Healthcare Analytics">
      <div className="space-y-6">
        {/* Director Banner */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-4">
            <img
              src="/src/assets/images/avatar_admin_director_1797230379359.jpg"
              alt="Blood Bank Director"
              referrerPolicy="no-referrer"
              className="h-12 w-12 rounded-full border border-slate-200 object-cover"
            />
            <div>
              <h2 className="font-display text-base font-semibold text-slate-950">
                Central Blood Bank Operations Summary
              </h2>
              <p className="text-xs text-slate-600">
                Live inventory, request triage, and donation metrics calculated dynamically from the database.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/requests"
              className="rounded-md bg-red-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-800 whitespace-nowrap"
            >
              Review Blood Requests
            </Link>
            <Link
              to="/inventory"
              className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              Manage Inventory
            </Link>
          </div>
        </div>

        {/* Low Stock Alert Strip */}
        {data.lowStockBloodGroups.length > 0 && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 px-5 py-3.5 text-sm text-amber-950">
            <span className="font-semibold">Low-Stock Warning:</span>{' '}
            The following blood groups are below the 5-unit safety threshold:{' '}
            <span className="font-mono-tabular font-bold">{data.lowStockBloodGroups.join(', ')}</span>
          </div>
        )}

        {/* 8 KPI Grid */}
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {kpis.map((k) => (
            <div key={k.label} className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">{k.label}</p>
              <p
                className={`mt-2 font-mono-tabular text-2xl font-bold ${
                  k.alert ? 'text-red-700' : 'text-slate-950'
                }`}
              >
                {k.value}
              </p>
            </div>
          ))}
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-7">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Blood Group Availability & Reservations
            </h3>
            <div className="mt-4 h-64">
              <Bar
                data={barData}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: { legend: { position: 'bottom' } },
                }}
              />
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Unit Lifecycle Distribution
            </h3>
            <div className="mt-4 flex h-64 items-center justify-center">
              <Doughnut
                data={doughnutData}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: { legend: { position: 'bottom' } },
                }}
              />
            </div>
          </div>
        </div>

        {/* Monthly Trend Line Chart */}
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            6-Month Donation vs. Hospital Request Trends
          </h3>
          <div className="mt-4 h-64">
            <Line
              data={lineData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'bottom' } },
              }}
            />
          </div>
        </div>

        {/* Recent Inventory Transactions */}
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Recent Inventory Transactions
            </h3>
            <Link to="/inventory" className="text-xs font-semibold text-blue-700 hover:underline">
              View Full Ledger
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Unit Code</th>
                  <th className="px-4 py-2.5">Group</th>
                  <th className="px-4 py-2.5">Action</th>
                  <th className="px-4 py-2.5">Request Ref</th>
                  <th className="px-4 py-2.5">Performed By</th>
                  <th className="px-4 py-2.5">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recentTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono-tabular font-medium text-slate-900">{tx.unitCode}</td>
                    <td className="px-4 py-2.5 font-semibold text-red-700">{tx.bloodGroup}</td>
                    <td className="px-4 py-2.5"><StatusTag status={tx.transactionType} /></td>
                    <td className="px-4 py-2.5 font-mono-tabular text-xs text-slate-600">
                      {tx.requestCode || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">{tx.performedByName}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">{tx.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </WorkspaceLayout>
  );
}

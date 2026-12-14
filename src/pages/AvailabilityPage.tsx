import { useEffect, useState } from 'react';
import { Bar } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import { api } from '../api/client';
import { PublicLayout } from '../components/Layouts';
import { LoadingSkeleton } from '../components/UiPrimitives';
import type { BloodGroupSummary } from '../types/lifeflow';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

export function AvailabilityPage() {
  const [summary, setSummary] = useState<BloodGroupSummary[]>([]);
  const [compat, setCompat] = useState<Record<string, string[]>>({});
  const [selectedRecipient, setSelectedRecipient] = useState('O+');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get<BloodGroupSummary[]>('/inventory/summary'),
      api.get<{ recipientToCompatibleDonors: Record<string, string[]> }>('/inventory/compatibility'),
    ])
      .then(([sumRes, compRes]) => {
        setSummary(sumRes.data);
        setCompat(compRes.data.recipientToCompatibleDonors);
      })
      .finally(() => setLoading(false));
  }, []);

  const chartData = {
    labels: summary.map((s) => s.bloodGroup),
    datasets: [
      {
        label: 'Available Units',
        data: summary.map((s) => s.availableUnits),
        backgroundColor: '#1d4ed8',
        borderRadius: 4,
      },
      {
        label: 'Reserved Units',
        data: summary.map((s) => s.reservedUnits),
        backgroundColor: '#b91c1c',
        borderRadius: 4,
      },
    ],
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-7xl px-6 py-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-slate-950">
              Live Blood Bank Availability
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Real-time unit counts computed directly from verified, non-expired blood inventory records.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="mt-8">
            <LoadingSkeleton rows={6} />
          </div>
        ) : (
          <div className="mt-8 space-y-8">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="rounded-lg border border-slate-200 bg-white p-6 lg:col-span-8">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Available vs. Reserved Units by Blood Group
                </h2>
                <div className="mt-4 h-72">
                  <Bar
                    data={chartData}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { legend: { position: 'bottom' } },
                    }}
                  />
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-6 lg:col-span-4">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Educational Compatibility Lookup
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Reference only. Clinical crossmatching is mandatory prior to transfusion.
                </p>
                <div className="mt-4">
                  <label className="block text-xs font-semibold text-slate-700" htmlFor="recipientSelect">
                    Select Recipient Blood Group
                  </label>
                  <select
                    id="recipientSelect"
                    value={selectedRecipient}
                    onChange={(e) => setSelectedRecipient(e.target.value)}
                    className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {Object.keys(compat).map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="mt-5">
                  <p className="text-xs font-semibold text-slate-700">Compatible RBC Donor Groups</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(compat[selectedRecipient] || []).map((bg) => (
                      <span
                        key={bg}
                        className="rounded border border-blue-200 bg-blue-50 px-2.5 py-1 font-mono-tabular text-xs font-semibold text-blue-800"
                      >
                        {bg}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Blood Group</th>
                      <th className="px-4 py-3 text-right">Available</th>
                      <th className="px-4 py-3 text-right">Reserved</th>
                      <th className="px-4 py-3 text-right">Issued</th>
                      <th className="px-4 py-3 text-right">Quarantined</th>
                      <th className="px-4 py-3 text-right">Expired</th>
                      <th className="px-4 py-3">Stock Alert</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {summary.map((row) => (
                      <tr key={row.bloodGroup} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-display font-bold text-red-700">{row.bloodGroup}</td>
                        <td className="px-4 py-3 text-right font-mono-tabular font-semibold text-slate-900">
                          {row.availableUnits}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-tabular text-slate-700">{row.reservedUnits}</td>
                        <td className="px-4 py-3 text-right font-mono-tabular text-slate-700">{row.issuedUnits}</td>
                        <td className="px-4 py-3 text-right font-mono-tabular text-slate-700">{row.quarantinedUnits}</td>
                        <td className="px-4 py-3 text-right font-mono-tabular text-slate-700">{row.expiredUnits}</td>
                        <td className="px-4 py-3">
                          {row.lowStock ? (
                            <span className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900">
                              LOW STOCK
                            </span>
                          ) : (
                            <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                              NOMINAL
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </PublicLayout>
  );
}

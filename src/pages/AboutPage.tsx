import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { PublicLayout } from '../components/Layouts';

interface CompatibilityPayload {
  disclaimer: string;
  recipientToCompatibleDonors: Record<string, string[]>;
}

export function AboutPage() {
  const [compat, setCompat] = useState<CompatibilityPayload | null>(null);

  useEffect(() => {
    api
      .get<CompatibilityPayload>('/inventory/compatibility')
      .then((res) => setCompat(res.data))
      .catch(() => {});
  }, []);

  return (
    <PublicLayout>
      <div className="mx-auto max-w-7xl px-6 py-12">
        <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
          <div className="flex flex-col justify-center lg:col-span-6">
            <h1 className="font-display text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
              Safe Voluntary Blood Donation & Clinical Screening
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-600">
              Every verified whole-blood donation undergoes hemoglobin screening, unit-level labeling, and serological testing before entering hospital circulation.
            </p>

            <div className="mt-8 space-y-4 rounded-lg border border-slate-200 bg-white p-6">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Standard Donor Eligibility Criteria
              </h2>
              <ul className="space-y-2 text-sm text-slate-700">
                <li>• Age between 18 and 65 years with valid identification</li>
                <li>• Body weight of at least 50 kg (110 lbs)</li>
                <li>• Minimum hemoglobin level of 12.5 g/dL verified at collection</li>
                <li>• Minimum 56-day recovery interval between whole-blood donations</li>
                <li>• No recent acute infection or disqualifying chronic condition</li>
              </ul>
            </div>

            <div className="mt-6">
              <Link
                to="/register/donor"
                className="inline-flex rounded-md bg-red-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-800"
              >
                Create Donor Account
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-6">
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
              <img
                src="/src/assets/images/about_donor_clinic_1797230380350.jpg"
                alt="Voluntary blood donation clinic lounge"
                referrerPolicy="no-referrer"
                className="h-full min-h-[260px] w-full object-cover"
              />
            </div>
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
              <img
                src="/src/assets/images/clinical_crossmatch_lab_1797230380145.jpg"
                alt="Clinical hematology crossmatching workstation"
                referrerPolicy="no-referrer"
                className="h-full min-h-[260px] w-full object-cover"
              />
            </div>
          </div>
        </div>

        <section className="mt-14 rounded-lg border border-slate-200 bg-white p-6">
          <div className="flex flex-col gap-2 border-b border-slate-200 pb-4">
            <h2 className="font-display text-xl font-bold text-slate-950">
              Educational Red Blood Cell (RBC) Compatibility Reference
            </h2>
            <p className="text-sm text-amber-800">
              {compat?.disclaimer ||
                'Educational RBC compatibility reference only. Clinical verification and crossmatching are mandatory before any transfusion.'}
            </p>
          </div>

          <div className="mt-6 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-4">Recipient Group</th>
                  <th className="py-2.5">Compatible RBC Donor Groups (Educational)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {compat &&
                  Object.entries(compat.recipientToCompatibleDonors).map(([recipient, donors]) => (
                    <tr key={recipient} className="hover:bg-slate-50">
                      <td className="py-3 pr-4 font-display font-bold text-red-700">{recipient}</td>
                      <td className="py-3 font-mono-tabular text-slate-700">{donors.join('  ·  ')}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </PublicLayout>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ShieldCheck, Activity, Droplet } from 'lucide-react';
import { api } from '../api/client';
import { PublicLayout } from '../components/Layouts';
import type { BloodGroupSummary } from '../types/lifeflow';

export function LandingPage() {
  const [summary, setSummary] = useState<BloodGroupSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  useEffect(() => {
    api
      .get<BloodGroupSummary[]>('/inventory/summary')
      .then((res) => setSummary(res.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const totalAvailable = summary.reduce((acc, g) => acc + g.availableUnits, 0);
  const lowStockCount = summary.filter((g) => g.lowStock).length;

  return (
    <PublicLayout>
      {/* Hero Section */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-stretch gap-10 px-6 py-14 lg:grid-cols-12 lg:py-20">
          <div className="flex flex-col justify-center lg:col-span-6">
            <p className="text-sm font-semibold text-red-700">
              Regional Hospital Blood Bank Network
            </p>
            <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-slate-950 [text-wrap:balance] sm:text-5xl">
              Precision blood inventory and verified hospital allocation.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
              LifeFlow connects voluntary blood donors, regional hospital transfusion wards, and blood bank administrators with unit-level traceability, FEFO expiration control, and crossmatch-verified issuance.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/register/donor"
                className="inline-flex items-center gap-2 rounded-md bg-red-700 px-5 py-3 text-sm font-semibold text-white hover:bg-red-800 whitespace-nowrap"
              >
                Register as a Donor
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/availability"
                className="inline-flex items-center rounded-md border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
              >
                View Blood Availability
              </Link>
            </div>

            <div className="mt-10 grid grid-cols-3 gap-6 border-t border-slate-200 pt-6">
              <div>
                <p className="font-mono-tabular text-2xl font-semibold text-slate-950">
                  {loading ? '—' : totalAvailable}
                </p>
                <p className="mt-1 text-xs text-slate-600">Verified Units Available</p>
              </div>
              <div>
                <p className="font-mono-tabular text-2xl font-semibold text-slate-950">8</p>
                <p className="mt-1 text-xs text-slate-600">ABO / Rh Blood Groups</p>
              </div>
              <div>
                <p className="font-mono-tabular text-2xl font-semibold text-slate-950">
                  {loading ? '—' : lowStockCount}
                </p>
                <p className="mt-1 text-xs text-slate-600">Groups in Low-Stock Alert</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[320px] overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
              {!heroImgFailed ? (
                <img
                  src="/src/assets/images/hero_blood_bank_1797230379396.jpg"
                  alt="Modern hospital blood bank laboratory and temperature-controlled storage"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center bg-gradient-to-br from-blue-50 to-slate-100 p-8 text-center">
                  <Droplet className="h-10 w-10 text-red-700" />
                  <p className="mt-3 font-display text-base font-semibold text-slate-800">
                    LifeFlow Clinical Blood Storage Center
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Live Blood Availability Strip */}
      <section className="mx-auto max-w-7xl px-6 py-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-950">
              Live Blood Group Availability
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Real-time verified, non-expired units across all eight ABO/Rh blood groups.
            </p>
          </div>
          <Link to="/availability" className="text-sm font-semibold text-blue-700 hover:underline whitespace-nowrap">
            Detailed Stock & Compatibility →
          </Link>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-8">
          {loading
            ? Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-28 animate-pulse rounded-lg border border-slate-200 bg-white" />
              ))
            : summary.map((g) => (
                <div
                  key={g.bloodGroup}
                  className="rounded-lg border border-slate-200 bg-white p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-xl font-bold text-red-700">{g.bloodGroup}</span>
                    {g.lowStock && (
                      <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900">
                        LOW
                      </span>
                    )}
                  </div>
                  <p className="mt-3 font-mono-tabular text-2xl font-semibold text-slate-950">
                    {g.availableUnits}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {g.reservedUnits} reserved
                  </p>
                </div>
              ))}
        </div>
      </section>

      {/* Clinical Workflow Section */}
      <section className="border-t border-slate-200 bg-white py-14">
        <div className="mx-auto max-w-7xl px-6">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-950">
              End-to-End Transfusion Supply Traceability
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Every blood unit is tracked individually from donor screening through cold-chain storage to hospital crossmatch release.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-3">
            <div className="rounded-lg border border-slate-200 p-6">
              <div className="flex h-9 w-9 items-center justify-center rounded-md bg-blue-50 text-blue-700">
                <Activity className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-display text-base font-semibold text-slate-950">
                01. Voluntary Donor Screening
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Automated eligibility checks enforce age, weight, hemoglobin thresholds, and the 56-day whole-blood recovery interval before appointment booking.
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 p-6">
              <div className="flex h-9 w-9 items-center justify-center rounded-md bg-red-50 text-red-700">
                <Droplet className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-display text-base font-semibold text-slate-950">
                02. Unit-Level FEFO Inventory
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Each collected unit receives a unique barcode ID, 42-day shelf-life tracking, automated expiration sweeps, and transactional reservation locking.
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 p-6">
              <div className="flex h-9 w-9 items-center justify-center rounded-md bg-blue-50 text-blue-700">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-display text-base font-semibold text-slate-950">
                03. Crossmatch-Verified Issuance
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Critical and urgent hospital requests are prioritized for clinical review. Units cannot be issued until crossmatch compatibility is explicitly recorded.
              </p>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}

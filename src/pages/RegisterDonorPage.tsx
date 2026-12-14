import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { extractErrorMessage } from '../api/client';
import { PublicLayout } from '../components/Layouts';

const GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

export function RegisterDonorPage() {
  const { registerDonor } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    bloodGroup: 'O+',
    phone: '',
    dateOfBirth: '1996-01-15',
    weightKg: '65',
    city: '',
    address: '',
    hasRecentIllness: false,
    hasChronicCondition: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await registerDonor({ ...form, weightKg: Number(form.weightKg) });
      showToast('Donor account registered successfully', 'success');
      navigate('/donor/dashboard');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-2xl px-6 py-12">
        <div className="rounded-lg border border-slate-200 bg-white p-7">
          <h1 className="font-display text-2xl font-bold text-slate-950">Voluntary Donor Registration</h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Register to check donation eligibility, book appointments, and access verified donation certificates.
          </p>

          {error && (
            <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Full Name</label>
              <input
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Email Address</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Password (min 8 chars)</label>
              <input
                type="password"
                required
                minLength={8}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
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
                {GROUPS.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Phone</label>
              <input
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Date of Birth</label>
              <input
                type="date"
                required
                value={form.dateOfBirth}
                onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Weight (kg)</label>
              <input
                type="number"
                step="0.5"
                min="45"
                max="250"
                required
                value={form.weightKg}
                onChange={(e) => setForm({ ...form, weightKg: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">City</label>
              <input
                required
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">Street Address</label>
              <input
                required
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex items-center gap-2 sm:col-span-2">
              <input
                id="recentIllness"
                type="checkbox"
                checked={form.hasRecentIllness}
                onChange={(e) => setForm({ ...form, hasRecentIllness: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300"
              />
              <label htmlFor="recentIllness" className="text-sm text-slate-700">
                I have had an acute illness or fever in the past 14 days
              </label>
            </div>

            <div className="flex items-center gap-2 sm:col-span-2">
              <input
                id="chronicCond"
                type="checkbox"
                checked={form.hasChronicCondition}
                onChange={(e) => setForm({ ...form, hasChronicCondition: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300"
              />
              <label htmlFor="chronicCond" className="text-sm text-slate-700">
                I have a chronic condition requiring physician deferral screening
              </label>
            </div>

            <div className="sm:col-span-2 pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-md bg-red-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
              >
                {submitting ? 'Creating Account...' : 'Complete Donor Registration'}
              </button>
            </div>
          </form>

          <p className="mt-5 text-center text-xs text-slate-600">
            Already registered?{' '}
            <Link to="/login" className="font-medium text-blue-700 hover:underline">
              Sign in here
            </Link>
          </p>
        </div>
      </div>
    </PublicLayout>
  );
}

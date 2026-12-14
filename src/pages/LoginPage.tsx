import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { extractErrorMessage } from '../api/client';
import { PublicLayout } from '../components/Layouts';

export function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      showToast(`Signed in as ${user.fullName}`, 'success');
      if (user.role === 'ADMIN') navigate('/admin/dashboard');
      else if (user.role === 'HOSPITAL') navigate('/hospital/dashboard');
      else navigate('/donor/dashboard');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail: string, demoPass: string) => {
    setEmail(demoEmail);
    setPassword(demoPass);
    setError('');
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-md px-6 py-14">
        <div className="rounded-lg border border-slate-200 bg-white p-7">
          <h1 className="font-display text-2xl font-bold text-slate-950">Portal Sign In</h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Access your Administrator, Blood Donor, or Hospital workspace.
          </p>

          {error && (
            <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700" htmlFor="loginEmail">
                Email Address
              </label>
              <input
                id="loginEmail"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@lifeflow.org"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700" htmlFor="loginPass">
                Password
              </label>
              <input
                id="loginPass"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-md bg-red-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <div className="mt-6 border-t border-slate-200 pt-5">
            <p className="text-xs font-semibold text-slate-700">Development Demo Accounts</p>
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => fillDemo('admin@lifeflow.org', 'Admin@123')}
                className="rounded border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100"
              >
                Admin
              </button>
              <button
                type="button"
                onClick={() => fillDemo('donor@lifeflow.org', 'Donor@123')}
                className="rounded border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100"
              >
                Donor
              </button>
              <button
                type="button"
                onClick={() => fillDemo('hospital@lifeflow.org', 'Hospital@123')}
                className="rounded border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100"
              >
                Hospital
              </button>
            </div>
          </div>

          <div className="mt-5 flex justify-between text-xs text-slate-600">
            <Link to="/register/donor" className="font-medium text-blue-700 hover:underline">
              Register as Donor
            </Link>
            <Link to="/register/hospital" className="font-medium text-blue-700 hover:underline">
              Register Hospital
            </Link>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}

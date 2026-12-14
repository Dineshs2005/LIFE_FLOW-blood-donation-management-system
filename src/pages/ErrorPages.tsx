import { Link } from 'react-router-dom';
import { PublicLayout } from '../components/Layouts';

export function UnauthorizedPage() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-lg px-6 py-20 text-center">
        <p className="font-mono-tabular text-sm font-semibold text-red-700">403 Forbidden</p>
        <h1 className="mt-2 font-display text-3xl font-bold text-slate-950">Unauthorized Access</h1>
        <p className="mt-3 text-sm text-slate-600">
          Your active role does not have permission to view this clinical module.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/" className="rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">
            Return Home
          </Link>
          <Link to="/login" className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            Switch Account
          </Link>
        </div>
      </div>
    </PublicLayout>
  );
}

export function NotFoundPage() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-lg px-6 py-20 text-center">
        <p className="font-mono-tabular text-sm font-semibold text-slate-500">404 Not Found</p>
        <h1 className="mt-2 font-display text-3xl font-bold text-slate-950">Page Not Found</h1>
        <p className="mt-3 text-sm text-slate-600">
          The requested LifeFlow route does not exist or has been moved.
        </p>
        <div className="mt-6">
          <Link to="/" className="rounded-md bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800">
            Back to LifeFlow Home
          </Link>
        </div>
      </div>
    </PublicLayout>
  );
}

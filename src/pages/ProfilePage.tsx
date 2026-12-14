import { useEffect, useState, type FormEvent } from 'react';
import { api, extractErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { WorkspaceLayout } from '../components/Layouts';
import { LoadingSkeleton, StatusTag } from '../components/UiPrimitives';
import type { DonorProfile, HospitalProfile } from '../types/lifeflow';

const GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

export function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [donor, setDonor] = useState<DonorProfile | null>(null);
  const [hospital, setHospital] = useState<HospitalProfile | null>(null);

  useEffect(() => {
    if (user?.role === 'DONOR') {
      api
        .get<DonorProfile>('/donors/me')
        .then((res) => setDonor(res.data))
        .catch((err) => showToast(extractErrorMessage(err), 'error'))
        .finally(() => setLoading(false));
    } else if (user?.role === 'HOSPITAL') {
      api
        .get<HospitalProfile>('/hospitals/me')
        .then((res) => setHospital(res.data))
        .catch((err) => showToast(extractErrorMessage(err), 'error'))
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, [user?.role]);

  const handleSaveDonor = async (e: FormEvent) => {
    e.preventDefault();
    if (!donor) return;
    setSaving(true);
    try {
      const res = await api.put<DonorProfile>('/donors/me', {
        fullName: donor.fullName,
        bloodGroup: donor.bloodGroup,
        phone: donor.phone,
        weightKg: donor.weightKg,
        city: donor.city,
        address: donor.address,
        hasRecentIllness: donor.hasRecentIllness,
        hasChronicCondition: donor.hasChronicCondition,
      });
      setDonor(res.data);
      await refreshUser();
      showToast('Donor profile updated and eligibility recalculated', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveHospital = async (e: FormEvent) => {
    e.preventDefault();
    if (!hospital) return;
    setSaving(true);
    try {
      const res = await api.put<HospitalProfile>('/hospitals/me', {
        hospitalName: hospital.hospitalName,
        phone: hospital.phone,
        city: hospital.city,
        address: hospital.address,
        contactPerson: hospital.contactPerson,
      });
      setHospital(res.data);
      await refreshUser();
      showToast('Hospital profile updated', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <WorkspaceLayout title="User Profile">
      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : user?.role === 'DONOR' && donor ? (
        <div className="max-w-2xl rounded-lg border border-slate-200 bg-white p-6">
          <div className="mb-6 border-b border-slate-200 pb-4">
            <h2 className="font-display text-lg font-bold text-slate-950">{donor.fullName}</h2>
            <p className="text-xs text-slate-500">
              {donor.email} · Eligibility: {donor.eligible ? 'Eligible' : 'Deferred'} ({donor.eligibilityNotes})
            </p>
          </div>
          <form onSubmit={handleSaveDonor} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Full Name</label>
              <input
                required
                value={donor.fullName}
                onChange={(e) => setDonor({ ...donor, fullName: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Blood Group</label>
              <select
                value={donor.bloodGroup}
                onChange={(e) => setDonor({ ...donor, bloodGroup: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Phone</label>
              <input
                required
                value={donor.phone}
                onChange={(e) => setDonor({ ...donor, phone: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Weight (kg)</label>
              <input
                type="number"
                step="0.5"
                required
                value={donor.weightKg}
                onChange={(e) => setDonor({ ...donor, weightKg: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">City</label>
              <input
                required
                value={donor.city}
                onChange={(e) => setDonor({ ...donor, city: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Address</label>
              <input
                required
                value={donor.address}
                onChange={(e) => setDonor({ ...donor, address: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-center gap-2 sm:col-span-2">
              <input
                id="pIllness"
                type="checkbox"
                checked={donor.hasRecentIllness}
                onChange={(e) => setDonor({ ...donor, hasRecentIllness: e.target.checked })}
                className="h-4 w-4"
              />
              <label htmlFor="pIllness" className="text-sm text-slate-700">Recent acute illness</label>
            </div>
            <div className="flex items-center gap-2 sm:col-span-2">
              <input
                id="pChronic"
                type="checkbox"
                checked={donor.hasChronicCondition}
                onChange={(e) => setDonor({ ...donor, hasChronicCondition: e.target.checked })}
                className="h-4 w-4"
              />
              <label htmlFor="pChronic" className="text-sm text-slate-700">Chronic medical condition</label>
            </div>
            <div className="sm:col-span-2 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-md bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Donor Profile'}
              </button>
            </div>
          </form>
        </div>
      ) : user?.role === 'HOSPITAL' && hospital ? (
        <div className="max-w-2xl rounded-lg border border-slate-200 bg-white p-6">
          <div className="mb-6 flex items-center justify-between border-b border-slate-200 pb-4">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-950">{hospital.hospitalName}</h2>
              <p className="text-xs text-slate-500">License {hospital.licenseNumber} · {hospital.email}</p>
            </div>
            <StatusTag status={hospital.approvalStatus} />
          </div>
          <form onSubmit={handleSaveHospital} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">Hospital Name</label>
              <input
                required
                value={hospital.hospitalName}
                onChange={(e) => setHospital({ ...hospital, hospitalName: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Contact Person</label>
              <input
                required
                value={hospital.contactPerson}
                onChange={(e) => setHospital({ ...hospital, contactPerson: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Phone</label>
              <input
                required
                value={hospital.phone}
                onChange={(e) => setHospital({ ...hospital, phone: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">City</label>
              <input
                required
                value={hospital.city}
                onChange={(e) => setHospital({ ...hospital, city: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Address</label>
              <input
                required
                value={hospital.address}
                onChange={(e) => setHospital({ ...hospital, address: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-md bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Hospital Profile'}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="max-w-lg rounded-lg border border-slate-200 bg-white p-6">
          <h2 className="font-display text-lg font-bold text-slate-950">{user?.fullName}</h2>
          <p className="mt-1 text-sm text-slate-600">{user?.email}</p>
          <p className="mt-3 text-xs font-semibold text-blue-800">Role: {user?.role}</p>
        </div>
      )}
    </WorkspaceLayout>
  );
}

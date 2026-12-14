import { useEffect, useState } from 'react';
import { api, extractErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { WorkspaceLayout } from '../components/Layouts';
import { EmptyState, LoadingSkeleton, ModalDialog, PaginationBar } from '../components/UiPrimitives';
import type { BloodDonation, PageResponse } from '../types/lifeflow';

export function DonationHistoryPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.role === 'ADMIN';

  const [donorList, setDonorList] = useState<BloodDonation[]>([]);
  const [adminPage, setAdminPage] = useState<PageResponse<BloodDonation> | null>(null);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [certificate, setCertificate] = useState<BloodDonation | null>(null);

  useEffect(() => {
    setLoading(true);
    if (isAdmin) {
      api
        .get<PageResponse<BloodDonation>>('/donors/donations', { params: { page, size: 15 } })
        .then((res) => setAdminPage(res.data))
        .catch((err) => showToast(extractErrorMessage(err), 'error'))
        .finally(() => setLoading(false));
    } else {
      api
        .get<BloodDonation[]>('/donors/me/donations')
        .then((res) => setDonorList(res.data))
        .catch((err) => showToast(extractErrorMessage(err), 'error'))
        .finally(() => setLoading(false));
    }
  }, [page, isAdmin]);

  const downloadCertificateText = (d: BloodDonation) => {
    const content = [
      'LIFEFLOW VOLUNTARY BLOOD DONATION CERTIFICATE',
      '============================================',
      `Certificate Code : ${d.certificateCode}`,
      `Donor Name       : ${d.donorName}`,
      `Blood Group      : ${d.bloodGroup}`,
      `Volume Collected : ${d.volumeMl} mL`,
      `Hemoglobin Level : ${d.hemoglobinLevel} g/dL`,
      `Donation Date    : ${d.donationDate}`,
      `Verified By      : ${d.verifiedByName || 'LifeFlow Clinical Staff'}`,
      '============================================',
      'Educational portfolio certificate record.',
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${d.certificateCode}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const rows = isAdmin ? adminPage?.content || [] : donorList;

  return (
    <WorkspaceLayout title={isAdmin ? 'Verified Blood Donation Ledger' : 'My Donation History & Certificates'}>
      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : rows.length === 0 ? (
        <EmptyState title="No donations recorded" description="Verified blood donations and certificates will appear here." />
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Certificate</th>
                  <th className="px-4 py-3">Donor</th>
                  <th className="px-4 py-3">Blood Group</th>
                  <th className="px-4 py-3 text-right">Volume</th>
                  <th className="px-4 py-3 text-right">Hemoglobin</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Certificate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono-tabular font-semibold text-slate-900">{d.certificateCode}</td>
                    <td className="px-4 py-3 text-slate-800">{d.donorName}</td>
                    <td className="px-4 py-3 font-display font-bold text-red-700">{d.bloodGroup}</td>
                    <td className="px-4 py-3 text-right font-mono-tabular">{d.volumeMl} mL</td>
                    <td className="px-4 py-3 text-right font-mono-tabular">{d.hemoglobinLevel} g/dL</td>
                    <td className="px-4 py-3 font-mono-tabular text-xs text-slate-600">{d.donationDate}</td>
                    <td className="px-4 py-3 text-right">
                      {d.verified && (
                        <button
                          type="button"
                          onClick={() => setCertificate(d)}
                          className="rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800 hover:bg-blue-100"
                        >
                          View / Download
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {isAdmin && adminPage && (
            <PaginationBar
              page={adminPage.page}
              totalPages={adminPage.totalPages}
              totalElements={adminPage.totalElements}
              onPageChange={setPage}
            />
          )}
        </div>
      )}

      <ModalDialog open={Boolean(certificate)} title="Verified Donation Certificate" onClose={() => setCertificate(null)}>
        {certificate && (
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-300 bg-slate-50 p-6 text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-red-700">LifeFlow Blood Bank Network</p>
              <h3 className="mt-2 font-display text-xl font-bold text-slate-950">Certificate of Voluntary Donation</h3>
              <p className="mt-3 text-sm text-slate-700">
                This recognizes <span className="font-semibold text-slate-950">{certificate.donorName}</span> for donating{' '}
                <span className="font-mono-tabular font-semibold">{certificate.volumeMl} mL</span> of{' '}
                <span className="font-bold text-red-700">{certificate.bloodGroup}</span> blood on{' '}
                <span className="font-mono-tabular">{certificate.donationDate}</span>.
              </p>
              <div className="mt-5 flex justify-center gap-6 border-t border-slate-200 pt-4 text-xs text-slate-600">
                <div><span className="block text-slate-400">Certificate ID</span><span className="font-mono-tabular font-semibold text-slate-900">{certificate.certificateCode}</span></div>
                <div><span className="block text-slate-400">Verified By</span><span className="font-semibold text-slate-900">{certificate.verifiedByName || 'Clinical Staff'}</span></div>
              </div>
            </div>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => downloadCertificateText(certificate)}
                className="rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Download Certificate
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </WorkspaceLayout>
  );
}

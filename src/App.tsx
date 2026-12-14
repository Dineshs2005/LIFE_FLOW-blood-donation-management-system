import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LandingPage } from './pages/LandingPage';
import { AboutPage } from './pages/AboutPage';
import { AvailabilityPage } from './pages/AvailabilityPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterDonorPage } from './pages/RegisterDonorPage';
import { RegisterHospitalPage } from './pages/RegisterHospitalPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { DonorDashboardPage } from './pages/DonorDashboardPage';
import { HospitalDashboardPage } from './pages/HospitalDashboardPage';
import { DonorManagementPage } from './pages/DonorManagementPage';
import { HospitalManagementPage } from './pages/HospitalManagementPage';
import { InventoryPage } from './pages/InventoryPage';
import { AppointmentPage } from './pages/AppointmentPage';
import { BloodRequestsPage } from './pages/BloodRequestsPage';
import { DonationHistoryPage } from './pages/DonationHistoryPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ReportsPage } from './pages/ReportsPage';
import { ProfilePage } from './pages/ProfilePage';
import { NotFoundPage, UnauthorizedPage } from './pages/ErrorPages';

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Pages */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/availability" element={<AvailabilityPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register/donor" element={<RegisterDonorPage />} />
            <Route path="/register/hospital" element={<RegisterHospitalPage />} />

            {/* Role Dashboards */}
            <Route
              path="/admin/dashboard"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/donor/dashboard"
              element={
                <ProtectedRoute allowedRoles={['DONOR']}>
                  <DonorDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/hospital/dashboard"
              element={
                <ProtectedRoute allowedRoles={['HOSPITAL']}>
                  <HospitalDashboardPage />
                </ProtectedRoute>
              }
            />

            {/* Admin Directories */}
            <Route
              path="/admin/donors"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <DonorManagementPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/hospitals"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <HospitalManagementPage />
                </ProtectedRoute>
              }
            />

            {/* Shared Role-Aware Modules */}
            <Route
              path="/inventory"
              element={
                <ProtectedRoute allowedRoles={['ADMIN', 'HOSPITAL']}>
                  <InventoryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/appointments"
              element={
                <ProtectedRoute allowedRoles={['ADMIN', 'DONOR']}>
                  <AppointmentPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/requests"
              element={
                <ProtectedRoute allowedRoles={['ADMIN', 'HOSPITAL']}>
                  <BloodRequestsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/donations"
              element={
                <ProtectedRoute allowedRoles={['ADMIN', 'DONOR']}>
                  <DonationHistoryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/notifications"
              element={
                <ProtectedRoute>
                  <NotificationsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/reports"
              element={
                <ProtectedRoute allowedRoles={['ADMIN', 'HOSPITAL']}>
                  <ReportsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />

            {/* Error Pages */}
            <Route path="/unauthorized" element={<UnauthorizedPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}

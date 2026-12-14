export type Role = 'ADMIN' | 'DONOR' | 'HOSPITAL';
export type UnitStatus = 'AVAILABLE' | 'RESERVED' | 'ISSUED' | 'EXPIRED' | 'QUARANTINED';
export type RequestStatus = 'PENDING' | 'APPROVED' | 'RESERVED' | 'ISSUED' | 'REJECTED' | 'CANCELLED';
export type UrgencyLevel = 'NORMAL' | 'URGENT' | 'CRITICAL';
export type AppointmentStatus = 'SCHEDULED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
export type HospitalApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface UserSummary {
  id: number;
  fullName: string;
  email: string;
  role: Role;
  active: boolean;
  bloodGroup?: string | null;
  hospitalName?: string | null;
  hospitalApprovalStatus?: HospitalApprovalStatus | null;
}

export interface AuthResponse {
  token: string;
  tokenType: string;
  expiresInMs: number;
  user: UserSummary;
}

export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  last: boolean;
}

export interface DonorProfile {
  id: number;
  userId: number;
  fullName: string;
  email: string;
  bloodGroup: string;
  phone: string;
  dateOfBirth: string;
  weightKg: number;
  city: string;
  address: string;
  lastDonationDate: string | null;
  hasRecentIllness: boolean;
  hasChronicCondition: boolean;
  eligible: boolean;
  eligibilityNotes: string;
  active: boolean;
}

export interface HospitalProfile {
  id: number;
  userId: number;
  fullName: string;
  email: string;
  hospitalName: string;
  licenseNumber: string;
  phone: string;
  city: string;
  address: string;
  contactPerson: string;
  approvalStatus: HospitalApprovalStatus;
  active: boolean;
}

export interface Appointment {
  id: number;
  donorId: number;
  donorName: string;
  donorBloodGroup: string;
  scheduledAt: string;
  centerName: string;
  status: AppointmentStatus;
  notes: string | null;
}

export interface BloodDonation {
  id: number;
  donorId: number;
  donorName: string;
  bloodGroup: string;
  volumeMl: number;
  hemoglobinLevel: number;
  donationDate: string;
  verified: boolean;
  verifiedByName: string | null;
  certificateCode: string;
}

export interface InventoryUnit {
  id: number;
  unitCode: string;
  bloodGroup: string;
  status: UnitStatus;
  volumeMl: number;
  collectionDate: string;
  expirationDate: string;
  storageLocation: string;
  verified: boolean;
  expiringSoon: boolean;
}

export interface BloodGroupSummary {
  bloodGroup: string;
  availableUnits: number;
  reservedUnits: number;
  issuedUnits: number;
  expiredUnits: number;
  quarantinedUnits: number;
  lowStock: boolean;
}

export interface InventoryTransaction {
  id: number;
  unitCode: string;
  bloodGroup: string;
  transactionType: string;
  requestCode: string | null;
  performedByName: string;
  notes: string | null;
  createdAt: string;
}

export interface AllocatedUnit {
  unitId: number;
  unitCode: string;
  bloodGroup: string;
  expirationDate: string;
  allocationStatus: string;
}

export interface BloodRequest {
  id: number;
  requestCode: string;
  hospitalId: number;
  hospitalName: string;
  bloodGroup: string;
  unitsRequested: number;
  urgency: UrgencyLevel;
  status: RequestStatus;
  patientReference: string;
  clinicalIndication: string;
  requiredByDate: string;
  crossmatchVerified: boolean;
  clinicalVerificationNotes: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
  allocatedUnits: AllocatedUnit[];
}

export interface MonthlyTrendPoint {
  month: string;
  donationsCount: number;
  requestsCount: number;
}

export interface AdminDashboard {
  totalDonors: number;
  totalHospitals: number;
  availableBloodUnits: number;
  completedDonations: number;
  pendingRequests: number;
  approvedOrReservedRequests: number;
  criticalRequests: number;
  expiredBloodUnits: number;
  bloodGroupAvailability: BloodGroupSummary[];
  monthlyTrends: MonthlyTrendPoint[];
  lowStockBloodGroups: string[];
  recentTransactions: InventoryTransaction[];
}

export interface DonorDashboard {
  profile: DonorProfile;
  upcomingAppointmentsCount: number;
  completedDonationsCount: number;
  unreadNotificationsCount: number;
  upcomingAppointments: Appointment[];
  recentDonations: BloodDonation[];
}

export interface HospitalDashboard {
  profile: HospitalProfile;
  totalRequestsCount: number;
  pendingRequestsCount: number;
  reservedOrIssuedRequestsCount: number;
  unreadNotificationsCount: number;
  bloodAvailability: BloodGroupSummary[];
  recentRequests: BloodRequest[];
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  category: string;
  read: boolean;
  createdAt: string;
}

export interface AuditLogItem {
  id: number;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

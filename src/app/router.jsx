import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from '../shared/auth/AuthContext'
import SignupPage from '../features/auth/SignupPage'
import VerifyPage from '../features/auth/VerifyPage'
import LoginPage from '../features/auth/LoginPage'
import WelcomePage from '../features/onboarding/WelcomePage'
import AppShell from './AppShell'
import HomePage from '../features/dashboard/HomePage'
import InboxPage from '../features/dashboard/InboxPage'
import CrmDashboardPage from '../features/crm/CrmDashboardPage'
import CallDeskPage from '../features/crm/CallDeskPage'
import PatientListPage from '../features/crm/PatientListPage'
import PatientDetailPage from '../features/crm/PatientDetailPage'
import ReferralsPage from '../features/crm/ReferralsPage'
import OpportunitiesPage, { OpportunityDetailPage } from '../features/crm/OpportunitiesPage'
import AppointmentsPage from '../features/crm/AppointmentsPage'
import CrmTasksPage from '../features/crm/TasksPage'
import TargetsPage from '../features/crm/TargetsPage'
import IntegrationsPage from '../features/crm/IntegrationsPage'
import RecallsPage from '../features/crm/RecallsPage'
import CallAnalyticsPage from '../features/crm/CallAnalyticsPage'
import PhonePage from '../features/crm/PhonePage'
import ProvidersPage from '../features/operations/ProvidersPage'
import StaffPage from '../features/operations/StaffPage'
import VendorsPage from '../features/operations/VendorsPage'
import ProviderCompliancePage from '../features/operations/ProviderCompliancePage'
import InsuranceCredentialingPage from '../features/operations/InsuranceCredentialingPage'
import HospitalPrivilegesPage from '../features/operations/HospitalPrivilegesPage'
import TrackersPage from '../features/operations/TrackersPage'
import PersonProfilePage from '../features/operations/PersonProfilePage'
import StaffImportPage from '../features/operations/StaffImportPage'
import VendorInvoicesPage from '../features/operations/VendorInvoicesPage'
import SpecialtyTemplatesPage from '../features/operations/SpecialtyTemplatesPage'
import VendorDetailPage from '../features/operations/VendorDetailPage'
import DocumentVaultPage from '../features/operations/DocumentVaultPage'
import LibraryPage from '../features/operations/LibraryPage'
import InventoryPage from '../features/operations/InventoryPage'
import ComingSoonPage from '../features/modules/ComingSoonPage'
import TimeClockPage from '../features/timeclock/TimeClockPage'
import TimesheetPage from '../features/timeclock/TimesheetPage'
import TimeOffPage from '../features/timeclock/TimeOffPage'
import TeamNowPage from '../features/timeclock/TeamNowPage'
import ApprovalsPage from '../features/timeclock/ApprovalsPage'
import PayrollPage from '../features/timeclock/PayrollPage'
import TimeClockSettingsPage from '../features/timeclock/TimeClockSettingsPage'
import SchedulePage from '../features/timeclock/SchedulePage'
import PayRatesPage from '../features/timeclock/PayRatesPage'
import PlatformShell from '../features/platform/PlatformShell'
import PlatformHome from '../features/platform/PlatformHome'
import TasksPage from '../features/platform/TasksPage'
import OrganizationsPage from '../features/platform/OrganizationsPage'
import OrganizationDetailPage from '../features/platform/OrganizationDetailPage'
import AccessPage from '../features/platform/AccessPage'
import SignupsPage from '../features/platform/SignupsPage'
import PricingPage from '../features/platform/PricingPage'
import FlagsPage from '../features/platform/FlagsPage'
import PlatformStaffPage from '../features/platform/StaffPage'
import AuditPage from '../features/platform/AuditPage'
import LoginsPage from '../features/platform/LoginsPage'
import { canOpen } from '../shared/security/roles'
import InviteAcceptPage from '../features/team/InviteAcceptPage'
import MyProfilePage from '../features/team/MyProfilePage'
import { useAuth } from '../shared/auth/AuthContext'
import { practiceScope } from '../shared/auth/practiceSession'
import PracticeSetupPage from '../features/modules/PracticeSetupPage'
import MyWorkPage from '../features/workspace/MyWorkPage'
import CalendarPage from '../features/workspace/CalendarPage'
import NotesPage from '../features/workspace/NotesPage'
import TeamBoardPage from '../features/workspace/TeamBoardPage'
import TeamPage from '../features/workspace/TeamPage'
import ModulesPage from '../features/workspace/ModulesPage'
import BillingPage from '../features/billing/BillingPage'

/* Strict role-based access: a page opens only when the user's role holds the permission and the
   practice has that module on. The backend checks the same rules on every API call. */
function FeatureRoute({ permission, element }) {
  const { user } = useAuth()
  if (!canOpen(user?.role, user?.accessServices, permission)) {
    return <Navigate to="/app" replace />
  }
  return element
}

/** Remounts every page when the signed-in person or practice changes, so no screen keeps the previous account's data. */
function PracticeSession({ children }) {
  const { user } = useAuth()
  const scope = practiceScope(user) || 'signed-out'
  return (
    <div key={scope} className="contents">
      {children}
    </div>
  )
}

export default function AppRouter() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <PracticeSession>
        <Routes>
          <Route path="/" element={<Navigate to="/signup" replace />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/verify" element={<VerifyPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/welcome" element={<WelcomePage />} />
          <Route path="/invite/:token" element={<InviteAcceptPage />} />
          <Route path="/platform" element={<PlatformShell />}>
            <Route index element={<PlatformHome />} />
            <Route path="tasks" element={<TasksPage />} />
            <Route path="organizations" element={<OrganizationsPage />} />
            <Route path="organizations/:id" element={<OrganizationDetailPage />} />
            <Route path="access" element={<AccessPage />} />
            <Route path="signups" element={<SignupsPage />} />
            <Route path="pricing" element={<PricingPage />} />
            <Route path="flags" element={<FlagsPage />} />
            <Route path="staff" element={<PlatformStaffPage />} />
            <Route path="audit" element={<AuditPage />} />
            <Route path="logins" element={<LoginsPage />} />
          </Route>
          <Route path="/app" element={<AppShell />}>
            <Route index element={<HomePage />} />
            <Route path="inbox" element={<InboxPage />} />
            {/* Always-on workspace — available whatever modules the practice picked */}
            <Route path="my-work" element={<MyWorkPage />} />
            <Route path="calendar" element={<CalendarPage />} />
            <Route path="notes" element={<NotesPage />} />
            <Route path="board" element={<TeamBoardPage />} />
            <Route path="team" element={<TeamPage />} />
            <Route path="profile" element={<MyProfilePage />} />
            <Route path="modules" element={<FeatureRoute permission="settings" element={<ModulesPage />} />} />
            <Route path="billing" element={<FeatureRoute permission="billing" element={<BillingPage />} />} />
            <Route path="providers" element={<FeatureRoute permission="creds" element={<ProvidersPage />} />} />
            <Route path="staff" element={<FeatureRoute permission="staff" element={<StaffPage />} />} />
            <Route path="vendors" element={<FeatureRoute permission="vendors" element={<VendorsPage />} />} />
            {/* Practice Operations (Time Clock is its own module) */}
            <Route path="providers/compliance" element={<FeatureRoute permission="creds" element={<ProviderCompliancePage />} />} />
            <Route path="providers/payers" element={<FeatureRoute permission="creds" element={<InsuranceCredentialingPage />} />} />
            <Route path="providers/privileges" element={<FeatureRoute permission="creds" element={<HospitalPrivilegesPage />} />} />
            <Route path="providers/trackers" element={<FeatureRoute permission="creds" element={<TrackersPage key="provider" scope="PROVIDER" />} />} />
            <Route path="providers/:id" element={<FeatureRoute permission="creds" element={<PersonProfilePage key="provider" mode="provider" />} />} />
            <Route path="staff/onboarding" element={<FeatureRoute permission="staff" element={<TrackersPage key="staff" scope="STAFF" />} />} />
            <Route path="staff/import" element={<FeatureRoute permission="staff" element={<StaffImportPage />} />} />
            <Route path="staff/:id" element={<FeatureRoute permission="staff" element={<PersonProfilePage key="staff" mode="staff" />} />} />
            <Route path="vendors/invoices" element={<FeatureRoute permission="vendors" element={<VendorInvoicesPage />} />} />
            <Route path="vendors/specialties" element={<FeatureRoute permission="vendors" element={<SpecialtyTemplatesPage />} />} />
            <Route path="vendors/:id" element={<FeatureRoute permission="vendors" element={<VendorDetailPage />} />} />
            <Route path="crm" element={<FeatureRoute permission="crmdash" element={<CrmDashboardPage />} />} />
            <Route path="crm/call-desk" element={<FeatureRoute permission="calls" element={<CallDeskPage />} />} />
            <Route path="crm/leads" element={<FeatureRoute permission="patients" element={<PatientListPage key="leads" mode="LEAD" />} />} />
            <Route path="crm/patients" element={<FeatureRoute permission="patients" element={<PatientListPage key="patients" mode="PATIENT" />} />} />
            <Route path="crm/patients/:id" element={<FeatureRoute permission="patients" element={<PatientDetailPage />} />} />
            <Route path="crm/referrals" element={<FeatureRoute permission="referrals" element={<ReferralsPage />} />} />
            <Route path="crm/opportunities" element={<FeatureRoute permission="opportunities" element={<OpportunitiesPage />} />} />
            <Route path="crm/opportunities/:id" element={<FeatureRoute permission="opportunities" element={<OpportunityDetailPage />} />} />
            <Route path="crm/appointments" element={<FeatureRoute permission="appointments" element={<AppointmentsPage />} />} />
            <Route path="crm/tasks" element={<FeatureRoute permission="crmtasks" element={<CrmTasksPage />} />} />
            <Route path="crm/targets-quotas" element={<FeatureRoute permission="crmdash" element={<TargetsPage />} />} />
            <Route path="crm/recalls" element={<FeatureRoute permission="recalls" element={<RecallsPage />} />} />
            <Route path="crm/call-analytics" element={<FeatureRoute permission="calls" element={<CallAnalyticsPage />} />} />
            <Route path="crm/phone" element={<FeatureRoute permission="calls" element={<PhonePage />} />} />
            <Route path="crm/integrations" element={<FeatureRoute permission="calls" element={<IntegrationsPage />} />} />
            {/* Legacy CRM paths from the earlier wireframe */}
            <Route path="crm/accounts" element={<Navigate to="/app/crm/referrals?tab=partners" replace />} />
            <Route path="crm/outreach" element={<Navigate to="/app/crm/leads" replace />} />
            <Route path="crm/contacts" element={<Navigate to="/app/crm/patients" replace />} />
            <Route path="document-vault" element={<FeatureRoute permission="docvault" element={<DocumentVaultPage />} />} />
            <Route path="resources" element={<FeatureRoute permission="resources" element={<LibraryPage key="resources" space="RESOURCES" />} />} />
            <Route path="training" element={<FeatureRoute permission="training" element={<LibraryPage key="training" space="TRAINING" />} />} />
            <Route path="inventory" element={<FeatureRoute permission="inventory" element={<InventoryPage />} />} />
            <Route path="no-shows" element={<FeatureRoute permission="recalls" element={<ComingSoonPage />} />} />
            <Route path="phone" element={<Navigate to="/app/crm/phone" replace />} />
            <Route path="voip" element={<FeatureRoute permission="voip" element={<ComingSoonPage />} />} />
            <Route path="email-domains" element={<FeatureRoute permission="mail" element={<ComingSoonPage />} />} />
            <Route path="mobile" element={<FeatureRoute permission="mobile" element={<ComingSoonPage />} />} />
            <Route path="brand" element={<FeatureRoute permission="brand" element={<ComingSoonPage />} />} />
            <Route path="plans-access" element={<FeatureRoute permission="access" element={<ComingSoonPage />} />} />
            <Route path="provider-leads" element={<FeatureRoute permission="leads" element={<ComingSoonPage />} />} />
            <Route path="cms-search" element={<FeatureRoute permission="cms" element={<ComingSoonPage />} />} />
            <Route path="email-campaigns" element={<FeatureRoute permission="email" element={<ComingSoonPage />} />} />
            <Route path="social" element={<FeatureRoute permission="social" element={<ComingSoonPage />} />} />
            <Route path="marketing" element={<FeatureRoute permission="mkt" element={<ComingSoonPage />} />} />
            <Route path="agents" element={<FeatureRoute permission="agents" element={<ComingSoonPage />} />} />
            <Route path="setup" element={<FeatureRoute permission="setup" element={<PracticeSetupPage />} />} />
            <Route path="operations" element={<FeatureRoute permission="ops" element={<ComingSoonPage />} />} />
            <Route path="timeclock" element={<FeatureRoute permission="timeclock" element={<TimeClockPage />} />} />
            <Route path="timeclock/timesheet" element={<FeatureRoute permission="timeclock" element={<TimesheetPage />} />} />
            <Route path="timeclock/time-off" element={<FeatureRoute permission="timeclock" element={<TimeOffPage />} />} />
            <Route path="timeclock/team" element={<FeatureRoute permission="tcadmin" element={<TeamNowPage />} />} />
            <Route path="timeclock/approvals" element={<FeatureRoute permission="tcadmin" element={<ApprovalsPage />} />} />
            <Route path="timeclock/payroll" element={<FeatureRoute permission="tcadmin" element={<PayrollPage />} />} />
            <Route path="timeclock/settings" element={<FeatureRoute permission="tcadmin" element={<TimeClockSettingsPage />} />} />
            <Route path="timeclock/schedule" element={<FeatureRoute permission="timeclock" element={<SchedulePage />} />} />
            <Route path="timeclock/pay-rates" element={<FeatureRoute permission="tcadmin" element={<PayRatesPage />} />} />
          </Route>
          <Route path="*" element={<Navigate to="/signup" replace />} />
        </Routes>
        </PracticeSession>
      </AuthProvider>
    </BrowserRouter>
  )
}

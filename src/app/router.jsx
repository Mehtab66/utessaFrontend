import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider } from '../shared/auth/AuthContext'
import SignupPage from '../features/auth/SignupPage'
import VerifyPage from '../features/auth/VerifyPage'
import LoginPage from '../features/auth/LoginPage'
import NotFoundPage from '../features/auth/NotFoundPage'
import WelcomePage from '../features/onboarding/WelcomePage'
import AppShell from './AppShell'
import TwoStepGate from '../features/team/TwoStepGate'
import DirectoryPage from '../features/tools/DirectoryPage'
import AiWriterPage from '../features/tools/AiWriterPage'
import DocumentReaderPage from '../features/tools/DocumentReaderPage'
import IncidentsPage from '../features/tools/IncidentsPage'
import HomePage from '../features/dashboard/HomePage'
import InboxPage from '../features/dashboard/InboxPage'
import CrmDashboardPage from '../features/crm/CrmDashboardPage'
import CallDeskPage from '../features/crm/CallDeskPage'
import PatientListPage from '../features/crm/PatientListPage'
import PatientDetailPage from '../features/crm/PatientDetailPage'
import ReferralsPage from '../features/crm/ReferralsPage'
import ReferralDetailPage from '../features/crm/ReferralDetailPage'
import FaxesPage from '../features/crm/FaxesPage'
import FaxDetailPage from '../features/crm/FaxDetailPage'
import ReferralDashboardPage from '../features/crm/ReferralDashboardPage'
import ReferralReportsPage from '../features/crm/ReferralReportsPage'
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
import OfficialChecksPage from '../features/operations/OfficialChecksPage'
import GroupsPage from '../features/operations/GroupsPage'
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
import CampaignsPage, { CampaignDetailPage } from '../features/marketing/CampaignsPage'
import AudiencesPage from '../features/marketing/AudiencesPage'
import ConsentPage from '../features/marketing/ConsentPage'
import ReviewsPage from '../features/marketing/ReviewsPage'
import AutomationsPage from '../features/marketing/AutomationsPage'
import ProviderOutreachPage from '../features/marketing/ProviderOutreachPage'
import NpiSearchPage from '../features/marketing/NpiSearchPage'
import SocialPage from '../features/marketing/SocialPage'
import MarketingSettingsPage from '../features/marketing/MarketingSettingsPage'
import MarketingOverviewPage from '../features/marketing/MarketingOverviewPage'
import { PublicPrefsPage, PublicReviewPage } from '../features/marketing/PublicPages'
import IdleSignOut from '../shared/auth/IdleSignOut'
import OutsideReferralPage from '../features/outside/OutsideReferralPage'
import OutsideFormPage from '../features/outside/OutsideFormPage'
import TimeClockPage from '../features/timeclock/TimeClockPage'
import TimesheetPage from '../features/timeclock/TimesheetPage'
import TimeOffPage from '../features/timeclock/TimeOffPage'
import TeamNowPage from '../features/timeclock/TeamNowPage'
import ApprovalsPage from '../features/timeclock/ApprovalsPage'
import PayrollPage from '../features/timeclock/PayrollPage'
import TimeClockSettingsPage from '../features/timeclock/TimeClockSettingsPage'
import SchedulePage from '../features/timeclock/SchedulePage'
import PayRatesPage from '../features/timeclock/PayRatesPage'
import TimeOffPoliciesPage from '../features/timeclock/TimeOffPoliciesPage'
import AttendancePage, { TeamAttendancePage } from '../features/timeclock/AttendancePage'
import ProjectsPage from '../features/projects/ProjectsPage'
import ProjectPage from '../features/projects/ProjectPage'
import MyTasksPage from '../features/projects/MyTasksPage'
import ProjectsSettingsPage from '../features/projects/ProjectsSettingsPage'
import ProjectsTrashPage from '../features/projects/TrashPage'
import DailyChecklistsPage from '../features/projects/DailyChecklistsPage'
import ComplianceCalendarPage from '../features/projects/ComplianceCalendarPage'
import HandoversPage from '../features/projects/HandoversPage'
import ProjectsCalendarPage from '../features/projects/ProjectsCalendarPage'
import WorkloadPage from '../features/projects/WorkloadPage'
import ProjectsReportsPage from '../features/projects/ProjectsReportsPage'
import ProjectsApprovalsPage from '../features/projects/ApprovalsPage'
import PlatformShell from '../features/platform/PlatformShell'
import PlatformHome from '../features/platform/PlatformHome'
import TasksPage from '../features/platform/TasksPage'
import OrganizationsPage from '../features/platform/OrganizationsPage'
import OrganizationDetailPage from '../features/platform/OrganizationDetailPage'
import PracticeChecksPage from '../features/platform/PracticeChecksPage'
import AccessPage from '../features/platform/AccessPage'
import SignupsPage from '../features/platform/SignupsPage'
import PricingPage from '../features/platform/PricingPage'
import FlagsPage from '../features/platform/FlagsPage'
import PlatformStaffPage from '../features/platform/StaffPage'
import AuditPage from '../features/platform/AuditPage'
import LoginsPage from '../features/platform/LoginsPage'
import JobsPage from '../features/platform/JobsPage'
import SuggestionsPage from '../features/platform/SuggestionsPage'
import SuggestionStopPage from '../features/workspace/SuggestionStopPage'
import { canOpen, isPaidPage, hidesOwnTime } from '../shared/security/roles'
import InviteAcceptPage from '../features/team/InviteAcceptPage'
import { ForgotPasswordPage, ResetPasswordPage } from '../features/auth/PasswordResetPages'
import MyProfilePage from '../features/team/MyProfilePage'
import SharedReferralPage from '../features/crm/SharedReferralPage'
import { useAuth } from '../shared/auth/AuthContext'
import PracticeAddressGate from '../shared/auth/PracticeAddressGate'
import { practiceScope } from '../shared/auth/practiceSession'
import PracticeSetupPage from '../features/modules/PracticeSetupPage'
import MyWorkPage from '../features/workspace/MyWorkPage'
import CalendarPage from '../features/workspace/CalendarPage'
import NotesPage from '../features/workspace/NotesPage'
import TeamBoardPage from '../features/workspace/TeamBoardPage'
import TeamPage from '../features/workspace/TeamPage'
import ModulesPage from '../features/workspace/ModulesPage'
import PracticeAutomationsPage from '../features/workspace/AutomationsPage'
import BillingPage from '../features/billing/BillingPage'
import PaidPage from '../features/crm/PaidPage'

/* Strict role-based access: a page opens only when the user's role holds the permission and the
   practice has that module on. The backend checks the same rules on every API call. */
function FeatureRoute({ permission, element, ownTime }) {
  const { user } = useAuth()
  const { search } = useLocation()
  if (isPaidPage(user?.role, user?.accessServices, permission)) return <PaidPage />
  if (!canOpen(user?.role, user?.accessServices, permission)) {
    return <Navigate to="/app" replace />
  }
  // An owner who doesn't track their own time: their own clock/timesheet/attendance go to the team view.
  if (ownTime && hidesOwnTime(user?.role) && !new URLSearchParams(search).get('user')) {
    return <Navigate to="/app/timeclock/team" replace />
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
        <IdleSignOut />
        <PracticeAddressGate>
        <PracticeSession>
        <Routes>
          <Route path="/" element={<Navigate to="/signup" replace />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/verify" element={<VerifyPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/welcome" element={<WelcomePage />} />
          <Route path="/invite/:token" element={<InviteAcceptPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/u/:token" element={<PublicPrefsPage />} />
          <Route path="/s/:token" element={<SuggestionStopPage />} />
          <Route path="/r/:token" element={<PublicReviewPage />} />
          <Route path="/referral" element={<OutsideReferralPage />} />
          <Route path="/refer/:slug" element={<OutsideFormPage />} />
          <Route path="/platform" element={<PlatformShell />}>
            <Route index element={<PlatformHome />} />
            <Route path="tasks" element={<TasksPage />} />
            <Route path="organizations" element={<OrganizationsPage />} />
            <Route path="organizations/:id" element={<OrganizationDetailPage />} />
            <Route path="practice-checks" element={<PracticeChecksPage />} />
            <Route path="access" element={<AccessPage />} />
            <Route path="signups" element={<SignupsPage />} />
            <Route path="pricing" element={<PricingPage />} />
            <Route path="flags" element={<FlagsPage />} />
            <Route path="staff" element={<PlatformStaffPage />} />
            <Route path="audit" element={<AuditPage />} />
            <Route path="logins" element={<LoginsPage />} />
            <Route path="jobs" element={<JobsPage />} />
            <Route path="suggestions" element={<SuggestionsPage />} />
          </Route>
          <Route path="/app" element={<TwoStepGate><AppShell /></TwoStepGate>}>
            <Route index element={<HomePage />} />
            <Route path="inbox" element={<InboxPage />} />
            {/* Always-on workspace — available whatever modules the practice picked */}
            <Route path="my-work" element={<MyWorkPage />} />
            <Route path="calendar" element={<CalendarPage />} />
            <Route path="notes" element={<NotesPage />} />
            <Route path="board" element={<TeamBoardPage />} />
            <Route path="directory" element={<DirectoryPage />} />
            <Route path="writer" element={<AiWriterPage />} />
            <Route path="reader" element={<DocumentReaderPage />} />
            <Route path="incidents" element={<IncidentsPage />} />
            <Route path="team" element={<TeamPage />} />
            <Route path="profile" element={<MyProfilePage />} />
            <Route path="modules" element={<FeatureRoute permission="settings" element={<ModulesPage />} />} />
            <Route path="automations" element={<FeatureRoute permission="settings" element={<PracticeAutomationsPage />} />} />
            <Route path="billing" element={<FeatureRoute permission="billing" element={<BillingPage />} />} />
            <Route path="providers" element={<FeatureRoute permission="creds" element={<ProvidersPage />} />} />
            <Route path="staff" element={<FeatureRoute permission="staff" element={<StaffPage />} />} />
            <Route path="vendors" element={<FeatureRoute permission="vendors" element={<VendorsPage />} />} />
            {/* Practice Operations (Time Clock is its own module) */}
            <Route path="providers/compliance" element={<FeatureRoute permission="creds" element={<ProviderCompliancePage />} />} />
            <Route path="providers/groups" element={<FeatureRoute permission="creds" element={<GroupsPage />} />} />
            <Route path="providers/import" element={<FeatureRoute permission="creds" element={<StaffImportPage key="provider" provider />} />} />
            <Route path="providers/checks" element={<FeatureRoute permission="creds" element={<OfficialChecksPage />} />} />
            <Route path="providers/payers" element={<FeatureRoute permission="creds" element={<InsuranceCredentialingPage />} />} />
            <Route path="providers/privileges" element={<FeatureRoute permission="creds" element={<HospitalPrivilegesPage />} />} />
            <Route path="providers/trackers" element={<FeatureRoute permission="creds" element={<TrackersPage key="provider" scope="PROVIDER" />} />} />
            <Route path="providers/:id" element={<FeatureRoute permission="creds" element={<PersonProfilePage key="provider" mode="provider" />} />} />
            <Route path="staff/onboarding" element={<FeatureRoute permission="staff" element={<TrackersPage key="staff" scope="STAFF" />} />} />
            <Route path="staff/import" element={<FeatureRoute permission="staff" element={<StaffImportPage key="staff" />} />} />
            <Route path="staff/:id" element={<FeatureRoute permission="staff" element={<PersonProfilePage key="staff" mode="staff" />} />} />
            <Route path="vendors/invoices" element={<FeatureRoute permission="vendors" element={<VendorInvoicesPage />} />} />
            <Route path="vendors/specialties" element={<FeatureRoute permission="vendors" element={<SpecialtyTemplatesPage />} />} />
            <Route path="vendors/:id" element={<FeatureRoute permission="vendors" element={<VendorDetailPage />} />} />
            <Route path="crm" element={<FeatureRoute permission="crmdash" element={<CrmDashboardPage />} />} />
            <Route path="crm/call-desk" element={<FeatureRoute permission="calls" element={<CallDeskPage />} />} />
            <Route path="crm/leads" element={<FeatureRoute permission="patients" element={<PatientListPage key="leads" mode="LEAD" />} />} />
            <Route path="crm/leads/:id" element={<FeatureRoute permission="patients" element={<PatientDetailPage key="crm-lead" />} />} />
            <Route path="crm/patients" element={<FeatureRoute permission="patients" element={<PatientListPage key="patients" mode="PATIENT" />} />} />
            <Route path="crm/patients/:id" element={<FeatureRoute permission="patients" element={<PatientDetailPage key="crm-patient" />} />} />
            <Route path="crm/referrals" element={<FeatureRoute permission="referrals" element={<ReferralsPage />} />} />
            <Route path="crm/referrals/shared/:linkId" element={<FeatureRoute permission="referrals" element={<SharedReferralPage />} />} />
            <Route path="crm/referrals/:id" element={<FeatureRoute permission="referrals" element={<ReferralDetailPage />} />} />
            <Route path="crm/faxes" element={<FeatureRoute permission="faxes" element={<FaxesPage />} />} />
            <Route path="crm/faxes/:id" element={<FeatureRoute permission="faxes" element={<FaxDetailPage />} />} />
            <Route path="crm/referral-dashboard" element={<FeatureRoute permission="referrals" element={<ReferralDashboardPage />} />} />
            <Route path="crm/referral-reports" element={<FeatureRoute permission="referralreports" element={<ReferralReportsPage />} />} />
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
            <Route path="provider-leads" element={<FeatureRoute permission="leads" element={<ProviderOutreachPage />} />} />
            <Route path="cms-search" element={<FeatureRoute permission="cms" element={<NpiSearchPage />} />} />
            <Route path="email-campaigns" element={<FeatureRoute permission="email" element={<CampaignsPage />} />} />
            <Route path="email-campaigns/:id" element={<FeatureRoute permission="email" element={<CampaignDetailPage />} />} />
            <Route path="social" element={<FeatureRoute permission="social" element={<SocialPage />} />} />
            <Route path="marketing" element={<FeatureRoute permission="email" element={<MarketingOverviewPage />} />} />
            <Route path="marketing/audiences" element={<FeatureRoute permission="email" element={<AudiencesPage />} />} />
            <Route path="marketing/automations" element={<FeatureRoute permission="email" element={<AutomationsPage />} />} />
            <Route path="marketing/consent" element={<FeatureRoute permission="email" element={<ConsentPage />} />} />
            <Route path="marketing/reviews" element={<FeatureRoute permission="reviews" element={<ReviewsPage />} />} />
            <Route path="marketing/settings" element={<FeatureRoute permission="mktadmin" element={<MarketingSettingsPage />} />} />
            <Route path="agents" element={<FeatureRoute permission="agents" element={<ComingSoonPage />} />} />
            <Route path="setup" element={<FeatureRoute permission="setup" element={<PracticeSetupPage />} />} />
            <Route path="operations" element={<FeatureRoute permission="ops" element={<ComingSoonPage />} />} />
            <Route path="timeclock" element={<FeatureRoute permission="timeclock" ownTime element={<TimeClockPage />} />} />
            <Route path="timeclock/timesheet" element={<FeatureRoute permission="timeclock" ownTime element={<TimesheetPage />} />} />
            <Route path="timeclock/time-off" element={<FeatureRoute permission="timeclock" element={<TimeOffPage />} />} />
            <Route path="timeclock/team" element={<FeatureRoute permission="tcadmin" element={<TeamNowPage />} />} />
            <Route path="timeclock/approvals" element={<FeatureRoute permission="tcadmin" element={<ApprovalsPage />} />} />
            <Route path="timeclock/payroll" element={<FeatureRoute permission="tcadmin" element={<PayrollPage />} />} />
            <Route path="timeclock/settings" element={<FeatureRoute permission="tcadmin" element={<TimeClockSettingsPage />} />} />
            <Route path="timeclock/schedule" element={<FeatureRoute permission="timeclock" element={<SchedulePage />} />} />
            <Route path="timeclock/pay-rates" element={<FeatureRoute permission="tcadmin" element={<PayRatesPage />} />} />
            <Route path="projects" element={<FeatureRoute permission="projects" element={<ProjectsPage />} />} />
            <Route path="projects/my-tasks" element={<FeatureRoute permission="projects" element={<MyTasksPage />} />} />
            <Route path="projects/calendar" element={<FeatureRoute permission="projects" element={<ProjectsCalendarPage />} />} />
            <Route path="projects/workload" element={<FeatureRoute permission="projects" element={<WorkloadPage />} />} />
            <Route path="projects/reports" element={<FeatureRoute permission="projects" element={<ProjectsReportsPage />} />} />
            <Route path="projects/approvals" element={<FeatureRoute permission="projects" element={<ProjectsApprovalsPage />} />} />
            <Route path="projects/checklists" element={<FeatureRoute permission="projects" element={<DailyChecklistsPage />} />} />
            <Route path="projects/compliance" element={<FeatureRoute permission="projects" element={<ComplianceCalendarPage />} />} />
            <Route path="projects/handovers" element={<FeatureRoute permission="projects" element={<HandoversPage />} />} />
            <Route path="projects/settings" element={<FeatureRoute permission="pmadmin" element={<ProjectsSettingsPage />} />} />
            <Route path="projects/trash" element={<FeatureRoute permission="projects" element={<ProjectsTrashPage />} />} />
            <Route path="projects/:id" element={<FeatureRoute permission="projects" element={<ProjectPage key="project" />} />} />
            <Route path="timeclock/attendance" element={<FeatureRoute permission="timeclock" ownTime element={<AttendancePage />} />} />
            <Route path="timeclock/attendance/team" element={<FeatureRoute permission="tcadmin" element={<TeamAttendancePage />} />} />
            <Route path="timeclock/time-off-policies" element={<FeatureRoute permission="tcadmin" element={<TimeOffPoliciesPage />} />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        </PracticeSession>
        </PracticeAddressGate>
      </AuthProvider>
    </BrowserRouter>
  )
}

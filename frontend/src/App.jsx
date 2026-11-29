import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AuthProvider } from './context/AuthContext';
import {
  AdminRoute,
  ManagerRoute,
  SalesExecutiveRoute,
  CustomerRoute,
  PublicOnlyRoute,
  RoleHomeRedirect
} from './routes/RoleProtectedRoute';

import AdminLayout from './layouts/AdminLayout';
import ManagerLayout from './layouts/ManagerLayout';
import SalesLayout from './layouts/SalesLayout';
import CustomerLayout from './layouts/CustomerLayout';

import LoginPage from './pages/auth/LoginPage';
import SetupAdminPage from './pages/auth/SetupAdminPage';
import AcceptInvitationPage from './pages/auth/AcceptInvitationPage';
import UnauthorizedPage from './pages/auth/UnauthorizedPage';
import NotFoundPage from './pages/auth/NotFoundPage';

import AdminDashboard from './pages/admin/AdminDashboard';
import SendReportsPage from './pages/admin/email/SendReportsPage';
import ScheduledReportsPage from './pages/admin/email/ScheduledReportsPage';
import EmailHistoryPage from './pages/admin/email/EmailHistoryPage';
import EmailSettingsPage from './pages/admin/email/EmailSettingsPage';
import ManagerDashboard from './pages/manager/ManagerDashboard';
import TeamPerformancePage from './pages/manager/TeamPerformancePage';
import AssignLeadsPage from './pages/manager/AssignLeadsPage';
import SalesDashboard from './pages/sales/SalesDashboard';
import MyPerformancePage from './pages/sales/MyPerformancePage';
import CustomerDashboard from './pages/customer/CustomerDashboard';
import CustomerProfilePage from './pages/customer/CustomerProfilePage';
import CustomerFollowUpsPage from './pages/customer/CustomerFollowUpsPage';
import CustomerContactPage from './pages/customer/CustomerContactPage';

import MyProfilePage from './pages/profile/MyProfilePage';
import UsersPage from './pages/users/UsersPage';
import CreateUserPage from './pages/users/CreateUserPage';
import UserDetailsPage from './pages/users/UserDetailsPage';
import LeadsListPage from './pages/leads/LeadsListPage';
import LeadDetailsPage from './pages/leads/LeadDetailsPage';
import CustomersListPage from './pages/customers/CustomersListPage';
import CustomerDetailsPage from './pages/customers/CustomerDetailsPage';
import FollowUpsPage from './pages/followups/FollowUpsPage';
import FollowUpDetailsPage from './pages/followups/FollowUpDetailsPage';
import TasksPage from './pages/tasks/TasksPage';
import TaskDetailsPage from './pages/tasks/TaskDetailsPage';
import ActivitiesPage from './pages/activities/ActivitiesPage';
import ActivityDetailsPage from './pages/activities/ActivityDetailsPage';
import ReportsPage from './pages/reports/ReportsPage';

const App = () => {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Toaster position="top-right" richColors closeButton />
        <Routes>
          <Route path="/" element={<RoleHomeRedirect />} />
          <Route path="/dashboard" element={<RoleHomeRedirect />} />

          {/* Public Auth Routes */}
          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <LoginPage />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/setup-admin"
            element={
              <PublicOnlyRoute>
                <SetupAdminPage />
              </PublicOnlyRoute>
            }
          />
          <Route path="/unauthorized" element={<UnauthorizedPage />} />
          <Route path="/accept-invitation" element={<AcceptInvitationPage />} />
          <Route path="/activate-customer" element={<AcceptInvitationPage />} />

          {/* ADMIN WORKSPACE (/admin/*) */}
          <Route path="/admin" element={<AdminRoute />}>
            <Route element={<AdminLayout />}>
              <Route index element={<Navigate to="/admin/dashboard" replace />} />
              <Route path="dashboard" element={<AdminDashboard />} />
              <Route path="users" element={<UsersPage />} />
              <Route path="users/create" element={<CreateUserPage />} />
              <Route path="users/:id" element={<UserDetailsPage />} />
              <Route path="leads" element={<LeadsListPage />} />
              <Route path="leads/:id" element={<LeadDetailsPage />} />
              <Route path="customers" element={<CustomersListPage />} />
              <Route path="customers/:id" element={<CustomerDetailsPage />} />
              <Route path="followups" element={<FollowUpsPage />} />
              <Route path="followups/:id" element={<FollowUpDetailsPage />} />
              <Route path="tasks" element={<TasksPage />} />
              <Route path="tasks/:id" element={<TaskDetailsPage />} />
              <Route path="activities" element={<ActivitiesPage />} />
              <Route path="activities/:id" element={<ActivityDetailsPage />} />
              <Route path="reports" element={<ReportsPage />} />
              <Route path="email-reports/send" element={<SendReportsPage />} />
              <Route path="email-reports/schedules" element={<ScheduledReportsPage />} />
              <Route path="email-reports/history" element={<EmailHistoryPage />} />
              <Route path="email-reports/settings" element={<EmailSettingsPage />} />
              <Route path="profile" element={<MyProfilePage />} />
            </Route>
          </Route>

          {/* MANAGER WORKSPACE (/manager/*) */}
          <Route path="/manager" element={<ManagerRoute />}>
            <Route element={<ManagerLayout />}>
              <Route index element={<Navigate to="/manager/dashboard" replace />} />
              <Route path="dashboard" element={<ManagerDashboard />} />
              <Route path="leads" element={<LeadsListPage />} />
              <Route path="leads/:id" element={<LeadDetailsPage />} />
              <Route path="assign-leads" element={<AssignLeadsPage />} />
              <Route path="customers" element={<CustomersListPage />} />
              <Route path="customers/:id" element={<CustomerDetailsPage />} />
              <Route path="followups" element={<FollowUpsPage />} />
              <Route path="followups/:id" element={<FollowUpDetailsPage />} />
              <Route path="tasks" element={<TasksPage />} />
              <Route path="tasks/:id" element={<TaskDetailsPage />} />
              <Route path="team" element={<TeamPerformancePage />} />
              <Route path="team/:id" element={<UserDetailsPage />} />
              <Route path="reports" element={<ReportsPage />} />
              <Route path="activities" element={<ActivitiesPage />} />
              <Route path="activities/:id" element={<ActivityDetailsPage />} />
              <Route path="profile" element={<MyProfilePage />} />
            </Route>
          </Route>

          {/* SALES EXECUTIVE WORKSPACE (/sales/*) */}
          <Route path="/sales" element={<SalesExecutiveRoute />}>
            <Route element={<SalesLayout />}>
              <Route index element={<Navigate to="/sales/dashboard" replace />} />
              <Route path="dashboard" element={<SalesDashboard />} />
              <Route path="leads" element={<LeadsListPage />} />
              <Route path="leads/:id" element={<LeadDetailsPage />} />
              <Route path="customers" element={<CustomersListPage />} />
              <Route path="customers/:id" element={<CustomerDetailsPage />} />
              <Route path="followups" element={<FollowUpsPage />} />
              <Route path="followups/:id" element={<FollowUpDetailsPage />} />
              <Route path="tasks" element={<TasksPage />} />
              <Route path="tasks/:id" element={<TaskDetailsPage />} />
              <Route path="activities" element={<ActivitiesPage />} />
              <Route path="activities/:id" element={<ActivityDetailsPage />} />
              <Route path="performance" element={<MyPerformancePage />} />
              <Route path="profile" element={<MyProfilePage />} />
            </Route>
          </Route>

          {/* CUSTOMER WORKSPACE (/customer/*) */}
          <Route path="/customer" element={<CustomerRoute />}>
            <Route element={<CustomerLayout />}>
              <Route index element={<Navigate to="/customer/dashboard" replace />} />
              <Route path="dashboard" element={<CustomerDashboard />} />
              <Route path="profile" element={<CustomerProfilePage />} />
              <Route path="follow-ups" element={<CustomerFollowUpsPage />} />
              <Route path="contact" element={<CustomerContactPage />} />
            </Route>
          </Route>

          {/* Legacy common paths safely redirect to authenticated role's home */}
          <Route path="/profile" element={<RoleHomeRedirect />} />
          <Route path="/users/*" element={<RoleHomeRedirect />} />
          <Route path="/leads/*" element={<RoleHomeRedirect />} />
          <Route path="/customers/*" element={<RoleHomeRedirect />} />
          <Route path="/followups/*" element={<RoleHomeRedirect />} />
          <Route path="/tasks/*" element={<RoleHomeRedirect />} />
          <Route path="/activities/*" element={<RoleHomeRedirect />} />
          <Route path="/reports/*" element={<RoleHomeRedirect />} />

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
};

export default App;

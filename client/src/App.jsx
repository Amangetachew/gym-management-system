import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import AppLayout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import CheckIn from './pages/CheckIn.jsx';
import Members from './pages/Members.jsx';
import MemberForm from './pages/MemberForm.jsx';
import MemberProfile from './pages/MemberProfile.jsx';
import Payments from './pages/Payments.jsx';
import Plans from './pages/Plans.jsx';
import Staff from './pages/Staff.jsx';
import Branches from './pages/Branches.jsx';
import Reports from './pages/Reports.jsx';
import Notifications from './pages/Notifications.jsx';
import AuditLog from './pages/AuditLog.jsx';
import RequestsInbox from './pages/RequestsInbox.jsx';

// Trainer modules
import TrainerDashboard from './pages/trainer/TrainerDashboard.jsx';
import TrainerSchedule  from './pages/trainer/TrainerSchedule.jsx';
import TrainerMembers   from './pages/trainer/TrainerMembers.jsx';
import TrainerPlans     from './pages/trainer/TrainerPlans.jsx';
import TrainerMessages  from './pages/trainer/TrainerMessages.jsx';

// Member portal
import PortalLayout     from './portal/PortalLayout.jsx';
import PortalHome       from './portal/Home.jsx';
import PortalCard       from './portal/Card.jsx';
import PortalMembership from './portal/Membership.jsx';
import PortalWorkout    from './portal/Workout.jsx';
import PortalSessions   from './portal/Sessions.jsx';
import PortalProgress   from './portal/Progress.jsx';
import PortalAttendance from './portal/Attendance.jsx';
import PortalPayments   from './portal/Payments.jsx';
import PortalMessages   from './portal/Messages.jsx';
import PortalRequests   from './portal/Requests.jsx';
import PortalProfile    from './portal/Profile.jsx';

// Portal notifications re-uses staff page
import Notifications2   from './pages/Notifications.jsx';

/** Staff protected route */
function Protected({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="content muted">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'member') return <Navigate to="/portal" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return <AppLayout>{children}</AppLayout>;
}

/** Member portal route */
function PortalRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="content muted">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'member') return <Navigate to="/" replace />;
  return <PortalLayout>{children}</PortalLayout>;
}

/** Smart login redirect based on role */
function LoginRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Login />;
  if (user.role === 'member') return <Navigate to="/portal" replace />;
  if (user.role === 'trainer') return <Navigate to="/trainer" replace />;
  return <Navigate to="/" replace />;
}

function HomeRoute() {
  const { user } = useAuth();
  if (user?.role === 'trainer') return <Navigate to="/trainer" replace />;
  return <Dashboard />;
}

export default function App() {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: 30 }} className="muted">Loading…</div>;

  return (
    <Routes>
      <Route path="/login" element={<LoginRedirect />} />

      {/* ── Staff pages ─────────────────────────────────────────────────── */}
      <Route path="/"         element={<Protected><HomeRoute /></Protected>} />
      <Route path="/checkin"  element={<Protected><CheckIn /></Protected>} />
      <Route path="/members"  element={<Protected><Members /></Protected>} />
      <Route path="/members/new"      element={<Protected><MemberForm /></Protected>} />
      <Route path="/members/:id/edit" element={<Protected><MemberForm /></Protected>} />
      <Route path="/members/:id"      element={<Protected><MemberProfile /></Protected>} />
      <Route path="/payments"  element={<Protected roles={['owner','receptionist']}><Payments /></Protected>} />
      <Route path="/plans"     element={<Protected roles={['owner','receptionist']}><Plans /></Protected>} />
      <Route path="/staff"     element={<Protected roles={['owner']}><Staff /></Protected>} />
      <Route path="/branches"  element={<Protected roles={['owner']}><Branches /></Protected>} />
      <Route path="/reports"           element={<Protected><Reports /></Protected>} />
      <Route path="/reports/expiring"  element={<Protected><Reports tab="expiring" /></Protected>} />
      <Route path="/notifications"     element={<Protected><Notifications /></Protected>} />
      <Route path="/audit"     element={<Protected roles={['owner']}><AuditLog /></Protected>} />
      <Route path="/requests"  element={<Protected roles={['owner','receptionist']}><RequestsInbox /></Protected>} />

      {/* ── Trainer pages ───────────────────────────────────────────────── */}
      <Route path="/trainer"           element={<Protected roles={['trainer','owner']}><TrainerDashboard /></Protected>} />
      <Route path="/trainer/schedule"  element={<Protected roles={['trainer','owner']}><TrainerSchedule /></Protected>} />
      <Route path="/trainer/members"   element={<Protected roles={['trainer','owner']}><TrainerMembers /></Protected>} />
      <Route path="/trainer/members/:id" element={<Protected roles={['trainer','owner']}><TrainerMembers /></Protected>} />
      <Route path="/trainer/plans"     element={<Protected roles={['trainer','owner']}><TrainerPlans /></Protected>} />
      <Route path="/trainer/exercises" element={<Protected roles={['trainer','owner']}><TrainerPlans /></Protected>} />
      <Route path="/trainer/messages"  element={<Protected roles={['trainer','owner']}><TrainerMessages /></Protected>} />

      {/* ── Member portal ───────────────────────────────────────────────── */}
      <Route path="/portal"               element={<PortalRoute><PortalHome /></PortalRoute>} />
      <Route path="/portal/card"          element={<PortalRoute><PortalCard /></PortalRoute>} />
      <Route path="/portal/membership"    element={<PortalRoute><PortalMembership /></PortalRoute>} />
      <Route path="/portal/workout"       element={<PortalRoute><PortalWorkout /></PortalRoute>} />
      <Route path="/portal/sessions"      element={<PortalRoute><PortalSessions /></PortalRoute>} />
      <Route path="/portal/progress"      element={<PortalRoute><PortalProgress /></PortalRoute>} />
      <Route path="/portal/attendance"    element={<PortalRoute><PortalAttendance /></PortalRoute>} />
      <Route path="/portal/payments"      element={<PortalRoute><PortalPayments /></PortalRoute>} />
      <Route path="/portal/messages"      element={<PortalRoute><PortalMessages /></PortalRoute>} />
      <Route path="/portal/requests"      element={<PortalRoute><PortalRequests /></PortalRoute>} />
      <Route path="/portal/notifications" element={<PortalRoute><Notifications2 /></PortalRoute>} />
      <Route path="/portal/profile"       element={<PortalRoute><PortalProfile /></PortalRoute>} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

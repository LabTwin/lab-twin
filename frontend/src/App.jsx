import { Suspense, lazy, useEffect, useState } from "react";
import { Routes, Route, Navigate, useLocation, useParams } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext.jsx";
import Sidebar from "./components/layout/Sidebar.jsx";
import Topbar from "./components/layout/Topbar.jsx";
import ErrorBoundary from "./components/layout/ErrorBoundary.jsx";
import ProtectedRoute from "./components/layout/ProtectedRoute.jsx";
const Dashboard = lazy(() => import("./pages/Dashboard.jsx"));
const DigitalTwin = lazy(() => import("./pages/DigitalTwin.jsx"));
const Workstations = lazy(() => import("./pages/Workstations.jsx"));
const WorkstationDetail = lazy(() => import("./pages/WorkstationDetail.jsx"));
const Alerts = lazy(() => import("./pages/Alerts.jsx"));
const Analytics = lazy(() => import("./pages/Analytics.jsx"));
const Maintenance = lazy(() => import("./pages/Maintenance.jsx"));
const Users = lazy(() => import("./pages/Users.jsx"));
const Settings = lazy(() => import("./pages/Settings.jsx"));
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";

const PAGE_META = {
  "/": { title: "Dashboard", subtitle: "Real-time health of the lab's computers" },
  "/twin": { title: "Digital Twin", subtitle: "A live model of every monitored computer" },
  "/workstations": { title: "Workstations", subtitle: "Every registered computer and laptop" },
  "/alerts": { title: "Alerts", subtitle: "Rule-based warnings from real readings" },
  "/analytics": { title: "Analytics", subtitle: "Historical trends from the monitoring agents" },
  "/maintenance": { title: "Maintenance", subtitle: "Recommendations, schedule and history" },
  "/users": { title: "Users", subtitle: "Roles and access" },
  "/settings": { title: "Settings", subtitle: "Thresholds, notifications and data retention" }
};

function Shell({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { pathname } = useLocation();
  const meta =
    PAGE_META[pathname] ||
    (pathname.startsWith("/workstations/")
      ? { title: "Workstation", subtitle: "Live readings, history and maintenance" }
      : { title: "LabTwin" });

  useEffect(() => {
    document.title = `${meta.title} · LabTwin`;
  }, [meta.title]);

  return (
    <div className="min-h-screen bg-cream">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-forest focus:text-cream focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="lg:pl-64">
        <Topbar onMenuClick={() => setSidebarOpen(true)} title={meta.title} subtitle={meta.subtitle} />
        <main id="main" className="px-5 lg:px-8 py-6">
          <ErrorBoundary key={pathname}>
            <Suspense fallback={<p className="text-sm text-forest/50">Loading…</p>}>{children}</Suspense>
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}

function Page({ children, minimumRole }) {
  return (
    <ProtectedRoute minimumRole={minimumRole}>
      <Shell>{children}</Shell>
    </ProtectedRoute>
  );
}

function WorkstationRoute() {
  const { id } = useParams();
  return <WorkstationDetail key={id} />;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route
          path="/"
          element={
            <Page>
              <Dashboard />
            </Page>
          }
        />
        <Route
          path="/twin"
          element={
            <Page>
              <DigitalTwin />
            </Page>
          }
        />
        <Route
          path="/workstations"
          element={
            <Page>
              <Workstations />
            </Page>
          }
        />
        <Route
          path="/workstations/:id"
          element={
            <Page>
              <WorkstationRoute />
            </Page>
          }
        />
        <Route
          path="/alerts"
          element={
            <Page>
              <Alerts />
            </Page>
          }
        />
        <Route
          path="/analytics"
          element={
            <Page>
              <Analytics />
            </Page>
          }
        />
        <Route
          path="/maintenance"
          element={
            <Page>
              <Maintenance />
            </Page>
          }
        />
        <Route
          path="/users"
          element={
            <Page minimumRole="admin">
              <Users />
            </Page>
          }
        />
        <Route
          path="/settings"
          element={
            <Page>
              <Settings />
            </Page>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}

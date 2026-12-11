import Navbar from "./components/Navbar";
import HeroSection from "./components/HeroSection";
import TeamOptions from "./components/TeamOptions";
import HowItWorks from "./components/HowItWorks";
import FeaturesSection from "./components/FeaturesSection";
import ClosingCta from "./components/ClosingCta";
import Footer from "./components/Footer";
import AuthPage from "./components/AuthPage";
import MyProfile from "./components/MyProfile";
import PublicProfile from "./components/PublicProfile";
import DashboardPage from "./components/DashboardPage";
import HackathonsPage from "./components/HackathonsPage";
import HackathonFormPage from "./components/HackathonFormPage";
import MySubmissionsPage from "./components/MySubmissionsPage";
import PendingHackathonsPage from "./components/PendingHackathonsPage";
import InvitationsPage from "./components/InvitationsPage";
import FindTeamPage from "./components/FindTeamPage";
import { CreateTeamPage, FindTeammatesPage, HackathonTeamsPage, MyTeamsPage, TeamDetailPage } from "./components/TeamPages";
import { AuthProvider } from "./auth/AuthContext";
import { useAuth } from "./auth/useAuth";
import { useCallback } from "react";
import { BrowserRouter, Navigate, useLocation, useNavigate } from "react-router-dom";
import { EffectsProvider } from "./effects/EffectsProvider";
import PageTransition from "./effects/PageTransition";
import CustomCursor from "./effects/CustomCursor";
import ClickBurst from "./effects/ClickBurst";

function ProtectedRoute({ children, admin = false }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <main className="auth-page"><p>Checking your account…</p></main>;
  if (!user) return <Navigate to="/login" replace state={{ returnTo: `${location.pathname}${location.search}${location.hash}` }} />;
  if (admin && user.role !== "admin") return <main className="auth-page"><section className="auth-card"><h1>Not allowed</h1><p>Your account does not have permission to open this page.</p></section></main>;
  return children;
}

function AppContent() {
  const location = useLocation();
  const routerNavigate = useNavigate();
  const { user, logout, loading: authLoading } = useAuth();
  const navigate = useCallback((path, options = {}) => {
    if (window.__hackmatchProfileDirty && !window.confirm("You have unsaved profile changes. Leave this page without saving?")) return;
    window.__hackmatchProfileDirty = false;
    const destination = new URL(typeof path === "string" ? path : "/", window.location.origin);
    if (destination.origin !== window.location.origin) return;
    routerNavigate(`${destination.pathname}${destination.search}${destination.hash}`, {
      replace: Boolean(options.replace),
      state: { ...(options.state || {}), ...(options.message ? { message: options.message } : {}), ...(options.returnTo ? { returnTo: options.returnTo } : {}) },
    });
    if (!destination.hash) window.scrollTo(0, 0);
  }, [routerNavigate]);

  if (location.pathname === "/login" || location.pathname === "/signup") {
    if (authLoading) return <main className="auth-page"><p>Checking your account…</p></main>;
    if (user) return <Navigate to="/" replace />;
    const returnTo = safeInternalPath(location.state?.returnTo);
    return <><AuthPage mode={location.pathname === "/signup" ? "signup" : "login"} navigate={navigate} returnTo={returnTo} />{location.state?.message && <div className="auth-toast" role="status">{location.state.message}</div>}</>;
  }
  if (location.pathname === "/profile") return <ProtectedRoute navigate={navigate}><MyProfile navigate={navigate} /></ProtectedRoute>;
  const studentProfileMatch = location.pathname.match(/^\/students\/([a-f\d]{24})$/i);
  if (studentProfileMatch) return <ProtectedRoute navigate={navigate}><PublicProfile id={studentProfileMatch[1]} navigate={navigate} /></ProtectedRoute>;
  if (location.pathname.startsWith("/users/")) return <ProtectedRoute navigate={navigate}><PublicProfile id={location.pathname.slice("/users/".length)} navigate={navigate} /></ProtectedRoute>;
  const appNavbar = <Navbar user={user} logout={() => { logout(); navigate("/"); }} />;
  if (location.pathname === "/dashboard") return <ProtectedRoute navigate={navigate}>{appNavbar}<DashboardPage /></ProtectedRoute>;
  if (location.pathname === "/admin") return <AdminRoute navigate={navigate}>{appNavbar}<main className="auth-page"><section className="auth-card"><h1>Admin area</h1><p>You are signed in as an administrator.</p></section></main></AdminRoute>;
  const hackathonTeamsMatch = location.pathname.match(/^\/hackathons\/([a-f\d]{24})\/teams$/i);
  const findTeammatesMatch = location.pathname.match(/^\/teams\/([a-f\d]{24})\/find-teammates$/i);
  const teamDetailMatch = location.pathname.match(/^\/teams\/([a-f\d]{24})$/i);
  if (location.pathname === "/teams/new") return <ProtectedRoute navigate={navigate}>{appNavbar}<CreateTeamPage navigate={navigate} eventId={new URLSearchParams(location.search).get("eventId") || ""} /></ProtectedRoute>;
  if (location.pathname === "/teams/find") return <ProtectedRoute navigate={navigate}>{appNavbar}<FindTeamPage /></ProtectedRoute>;
  if (location.pathname === "/teams/mine") return <ProtectedRoute navigate={navigate}>{appNavbar}<MyTeamsPage navigate={navigate} /></ProtectedRoute>;
  if (location.pathname === "/invitations") return <ProtectedRoute navigate={navigate}>{appNavbar}<InvitationsPage /></ProtectedRoute>;
  if (findTeammatesMatch) return <ProtectedRoute navigate={navigate}>{appNavbar}<FindTeammatesPage id={findTeammatesMatch[1]} navigate={navigate} /></ProtectedRoute>;
  if (teamDetailMatch) return <ProtectedRoute navigate={navigate}>{appNavbar}<TeamDetailPage id={teamDetailMatch[1]} navigate={navigate} startEditing={new URLSearchParams(location.search).get("edit") === "1"} /></ProtectedRoute>;
  if (hackathonTeamsMatch) return <>{appNavbar}<HackathonTeamsPage id={hackathonTeamsMatch[1]} navigate={navigate} /></>;
  if (location.pathname === "/hackathons") return <>{appNavbar}<HackathonsPage user={user} navigate={navigate} /></>;
  if (location.pathname === "/hackathons/new") return <ProtectedRoute navigate={navigate}>{appNavbar}<HackathonFormPage navigate={navigate} editId={new URLSearchParams(location.search).get("edit") || ""} /></ProtectedRoute>;
  if (location.pathname === "/hackathons/mine") return <ProtectedRoute navigate={navigate}>{appNavbar}<MySubmissionsPage navigate={navigate} message={location.state?.message} /></ProtectedRoute>;
  if (location.pathname === "/admin/hackathons/pending") return <AdminRoute navigate={navigate}>{appNavbar}<PendingHackathonsPage /></AdminRoute>;
  return (
    <>
      {appNavbar}
      <main id="top">
        <HeroSection />
        <TeamOptions />
        <HowItWorks />
        <FeaturesSection />
        <ClosingCta />
      </main>
      <Footer />
    </>
  );
}

function AdminRoute({ children, navigate }) {
  return <ProtectedRoute admin navigate={navigate}>{children}</ProtectedRoute>;
}

function safeInternalPath(candidate) {
  if (typeof candidate !== "string" || !candidate.startsWith("/") || candidate.startsWith("//")) return "";
  try {
    const target = new URL(candidate, window.location.origin);
    return target.origin === window.location.origin ? `${target.pathname}${target.search}${target.hash}` : "";
  } catch { return ""; }
}

function AppEffects() {
  return <><PageTransition><AppContent /></PageTransition><CustomCursor /><ClickBurst /></>;
}

function App() { return <BrowserRouter><AuthProvider><EffectsProvider><AppEffects /></EffectsProvider></AuthProvider></BrowserRouter>; }

export default App;

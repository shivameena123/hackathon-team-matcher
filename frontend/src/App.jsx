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
import HackathonsPage from "./components/HackathonsPage";
import HackathonFormPage from "./components/HackathonFormPage";
import MySubmissionsPage from "./components/MySubmissionsPage";
import PendingHackathonsPage from "./components/PendingHackathonsPage";
import { AuthProvider } from "./auth/AuthContext";
import { useAuth } from "./auth/useAuth";
import { useCallback, useEffect, useState } from "react";

function ProtectedRoute({ children, admin = false, navigate }) {
  const { user, loading } = useAuth();
  useEffect(() => {
    if (!loading && !user) navigate("/login", { replace: true, returnTo: window.location.pathname });
  }, [loading, user, navigate]);
  if (loading) return <main className="auth-page"><p>Checking your account…</p></main>;
  if (!user) return <main className="auth-page"><p>Taking you to sign in…</p></main>;
  if (admin && user.role !== "admin") return <main className="auth-page"><section className="auth-card"><h1>Not allowed</h1><p>Your account does not have permission to open this page.</p></section></main>;
  return children;
}

function AppContent() {
  const [location, setLocation] = useState({ path: window.location.pathname, search: window.location.search, message: "" });
  const { user, logout } = useAuth();
  const navigate = useCallback((path, options = {}) => {
    if (window.__hackmatchProfileDirty && !window.confirm("You have unsaved profile changes. Leave this page without saving?")) return;
    window.__hackmatchProfileDirty = false;
    const destination = new URL(path, window.location.origin);
    if (options.replace) window.history.replaceState({}, "", destination);
    else window.history.pushState({}, "", destination);
    setLocation({ path: destination.pathname, search: destination.search, message: options.message || "", returnTo: options.returnTo || "" });
    window.scrollTo(0, 0);
  }, []);
  useEffect(() => {
    const pop = () => {
      const path = window.location.pathname;
      if (window.__hackmatchProfileDirty && !window.confirm("You have unsaved profile changes. Leave this page without saving?")) {
        window.history.pushState({}, "", `${location.path}${location.search || ""}`);
        return;
      }
      window.__hackmatchProfileDirty = false;
      setLocation({ path, search: window.location.search, message: "" });
    };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, [location.path, location.search]);

  if (location.path === "/login" || location.path === "/signup") {
    return <><AuthPage mode={location.path === "/signup" ? "signup" : "login"} navigate={navigate} returnTo={location.returnTo} />{location.message && <div className="auth-toast" role="status">{location.message}</div>}</>;
  }
  if (location.path === "/profile") return <ProtectedRoute navigate={navigate}><MyProfile navigate={navigate} /></ProtectedRoute>;
  if (location.path.startsWith("/users/")) return <ProtectedRoute navigate={navigate}><PublicProfile id={location.path.slice("/users/".length)} navigate={navigate} /></ProtectedRoute>;
  if (location.path === "/admin") return <AdminRoute navigate={navigate}><main className="auth-page"><section className="auth-card"><h1>Admin area</h1><p>You are signed in as an administrator.</p></section></main></AdminRoute>;
  const appNavbar = <Navbar user={user} logout={() => { logout(); navigate("/"); }} navigate={navigate} />;
  if (location.path === "/hackathons") return <>{appNavbar}<HackathonsPage user={user} navigate={navigate} /></>;
  if (location.path === "/hackathons/new") return <ProtectedRoute navigate={navigate}>{appNavbar}<HackathonFormPage navigate={navigate} editId={new URLSearchParams(location.search).get("edit") || ""} /></ProtectedRoute>;
  if (location.path === "/hackathons/mine") return <ProtectedRoute navigate={navigate}>{appNavbar}<MySubmissionsPage navigate={navigate} message={location.message} /></ProtectedRoute>;
  if (location.path === "/admin/hackathons/pending") return <AdminRoute navigate={navigate}>{appNavbar}<PendingHackathonsPage /></AdminRoute>;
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

function App() { return <AuthProvider><AppContent /></AuthProvider>; }

export default App;

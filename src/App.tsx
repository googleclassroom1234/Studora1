import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./lib/auth";
import { isConfigured } from "./lib/supabase";
import Layout from "./components/Layout";
import AuthPage from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import Tutor from "./pages/Tutor";
import Flashcards from "./pages/Flashcards";
import Deck from "./pages/Deck";
import Pricing from "./pages/Pricing";
import ComingSoon from "./pages/ComingSoon";

function Protected({ children }: { children: JSX.Element }) {
  const { session, loading } = useAuth();
  if (loading) return <div className="grid h-full place-items-center text-muted">Loading…</div>;
  return session ? children : <Navigate to="/login" replace />;
}

export default function App() {
  if (!isConfigured) {
    return (
      <div className="grid h-full place-items-center p-6">
        <div className="max-w-md rounded-2xl bg-surface p-6">
          <h1 className="text-lg font-semibold">Connect Supabase</h1>
          <p className="mt-2 text-sm text-muted">Copy <code>.env.example</code> to <code>.env</code>, add your project URL and anon key, then restart the dev server.</p>
        </div>
      </div>
    );
  }
  const soon = (title: string, note: string) => <ComingSoon title={title} note={note} />;
  return (
    <Routes>
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/signup" element={<AuthPage mode="signup" />} />
      <Route path="/reset" element={<AuthPage mode="reset" />} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route index element={<Dashboard />} />
        <Route path="tutor" element={<Tutor />} />
        <Route path="tutor/:id" element={<Tutor />} />
        <Route path="flashcards" element={<Flashcards />} />
        <Route path="flashcards/:deckId" element={<Deck />} />
        <Route path="pricing" element={<Pricing />} />
        <Route path="notes" element={soon("Notes", "Rich-text notes with folders and AI tools")} />
        <Route path="tests" element={soon("Practice Tests", "AI-generated tests with grading")} />
        <Route path="planner" element={soon("Study Planner", "Tasks, deadlines and calendar")} />
        <Route path="reader" element={soon("Document Reader", "Upload and study PDFs, TXT and DOCX")} />
        <Route path="settings" element={soon("Settings", "Profile, password, plan and usage")} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

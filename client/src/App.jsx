import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { ThemeProvider } from "./contexts/ThemeContext";
import ThemeToggle from "./components/ThemeToggle";
import FallingBlossoms from "./components/FallingBlossoms";
import "./pages/StudyPolish.css";
import ScrollToTop from "./components/ScrollToTop";
import Analytics from "./components/Analytics";
import ErrorBoundary from "./components/ErrorBoundary";
import InstallPWA from "./components/InstallPWA";
import { lazy, Suspense, useEffect } from "react";
import Home from "./pages/Home";
const Register = lazy(() => import("./pages/Register"));
const Login = lazy(() => import("./pages/Login"));
const MyQuizzes = lazy(() => import("./pages/MyQuizzes"));
const CreateQuiz = lazy(() => import("./pages/CreateQuiz"));
const EditQuiz = lazy(() => import("./pages/EditQuiz"));
const QuizPlayer = lazy(() => import("./pages/QuizPlayer"));
const MentorPage = lazy(() => import("./pages/MentorPage"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const TermsOfService = lazy(() => import("./pages/TermsOfService"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy"));
const VerifyEmail = lazy(() => import("./pages/VerifyEmail"));
const VocabularyPage = lazy(() => import("./pages/VocabularyPage"));
const FlashcardPage = lazy(() => import("./pages/FlashcardPage"));
const TopicDetailsPage = lazy(() => import("./pages/TopicDetailsPage"));
const FlashcardHubPage = lazy(() => import("./pages/FlashcardHubPage"));
const CreateFlashcardPage = lazy(() => import("./pages/CreateFlashcardPage"));
const MyFlashcards = lazy(() => import("./pages/MyFlashcards"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const SearchPage = lazy(() => import("./pages/SearchPage"));
const RAGDocumentsPage = lazy(() => import("./pages/RAGDocumentsPage"));
import RoomRedirect from './pages/RoomRedirect';
import CreateRoom from './pages/CreateRoom';
import JoinRoom from './pages/JoinRoom';
import MultiplayerRoom from './pages/MultiplayerRoom';
// Opt in only the ordinary pages. Multiplayer screens stay entirely outside
// this visual scope (including the create-room form).
function StudySurface({ children, legacy = false, blossoms = false, polish = "" }) {
  return (
    <div className={`uq-study-screen ${legacy ? "uq-study-legacy" : ""} ${polish ? `uq-polish uq-polish-${polish}` : ""}`}>
      {blossoms && <FallingBlossoms ambient />}
      {children}
    </div>
  );
}

export default function App() {
  // Unregister Service Worker to fix white screen issue
  useEffect(() => {
    // Unregister all service workers
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistrations().then((registrations) => {
        registrations.forEach((registration) => {
          registration.unregister();
          console.log('✅ Service Worker unregistered');
        });
      });
    }
  }, []);

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <BrowserRouter>
          <Analytics />
          <ThemeToggle />
          <ScrollToTop />
          <InstallPWA />
          <ToastContainer
            position="top-right"
            autoClose={3000}
            hideProgressBar={false}
            newestOnTop
            closeOnClick
            rtl={false}
            pauseOnFocusLoss
            draggable
            pauseOnHover
            theme="colored"
          />
          <Suspense fallback={<div className="uq-route-loading" role="status"><span className="uq-route-spinner" aria-hidden="true" />Đang tải trang…</div>}>
          <Routes>
        <Route path="/" element={<><FallingBlossoms ambient /><Home /></>} />
        <Route path="/register" element={<StudySurface blossoms><Register /></StudySurface>} />
        <Route path="/login" element={<StudySurface blossoms><Login /></StudySurface>} />
        <Route path="/forgot-password" element={<StudySurface blossoms polish="recovery"><ForgotPassword /></StudySurface>} />
        <Route path="/verify-email" element={<StudySurface blossoms polish="recovery"><VerifyEmail /></StudySurface>} />
        <Route path="/dashboard" element={<StudySurface blossoms><Dashboard /></StudySurface>} />

        <Route path="/myquizzes" element={<StudySurface blossoms polish="collection"><MyQuizzes /></StudySurface>} />

        <Route path="/create" element={<StudySurface blossoms><CreateQuiz /></StudySurface>} />
        <Route path="/edit-quiz/:id" element={<StudySurface blossoms polish="editor"><EditQuiz /></StudySurface>} />

        <Route path="/quiz/:quizId" element={<StudySurface polish="quiz"><QuizPlayer /></StudySurface>} />
        <Route path="/mentor" element={<StudySurface polish="mentor"><MentorPage /></StudySurface>} />
        <Route path="/terms" element={<StudySurface blossoms polish="legal"><TermsOfService /></StudySurface>} />
        <Route path="/privacy" element={<StudySurface blossoms polish="legal"><PrivacyPolicy /></StudySurface>} />

        {/* ⚠️ Routes mới cho Học Từ Vựng */}
        <Route path="/flashcard-hub" element={<StudySurface blossoms><FlashcardHubPage /></StudySurface>} />
        <Route path="/create-flashcard" element={<StudySurface legacy blossoms polish="flash-tools"><CreateFlashcardPage /></StudySurface>} />
        <Route path="/my-flashcards" element={<StudySurface blossoms polish="collection"><MyFlashcards /></StudySurface>} />

        {/* RAG Documents */}
        <Route path="/rag-documents" element={<StudySurface blossoms polish="rag"><RAGDocumentsPage /></StudySurface>} />
        <Route path="/vocabulary" element={<StudySurface legacy polish="flash-tools"><VocabularyPage /></StudySurface>} />
        <Route 
          path="/topic-details/:topicId" 
          element={<StudySurface legacy blossoms polish="flash-tools"><TopicDetailsPage /></StudySurface>}
          // ⭐️ THÊM KEY ĐỂ BUỘC COMPONENT RENDER LẠI KHI topicId THAY ĐỔI ⭐️
          key={location.pathname} 
        />
        <Route path="/flashcard/:topicId" element={<StudySurface polish="flash-player"><FlashcardPage /></StudySurface>} />

        {/* Route tìm kiếm */}
        <Route path="/search" element={<StudySurface blossoms><SearchPage /></StudySurface>} />

        {/* Route xem quiz công khai */}
        <Route path="/decks/public/:id" element={<StudySurface polish="quiz"><QuizPlayer /></StudySurface>} />

        {/* Multiplayer Routes */}
        <Route path="/create-room" element={<CreateRoom />} />
        <Route path="/join-room" element={<JoinRoom />} />
        <Route path="/room/:roomCode" element={<MultiplayerRoom />} />
        <Route path="/r/:roomCode" element={<RoomRedirect />} />
        
        </Routes>
          </Suspense>
      </BrowserRouter>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

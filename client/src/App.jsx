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
import { useEffect } from "react";
import { registerServiceWorker } from "./utils/pwa";
import Home from "./pages/Home";
import Register from "./pages/Register";
import Login from "./pages/Login";
import MyQuizzes from "./pages/MyQuizzes";
import CreateQuiz from "./pages/CreateQuiz";
import EditQuiz from "./pages/EditQuiz";
import QuizPlayer from "./pages/QuizPlayer";
import MentorPage from "./pages/MentorPage";
import Dashboard from "./pages/Dashboard";
import TermsOfService from "./pages/TermsOfService";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import VerifyEmail from "./pages/VerifyEmail";
import VocabularyPage from './pages/VocabularyPage'; 
import FlashcardPage from './pages/FlashcardPage';
import TopicDetailsPage from './pages/TopicDetailsPage';
import FlashcardHubPage from './pages/FlashcardHubPage';
import CreateFlashcardPage from './pages/CreateFlashcardPage';
import MyFlashcards from './pages/MyFlashcards';
import ForgotPassword from './pages/ForgotPassword';
import SearchPage from './pages/SearchPage';
import RAGDocumentsPage from './pages/RAGDocumentsPage';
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
      </BrowserRouter>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

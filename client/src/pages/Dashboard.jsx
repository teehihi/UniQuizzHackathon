import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import api from "../api";
import { motion } from "framer-motion";
import StudyStreakCalendar from "../components/StudyStreakCalendar";
import AchievementBadge from "../components/AchievementBadge";
import ProgressChart from "../components/ProgressChart";
import Leaderboard from "../components/Leaderboard";
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { 
  faClipboardList, 
  faStar, 
  faFire, 
  faLayerGroup,
  faTrophy,
  faChartLine,
  faRobot
} from '@fortawesome/free-solid-svg-icons';

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);

  useEffect(() => {
    const userData = localStorage.getItem("user");
    if (userData) { try { setUser(JSON.parse(userData)); } catch { setUser(null); } }
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    setLoading(true);
    setError(false);
    try {
      const response = await api.get("/user/dashboard");
      setStats(response.data);
    } catch {
      setError(true);
      setStats(null);
    } finally {
      setLoading(false);
    }
  };

  const StatCard = ({ icon, title, value, subtitle, color }) => (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={`bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6 border-l-4 ${color}`}
    >
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-1">{title}</p>
          <h3 className="text-3xl font-bold text-gray-800 dark:text-gray-100">{value}</h3>
          {subtitle && (
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{subtitle}</p>
          )}
        </div>
        <div className={`text-4xl ${color.replace('border-', 'text-')}`}>
          {icon}
        </div>
      </div>
    </motion.div>
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-[#fff7f0] dark:bg-gray-900">
        <Header />
        <div className="flex items-center justify-center h-screen">
          <div className="text-center">
            <div className="w-16 h-16 border-4 border-red-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-gray-600 dark:text-gray-400">Đang tải dữ liệu...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error || !stats) return (
    <div className="min-h-screen bg-[#fff7f0] dark:bg-gray-900">
      <Header />
      <main className="max-w-7xl mx-auto px-4 py-20 mt-20 text-center">
        <p role="alert" className="text-gray-700 dark:text-gray-200 mb-4">Không thể tải thống kê học tập. Vui lòng thử lại.</p>
        <button onClick={loadDashboardData} className="px-6 py-2 bg-red-600 text-white rounded-lg">Thử lại</button>
      </main>
      <Footer />
    </div>
  );

  return (
    <div className="min-h-screen bg-[#fff7f0] dark:bg-gray-900">
      <Header />
      
      <main className="max-w-7xl mx-auto px-4 py-8 mt-20">
        {/* Welcome Section */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <h1 className="text-4xl font-bold text-gray-800 dark:text-gray-100 mb-2">
            Xin chào, {user?.fullName || user?.email || 'bạn'}!
          </h1>
          <p className="text-gray-600 dark:text-gray-400">
            Thống kê các lượt làm quiz đã lưu và flashcard đã tạo của bạn
          </p>
        </motion.div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <StatCard
            icon={<FontAwesomeIcon icon={faClipboardList} />}
            title="Quiz đã hoàn thành"
            value={stats.completedQuizzes}
            subtitle={`${stats.totalAttempts} lượt làm · ${stats.totalQuizzes} quiz đã tạo`}
            color="border-blue-500"
          />
          <StatCard
            icon={<FontAwesomeIcon icon={faStar} />}
            title="Điểm Trung Bình"
            value={stats.averageScore == null ? "—" : `${stats.averageScore}%`}
            subtitle="Các lượt làm quiz đã lưu"
            color="border-yellow-500"
          />
          <StatCard
            icon={<FontAwesomeIcon icon={faFire} />}
            title="Chuỗi Học Tập"
            value={`${stats.studyStreak} ngày`}
            subtitle="Tiếp tục phát huy!"
            color="border-red-500"
          />
          <StatCard
            icon={<FontAwesomeIcon icon={faLayerGroup} />}
            title="Flashcards"
            value={stats.totalFlashcards}
            subtitle="Tổng số thẻ đã tạo"
            color="border-green-500"
          />
        </div>

        {/* Progress Chart & Leaderboard */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
          >
            <ProgressChart data={stats.progress || []} />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
          >
            <Leaderboard data={stats.leaderboard || {}} />
          </motion.div>
        </div>

        {/* Study Streak Calendar */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <StudyStreakCalendar studyData={stats.studyData || []} />
        </motion.div>

        {/* Achievements Grid */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6">
            <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100 mb-6">
              Thành Tích & Huy Hiệu 🏅
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <AchievementBadge
                icon={<FontAwesomeIcon icon={faTrophy} />}
                title="Quiz Master"
                description="Hoàn thành 10 quiz khác nhau"
                unlocked={stats.completedQuizzes >= 10}
                progress={Math.min(10, stats.completedQuizzes)}
                total={10}
                color="yellow"
              />
              <AchievementBadge
                icon={<FontAwesomeIcon icon={faFire} />}
                title="Streak Warrior"
                description="Làm quiz 7 ngày liên tục"
                unlocked={stats.longestStreak >= 7}
                progress={Math.min(7, stats.longestStreak)}
                total={7}
                color="red"
              />
              <AchievementBadge
                icon={<FontAwesomeIcon icon={faStar} />}
                title="Perfect Score"
                description="Đạt 100% trong một lượt làm quiz"
                unlocked={stats.perfectScore}
                color="blue"
              />
            </div>
          </div>
        </motion.div>

        {/* Quick Actions */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6"
        >
          <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100 mb-4">
            Hành Động Nhanh
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <motion.div
              whileHover={{ scale: 1.05, y: -8 }}
              whileTap={{ scale: 0.95 }}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.15 }}
            >
              <Link
                to="/create"
                className="relative flex flex-col items-center gap-3 p-6 bg-gradient-to-br from-red-50 to-red-100 dark:from-red-900/20 dark:to-red-800/20 rounded-xl border-2 border-red-200 dark:border-red-800 hover:shadow-2xl hover:shadow-red-500/30 transition-all duration-150 ease-out group overflow-hidden"
              >
                <motion.div
                  className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent"
                  initial={{ x: '-100%' }}
                  whileHover={{ x: '100%' }}
                  transition={{ duration: 0.4 }}
                />
                <motion.div
                  animate={{ rotate: [0, -5, 5, -5, 0] }}
                  transition={{ duration: 2, repeat: Infinity, repeatDelay: 3 }}
                >
                  <FontAwesomeIcon icon={faClipboardList} className="text-4xl text-red-600 dark:text-red-400 relative z-10" />
                </motion.div>
                <span className="font-semibold text-gray-800 dark:text-gray-100 relative z-10">Tạo Quiz Mới</span>
              </Link>
            </motion.div>

            <motion.div
              whileHover={{ scale: 1.05, y: -8 }}
              whileTap={{ scale: 0.95 }}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.15 }}
            >
              <Link
                to="/flashcard-hub"
                className="relative flex flex-col items-center gap-3 p-6 bg-gradient-to-br from-green-50 to-green-100 dark:from-green-900/20 dark:to-green-800/20 rounded-xl border-2 border-green-200 dark:border-green-800 hover:shadow-2xl hover:shadow-green-500/30 transition-all duration-150 ease-out group overflow-hidden"
              >
                <motion.div
                  className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent"
                  initial={{ x: '-100%' }}
                  whileHover={{ x: '100%' }}
                  transition={{ duration: 0.4 }}
                />
                <motion.div
                  animate={{ rotate: [0, -5, 5, -5, 0] }}
                  transition={{ duration: 2, repeat: Infinity, repeatDelay: 3, delay: 0.5 }}
                >
                  <FontAwesomeIcon icon={faLayerGroup} className="text-4xl text-green-600 dark:text-green-400 relative z-10" />
                </motion.div>
                <span className="font-semibold text-gray-800 dark:text-gray-100 relative z-10">Học Flashcard</span>
              </Link>
            </motion.div>

            <motion.div
              whileHover={{ scale: 1.05, y: -8 }}
              whileTap={{ scale: 0.95 }}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.15 }}
            >
              <Link
                to="/mentor"
                className="relative flex flex-col items-center gap-3 p-6 bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-900/20 dark:to-purple-800/20 rounded-xl border-2 border-purple-200 dark:border-purple-800 hover:shadow-2xl hover:shadow-purple-500/30 transition-all duration-150 ease-out group overflow-hidden"
              >
                <motion.div
                  className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent"
                  initial={{ x: '-100%' }}
                  whileHover={{ x: '100%' }}
                  transition={{ duration: 0.4 }}
                />
                <motion.div
                  animate={{ rotate: [0, -5, 5, -5, 0] }}
                  transition={{ duration: 2, repeat: Infinity, repeatDelay: 3, delay: 1 }}
                >
                  <FontAwesomeIcon icon={faRobot} className="text-4xl text-purple-600 dark:text-purple-400 relative z-10" />
                </motion.div>
                <span className="font-semibold text-gray-800 dark:text-gray-100 relative z-10">Chat với Mentor</span>
              </Link>
            </motion.div>

            <motion.div
              whileHover={{ scale: 1.05, y: -8 }}
              whileTap={{ scale: 0.95 }}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.15 }}
            >
              <Link
                to="/myquizzes"
                className="relative flex flex-col items-center gap-3 p-6 bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-900/20 dark:to-blue-800/20 rounded-xl border-2 border-blue-200 dark:border-blue-800 hover:shadow-2xl hover:shadow-blue-500/30 transition-all duration-150 ease-out group overflow-hidden"
              >
                <motion.div
                  className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent"
                  initial={{ x: '-100%' }}
                  whileHover={{ x: '100%' }}
                  transition={{ duration: 0.4 }}
                />
                <motion.div
                  animate={{ rotate: [0, -5, 5, -5, 0] }}
                  transition={{ duration: 2, repeat: Infinity, repeatDelay: 3, delay: 1.5 }}
                >
                  <FontAwesomeIcon icon={faChartLine} className="text-4xl text-blue-600 dark:text-blue-400 relative z-10" />
                </motion.div>
                <span className="font-semibold text-gray-800 dark:text-gray-100 relative z-10">Xem Quiz Của Tôi</span>
              </Link>
            </motion.div>
          </div>
        </motion.div>
      </main>

      <Footer />
    </div>
  );
}

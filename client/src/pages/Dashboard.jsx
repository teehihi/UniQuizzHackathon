import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import api from "../api";
import StudyStreakCalendar from "../components/StudyStreakCalendar";
import AchievementBadge from "../components/AchievementBadge";
import ProgressChart from "../components/ProgressChart";
import Leaderboard from "../components/Leaderboard";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faClipboardList, faStar, faFire, faLayerGroup, faTrophy, faChartLine, faRobot, faArrowRight, faCalendarDays, faRotateRight, faCircleExclamation } from "@fortawesome/free-solid-svg-icons";
import "./Dashboard.css";

const actions = [
  { to: "/create", title: "Tạo quiz mới", description: "Biến tài liệu thành câu hỏi", icon: faClipboardList, tone: "violet" },
  { to: "/flashcard-hub", title: "Học flashcard", description: "Ôn lại kiến thức theo thẻ", icon: faLayerGroup, tone: "mint" },
  { to: "/mentor", title: "Mentor AI", description: "Hỏi đáp và học cùng AI", icon: faRobot, tone: "pink" },
  { to: "/myquizzes", title: "Quiz của tôi", description: "Mở lại bộ câu hỏi đã tạo", icon: faChartLine, tone: "yellow" },
];

function StatCard({ icon, title, value, subtitle, tone }) {
  return (
    <article className="dash-stat dash-panel" data-tone={tone}>
      <div className="dash-stat-top"><span>{title}</span><span className="dash-icon"><FontAwesomeIcon icon={icon} /></span></div>
      <strong className="dash-value">{value}</strong>
      <p>{subtitle}</p>
    </article>
  );
}

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);

  useEffect(() => {
    const updateUser = () => {
      try { setUser(JSON.parse(localStorage.getItem('user'))); } catch { setUser(null); }
    };
    updateUser();
    window.addEventListener('userUpdate', updateUser);
    loadDashboardData();
    return () => window.removeEventListener('userUpdate', updateUser);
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

  const date = new Intl.DateTimeFormat("vi-VN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());

  return (
    <div className="min-h-screen uq-dashboard">
      <Header />
      <main className="dash-shell">
        <section className="dash-hero dash-reveal" aria-labelledby="dash-title">
          <div className="dash-hero-copy">
            <div className="dash-kicker"><span></span> KHÔNG GIAN HỌC TẬP CỦA BẠN</div>
            <h1 id="dash-title">Xin chào, {user?.fullName || user?.email || "bạn"}!</h1>
            <p>{stats?.totalAttempts ? "Mỗi lần luyện tập là một bước tiến. Cùng tiếp tục hành trình học tập nhé!" : "Hôm nay là một ngày tuyệt vời để học điều mới. Bắt đầu bằng một bộ quiz nhé!"}</p>
            <div className="dash-hero-actions">
              <Link to="/myquizzes" className="dash-cta">Quiz của tôi <FontAwesomeIcon icon={faArrowRight} /></Link>
              <Link to="/create" className="dash-cta dash-cta-secondary">Tạo quiz mới</Link>
            </div>
          </div>
          <div className="dash-hero-art" aria-hidden="true">
            <span className="dash-orbit"></span><span className="dash-star dash-star-one">✦</span><span className="dash-star dash-star-two">✧</span>
            <div className="dash-mini-card"><span>HỌC MỖI NGÀY</span><b><FontAwesomeIcon icon={faFire} /> {stats ? `${stats.studyStreak} ngày` : "—"}</b><small>Chuỗi hiện tại</small></div>
            <img src="/landing/mascot.svg" alt="" />
          </div>
        </section>

        <div className="dash-overview-head">
          <div><div className="dash-section-kicker">TỔNG QUAN</div><h2>Tiến độ của bạn</h2></div>
          <div className="dash-date"><FontAwesomeIcon icon={faCalendarDays} /> {date}</div>
        </div>
        {loading ? (
          <div className="dash-panel dash-state" role="status"><span className="dash-spinner" /> Đang tải dữ liệu học tập...</div>
        ) : error || !stats ? (
          <div className="dash-panel dash-state" role="alert"><FontAwesomeIcon icon={faCircleExclamation} className="dash-state-icon" /><h2>Không thể tải thống kê học tập.</h2><p>Vui lòng thử lại.</p><button className="dash-primary" onClick={loadDashboardData}><FontAwesomeIcon icon={faRotateRight} /> Thử lại</button></div>
        ) : (
          <>
            <div className="dash-stats dash-reveal">
              <StatCard icon={faClipboardList} title="Quiz đã hoàn thành" value={stats.completedQuizzes} subtitle={`${stats.totalAttempts} lượt làm · ${stats.totalQuizzes} quiz đã tạo`} tone="violet" />
              <StatCard icon={faStar} title="Điểm trung bình" value={stats.averageScore == null ? "—" : `${stats.averageScore}%`} subtitle="Các lượt làm quiz đã lưu" tone="yellow" />
              <StatCard icon={faFire} title="Chuỗi học tập" value={`${stats.studyStreak} ngày`} subtitle={`Kỷ lục: ${stats.longestStreak} ngày`} tone="pink" />
              <StatCard icon={faLayerGroup} title="Flashcards" value={stats.totalFlashcards} subtitle="Tổng số thẻ đã tạo" tone="mint" />
            </div>

            <div className="dash-insights dash-reveal">
              <ProgressChart data={stats.progress || []} />
              <Leaderboard data={stats.leaderboard || {}} />
            </div>

            <StudyStreakCalendar studyData={stats.studyData || []} />

            <section className="dash-panel dash-achievements dash-reveal">
              <div className="dash-panel-heading"><div><div className="dash-section-kicker">CỘT MỐC</div><h2>Thành tích & huy hiệu</h2><p>Những dấu mốc trên hành trình học của bạn.</p></div><span className="dash-count">{[stats.completedQuizzes >= 10, stats.longestStreak >= 7, stats.perfectScore].filter(Boolean).length}/3 đã mở</span></div>
              <div className="dash-badge-grid">
                <AchievementBadge icon={<FontAwesomeIcon icon={faTrophy} />} title="Quiz Master" description="Hoàn thành 10 quiz khác nhau" unlocked={stats.completedQuizzes >= 10} progress={Math.min(10, stats.completedQuizzes)} total={10} color="yellow" />
                <AchievementBadge icon={<FontAwesomeIcon icon={faFire} />} title="Streak Warrior" description="Làm quiz 7 ngày liên tục" unlocked={stats.longestStreak >= 7} progress={Math.min(7, stats.longestStreak)} total={7} color="red" />
                <AchievementBadge icon={<FontAwesomeIcon icon={faStar} />} title="Perfect Score" description="Đạt 100% trong một lượt làm quiz" unlocked={stats.perfectScore} progress={stats.perfectScore ? 1 : 0} total={1} color="blue" />
              </div>
            </section>
          </>
        )}

        <section className="dash-quick dash-reveal">
          <div className="dash-panel-heading"><div><div className="dash-section-kicker">BẮT ĐẦU NGAY</div><h2>Làm gì tiếp theo?</h2></div></div>
          <div className="dash-quick-grid">
            {actions.map(({to, title, description, icon, tone}) => <Link key={to} to={to} data-tone={tone} className="dash-action dash-panel"><span className="dash-icon"><FontAwesomeIcon icon={icon} /></span><div><strong>{title}</strong><p>{description}</p></div><FontAwesomeIcon className="dash-action-arrow" icon={faArrowRight} /></Link>)}
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}

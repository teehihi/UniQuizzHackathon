import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faTrophy } from "@fortawesome/free-solid-svg-icons";

export default function Leaderboard({ data = {} }) {
  const [timeRange, setTimeRange] = useState("week");
  const { rows: leaderboardData = [], currentUser = null } = data[timeRange] || {};
  return (
    <section className="dash-panel dash-leaderboard">
      <div className="dash-panel-heading"><div><div className="dash-section-kicker">CỘNG ĐỒNG</div><h2>Bảng xếp hạng</h2></div><span className="dash-icon dash-trophy"><FontAwesomeIcon icon={faTrophy} /></span></div>
      <div className="dash-rank-tabs" aria-label="Khoảng thời gian">
        {[["week","Tuần"],["month","Tháng"],["all","Tất cả"]].map(([range,label])=><button key={range} type="button" aria-pressed={timeRange===range} onClick={()=>setTimeRange(range)}>{label}</button>)}
      </div>
      <p className="dash-rank-note">Tổng điểm luyện tập tốt nhất của từng quiz; người học khác được ẩn danh.</p>
      <div className="dash-ranking-list">
        {!leaderboardData.length ? <div className="dash-rank-empty">Chưa có lượt làm quiz.</div> : leaderboardData.map((user,index)=>
          <div key={index} className={`dash-rank-row ${user.isCurrentUser ? "is-current" : ""}`} data-rank={user.rank}>
            <b className="dash-rank-position">{user.rank}</b>
            <span className="dash-rank-avatar">{user.name.charAt(0)}</span>
            <div className="dash-rank-name"><strong>{user.name} {user.isCurrentUser && <small>Bạn</small>}</strong><span>{user.quizzes} quiz khác nhau</span></div>
            <div className="dash-rank-points"><b>{user.score.toLocaleString()}</b><span>điểm</span></div>
          </div>)}
      </div>
      <div className="dash-your-rank"><span><b>Hạng của bạn</b><small>Hoàn thành quiz để cập nhật thứ hạng.</small></span><strong>{currentUser ? "#" + currentUser.rank : "—"}</strong></div>
    </section>
  );
}

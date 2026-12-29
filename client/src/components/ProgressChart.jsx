import { useState } from "react";
import { Link } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChartColumn, faArrowRight } from "@fortawesome/free-solid-svg-icons";

export default function ProgressChart({ data = [] }) {
  const [selected, setSelected] = useState(null);
  const total = data.reduce((sum, item) => sum + item.quizzes, 0);
  const scores = data.filter(item => item.score != null);
  const average = total ? Math.round(data.reduce((sum, item) => sum + (item.score || 0) * item.quizzes, 0) / total) : null;
  const best = scores.length ? Math.max(...scores.map(item => item.score)) : null;
  const detail = selected == null ? null : data[selected];

  return (
    <section className="dash-panel dash-progress">
      <div className="dash-panel-heading">
        <div><div className="dash-section-kicker">HOẠT ĐỘNG</div><h2>Điểm số 7 ngày qua</h2></div>
        <span className="dash-chart-legend"><i /> Điểm trung bình</span>
      </div>
      {total ? (
        <>
          <div className="dash-chart" aria-label="Biểu đồ điểm trung bình theo ngày">
            <div className="dash-chart-axis" aria-hidden="true">{[100,75,50,25,0].map(n => <span key={n}>{n}</span>)}</div>
            <div className="dash-chart-plot">
              <div className="dash-chart-lines" aria-hidden="true">{[100,75,50,25,0].map(n => <i key={n}/>)}</div>
              {data.map((item,index) => <button key={item.date || index} type="button" className="dash-chart-day" aria-label={`${item.day}: ${item.score == null ? "Chưa có điểm" : item.score + "%"}, ${item.quizzes} lượt làm`} aria-pressed={selected===index} onMouseEnter={()=>setSelected(index)} onFocus={()=>setSelected(index)} onClick={()=>setSelected(index)}>
                <span className="dash-chart-track"><span className={`dash-chart-bar ${item.score == null ? "dash-chart-missing" : ""}`} style={{height:item.score == null ? "0" : `max(4px, ${Math.min(100,Math.max(0,item.score))}%)`}}>{item.score != null && <b>{item.score}%</b>}</span></span><span className="dash-chart-label">{item.day}</span>
              </button>)}
            </div>
          </div>
          <div className="dash-chart-detail" aria-live="polite">{detail ? <><b>{detail.day}</b> · {detail.score == null ? "Chưa có điểm" : `${detail.score}% điểm trung bình`} · {detail.quizzes} lượt làm</> : "Chọn một ngày để xem chi tiết."}</div>
        </>
      ) : (
        <div className="dash-chart-empty">
          <span className="dash-empty-art"><FontAwesomeIcon icon={faChartColumn} /><i>✦</i></span>
          <div><h3>Chưa có điểm trong 7 ngày qua</h3><p>Hoàn thành quiz đầu tiên để thấy tiến độ của mình tại đây.</p><Link to="/myquizzes" className="dash-text-link">Luyện quiz ngay <FontAwesomeIcon icon={faArrowRight} /></Link></div>
        </div>
      )}
      <div className="dash-chart-summary">
        <div><b>{average == null ? "—" : average + "%"}</b><span>Trung bình</span></div>
        <div><b>{best == null ? "—" : best + "%"}</b><span>TB ngày cao nhất</span></div>
        <div><b>{total}</b><span>Lượt làm</span></div>
      </div>
    </section>
  );
}

import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCalendarDays } from "@fortawesome/free-solid-svg-icons";

const formatDate = (day, options) => new Date(day.date + "T00:00:00Z").toLocaleDateString("vi-VN", {...options, timeZone: "UTC"});
export default function StudyStreakCalendar({ studyData = [] }) {
  const [selectedDay, setSelectedDay] = useState(null);
  const weeks = [];
  for(let i=0; i<studyData.length; i+=7) weeks.push(studyData.slice(i,i+7));
  const activeDays = studyData.filter(day=>day.count>0).length;
  const totalAttempts = studyData.reduce((sum,day)=>sum+day.count,0);
  const label = selectedDay ? `${formatDate(selectedDay,{weekday:"long",day:"numeric",month:"numeric",year:"numeric"})} · ${selectedDay.count} lượt làm quiz` : activeDays ? "Chọn một ô để xem chi tiết." : "Chưa có lượt làm quiz trong 12 tuần qua.";
  return (
    <section className="dash-panel dash-streak dash-reveal">
      <div className="dash-panel-heading"><div><div className="dash-section-kicker">NHỊP HỌC</div><h2>Lịch học 12 tuần</h2><p>Mỗi ô là một ngày luyện tập.</p></div><span className="dash-count"><FontAwesomeIcon icon={faCalendarDays} /> {activeDays}/{studyData.length || 84} ngày hoạt động</span></div>
      <div className="dash-streak-content"><div className="dash-streak-scroll">
        <div className="dash-streak-grid">
          <div className="dash-weekdays">{weeks[0]?.map(day=><span key={day.date}>{formatDate(day,{weekday:"short"})}</span>)}</div>
          {weeks.map((week,index)=><div className="dash-week" key={index}>{week.map(day=><button type="button" key={day.date} data-level={day.level} aria-label={`${formatDate(day,{day:"numeric",month:"numeric",year:"numeric"})}: ${day.count} lượt làm quiz`} aria-pressed={selectedDay?.date===day.date} onMouseEnter={()=>setSelectedDay(day)} onFocus={()=>setSelectedDay(day)} onClick={()=>setSelectedDay(day)} />)}</div>)}
        </div>
      </div><aside className="dash-streak-summary"><span className="dash-section-kicker">12 TUẦN GẦN ĐÂY</span><strong>{totalAttempts}</strong><b>Lượt làm quiz</b><p>{activeDays ? `Bạn đã luyện tập trong ${activeDays} ngày.` : "Hoàn thành một quiz hôm nay để bắt đầu tô màu lịch học."}</p><div className="dash-streak-meter"><i style={{width: `${studyData.length ? activeDays/studyData.length*100 : 0}%`}}/></div><small>{activeDays} ngày có hoạt động</small></aside></div>
      <div className="dash-streak-bottom"><p aria-live="polite">{label}</p><div className="dash-calendar-legend"><span>Ít</span>{[0,1,2,3,4].map(level=><i key={level} data-level={level}/>)}<span>Nhiều</span></div></div>
    </section>
  );
}

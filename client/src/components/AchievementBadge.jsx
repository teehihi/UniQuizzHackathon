import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCheck, faLock, faChevronDown } from "@fortawesome/free-solid-svg-icons";

const tones = {yellow:"yellow",red:"pink",blue:"violet",green:"mint",purple:"violet"};
export default function AchievementBadge({icon,title,description,unlocked,progress=0,total=100,color="yellow"}) {
  const [showDetails,setShowDetails]=useState(false);
  const percent=Math.min(100,Math.max(0,Math.round(progress / total * 100)));
  return <button type="button" className="dash-badge" data-tone={tones[color]||"yellow"} aria-expanded={showDetails} onClick={()=>setShowDetails(!showDetails)}>
      <div className="dash-badge-top"><span className="dash-icon">{icon}</span><span className={`dash-badge-status ${unlocked ? "unlocked" : ""}`}><FontAwesomeIcon icon={unlocked ? faCheck : faLock}/> {unlocked ? "Đã mở" : "Chưa mở"}</span></div>
      <strong>{title}</strong><p>{description}</p>
      <div className="dash-badge-progress"><span>{unlocked ? "Hoàn thành" : `${progress}/${total}`}</span><span>{unlocked ? "100%" : percent+"%"}</span></div><div className="dash-badge-track"><i style={{width: (unlocked?100:percent)+"%"}}/></div>
      <div className="dash-badge-more">Chi tiết <FontAwesomeIcon icon={faChevronDown}/></div>
      {showDetails && <p className="dash-badge-detail">{unlocked ? "Chúc mừng! Bạn đã mở khóa thành tích này." : `Còn ${Math.max(0,total-progress)} mốc cần hoàn thành để mở khóa.`}</p>}
    </button>;
}

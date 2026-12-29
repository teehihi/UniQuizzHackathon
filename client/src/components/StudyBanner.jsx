import { Link } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowRight } from "@fortawesome/free-solid-svg-icons";

/** Compact page heading for the remaining learning areas. No data or behavior. */
export default function StudyBanner({ label, title, highlight, description, illustration="quiz", illustrationLabel, link, linkLabel }) {
  return <section className="study-banner" aria-label={title}>
    <div className="study-banner-copy"><span className="study-banner-kicker"><i/> UNIQUIZZ · {label}</span><h1>{title}{highlight && <> <em>{highlight}</em></>}</h1><p>{description}</p>{link && <Link className="study-banner-action" to={link}>{linkLabel}<FontAwesomeIcon icon={faArrowRight}/></Link>}</div>
    <div className="study-banner-art" aria-hidden="true"><span className="study-banner-orbit"/><div className="study-banner-ticket"><img src={`/landing/${illustration}.svg`} alt=""/><b>{illustrationLabel || (illustration==="flashcard"?"FLASHCARD":illustration==="mentor"?"MENTOR AI":"QUIZ")}</b></div><span className="study-banner-star">✦</span></div>
  </section>;
}

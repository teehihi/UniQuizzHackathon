import { Link } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faEnvelope, faLock, faUser, faEye, faEyeSlash, faArrowRight, faCheck } from "@fortawesome/free-solid-svg-icons";
import Header from "./Header";
import Footer from "./Footer";
import "../pages/Auth.css";

const fieldIcons = { email: faEnvelope, fullName: faUser, password: faLock, confirmPassword: faLock };

export default function AuthLayout({ variant, title, subtitle, children }) {
  const isRegister = variant === "register";
  return (
    <div className="min-h-screen uq-auth-page flex flex-col">
      <Header />
      <main className="auth-shell">
        <section className="auth-brand" aria-labelledby="auth-brand-title">
          <div className="auth-brand-copy">
            <span className="auth-eyebrow"><i/> UNIQUIZZ · PLAY TO LEARN</span>
            <h2 id="auth-brand-title">{isRegister ? <>Bắt đầu một cách <em>học thật vui.</em></> : <>Học hết mình.<br/><em>Chơi hết ý!</em></>}</h2>
            <p>{isRegister ? "Tạo quiz, ôn flashcard và khám phá cách học chủ động của riêng bạn." : "Quay lại không gian học tập của bạn, tiếp tục những bộ quiz đang chờ."}</p>
          </div>
          <div className="auth-art" aria-hidden="true">
            <div className="auth-art-base"/>
            <div className="auth-quiz-card"><div className="auth-card-header">QUIZ · KIẾN THỨC VUI <span>✓</span></div><b>Mỗi câu hỏi, một bước tiến.</b><span className="auth-answer-mark"><i/><i/><i/></span><div className="auth-fake-answer"><FontAwesomeIcon icon={faCheck}/> Sẵn sàng học!</div></div>
            <div className="auth-flash-card"><span>FLASHCARD</span><strong>A B C</strong><small>Ôn nhanh · nhớ lâu</small></div>
            <img src="/landing/mascot.svg" alt="" />
            <span className="auth-art-star">✦</span><span className="auth-art-star secondary">✧</span>
          </div>
          <div className="auth-brand-bottom"><span><FontAwesomeIcon icon={faCheck}/> Quiz AI</span><span><FontAwesomeIcon icon={faCheck}/> Flashcard</span><span><FontAwesomeIcon icon={faCheck}/> Mentor AI</span></div>
        </section>
        <section className="auth-form-panel" aria-labelledby="auth-title">
          <nav className="auth-tabs" aria-label="Tài khoản">
            <Link to="/login" aria-current={!isRegister ? "page" : undefined}>Đăng nhập</Link>
            <Link to="/register" aria-current={isRegister ? "page" : undefined}>Đăng ký</Link>
          </nav>
          <div className="auth-form-heading"><span className="auth-mini-label">{isRegister ? "THAM GIA UNIQUIZZ" : "CHÀO MỪNG TRỞ LẠI"}</span><h1 id="auth-title">{title}</h1><p>{subtitle}</p></div>
          {children}
        </section>
      </main>
      <Footer />
    </div>
  );
}

export function AuthField({ id, label, type="text", value, onChange, placeholder, autoComplete, error, required, visible, onToggle, children }) {
  const hasToggle = typeof onToggle === "function";
  return <div className="auth-field">
    <label htmlFor={id}>{label}</label>
    <div className="auth-input-wrap" data-invalid={Boolean(error)}>
      {fieldIcons[id] && <FontAwesomeIcon icon={fieldIcons[id]} className="auth-input-icon" />}
      <input id={id} name={id} type={hasToggle ? visible ? "text" : "password" : type} value={value} onChange={onChange} placeholder={placeholder} autoComplete={autoComplete} required={required} aria-invalid={Boolean(error)} aria-describedby={error ? id+"-error" : undefined} />
      {hasToggle && <button type="button" onClick={onToggle} className="auth-password-toggle" aria-label={`${visible ? "Ẩn" : "Hiện"} ${label.toLowerCase()}`} aria-pressed={visible}><FontAwesomeIcon icon={visible?faEyeSlash:faEye}/></button>}
    </div>
    {error && <p className="auth-field-error" id={id+"-error"}>{error}</p>}
    {children}
  </div>;
}
export function AuthSubmit({ isLoading, label, loadingLabel }) {
  return <button className="auth-submit" type="submit" disabled={isLoading}>{isLoading ? <><span className="auth-spinner" />{loadingLabel}</> : <>{label}<FontAwesomeIcon icon={faArrowRight} /></>}</button>;
}

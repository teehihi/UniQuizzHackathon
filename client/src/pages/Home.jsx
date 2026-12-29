import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import Header from "../components/Header.jsx";
import { isAuthenticated } from "../utils/auth.js";
import "./Home.css";

const modes = [
  { icon: "quiz", color: "pink", title: "Tạo quiz bằng AI", description: "Tải tài liệu, tạo câu hỏi và kiểm duyệt trước khi học.", to: "/create", action: "Tạo quiz" },
  { icon: "flashcard", color: "yellow", title: "Flashcard", description: "Ôn thuật ngữ, từ vựng và kiến thức bằng thẻ ghi nhớ.", to: "/flashcard-hub", action: "Học flashcard" },
  { icon: "battle", color: "mint", title: "Đấu trí trực tiếp", description: "Tạo phòng hoặc tham gia cùng bạn bè để so tài.", to: "/join-room", action: "Tham gia phòng" },
  { icon: "mentor", color: "sky", title: "Mentor AI", description: "Nghe bài giảng và đặt câu hỏi ngay khi chưa hiểu.", to: "/mentor", action: "Gặp Mentor" },
];

const quizOptions = ["Sao Kim", "Sao Hỏa", "Sao Thủy", "Trái Đất"];

function QuizIllustration() {
  const [selected, setSelected] = useState(null);
  const correct = selected === 2;
  return (
    <div className="stage" aria-label="Ví dụ quiz tương tác">
      <div className="shape" aria-hidden="true" />
      <div className="sticker">THỬ TÀI 15 GIÂY</div>
      <div className="quiz">
        <div className="quiz-head">
          <span>UNIQUIZZ · KIẾN THỨC VUI</span>
          <span className="pill">CÂU 3/10</span>
        </div>
        <div className="quiz-body">
          <div className="progress" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i} />)}</div>
          <h2>Hành tinh nào gần Mặt Trời nhất?</h2>
          <div className="answers" role="group" aria-label="Chọn đáp án cho câu hỏi minh họa">
            {quizOptions.map((option, i) => (
              <button
                key={option}
                type="button"
                className={`answer ${selected === i && correct ? "correct" : ""}`}
                data-selected={selected === i}
                aria-pressed={selected === i}
                onClick={() => setSelected(i)}
              >
                <b>{String.fromCharCode(65 + i)}</b>{option}{selected === i && correct ? " ✓" : ""}
              </button>
            ))}
          </div>
          <div className="feedback" data-correct={selected === null ? undefined : correct} aria-live="polite">
            {selected === null ? "Chọn một đáp án để thử ngay!" : correct ? "✓ Chính xác! Sao Thủy gần Mặt Trời nhất." : "Chưa đúng, thử một đáp án khác nhé."}
          </div>
        </div>
      </div>
      <img src="/landing/mascot.svg" className="mascot" alt="" aria-hidden="true" />
      <div className="flash" aria-label="Ví dụ flashcard">
        <small>▱ FLASHCARD</small>
        <strong>Mitochondria?</strong>
        <span>Nhà máy năng lượng của tế bào.</span>
        <div className="mt-2 pt-1 border-t border-[#1f2551] text-[11px] font-bold">↻ &nbsp;Ghi nhớ kiến thức</div>
      </div>
      <span className="spark" aria-hidden="true">✳</span>
      <div className="label">Bản minh họa trải nghiệm</div>
    </div>
  );
}

export default function Home() {
  const [isLoggedIn, setIsLoggedIn] = useState(() => isAuthenticated());
  useEffect(() => {
    const update = () => setIsLoggedIn(isAuthenticated());
    window.addEventListener("storage", update);
    window.addEventListener("userUpdate", update);
    return () => {
      window.removeEventListener("storage", update);
      window.removeEventListener("userUpdate", update);
    };
  }, []);

  return (
    <div className="uq-landing">
      <Header landing />
      <main>
        <section className="hero" aria-labelledby="landing-heading">
          <div className="hero-inner">
            <div className="hero-copy">
              <div className="eyebrow"><span className="flag">PLAY TO LEARN</span> NỀN TẢNG HỌC TẬP TƯƠNG TÁC</div>
              <h1 id="landing-heading">Học hết mình.<br /><span className="highlight">Chơi hết ý!</span></h1>
              <p>Biến bài giảng thành thử thách, so tài với bạn bè, ôn bằng flashcard và hỏi Mentor AI. Một cách học vui hơn, chủ động hơn.</p>
              <div className="hero-actions">
                <Link to="/create" className="button">Tạo quiz của bạn</Link>
                <Link to="/join-room" className="button join">Vào phòng chơi</Link>
              </div>
              <div className="helper"><span aria-hidden="true">✦</span> Từ tài liệu, video hoặc ý tưởng của bạn</div>
            </div>
            <QuizIllustration />
          </div>
        </section>
        <div className="ribbon" aria-label="Các chế độ học">
          <strong>Một nền tảng, bốn cách học</strong><span className="circle" aria-hidden="true" /><span>QUIZ</span><i className="circle" aria-hidden="true" /><span>FLASHCARD</span><i className="circle" aria-hidden="true" /><span>ĐẤU TRÍ</span><i className="circle" aria-hidden="true" /><span>MENTOR AI</span>
        </div>
        <section className="lower" id="modes" aria-labelledby="learning-modes-heading">
          <div className="section-head">
            <h2 id="learning-modes-heading">Hôm nay học kiểu gì?</h2>
            <p>Chọn cách học của bạn, từ ôn một mình đến thử thách cả nhóm.</p>
          </div>
          <div className="cards">
            {modes.map((mode) => (
              <article className="card" key={mode.icon}>
                <div className={`visual ${mode.color}`}><img src={`/landing/${mode.icon}.svg`} alt="" /></div>
                <div className="card-body">
                  <h3>{mode.title}</h3><p>{mode.description}</p>
                  <Link to={mode.to} className="go">{mode.action}</Link>
                </div>
              </article>
            ))}
          </div>
        </section>
        <section className="learning-flow" aria-labelledby="learning-flow-heading">
          <h2 id="learning-flow-heading">Bắt đầu đơn giản, học theo cách của bạn.</h2>
          <div className="learning-grid">
            <div className="learning-step"><span className="step-num">1</span><div><h3>Chọn nội dung</h3><p>Tải PDF, DOCX, PPTX, nhập văn bản, đường dẫn hoặc video YouTube khi tạo quiz.</p></div></div>
            <div className="learning-step"><span className="step-num">2</span><div><h3>Tạo và kiểm duyệt</h3><p>Để AI tạo câu hỏi, kiểm tra đáp án hoặc tự soạn bộ quiz theo ý bạn.</p></div></div>
            <div className="learning-step"><span className="step-num">3</span><div><h3>Học và luyện tập</h3><p>Làm quiz, xem kết quả, khám phá thêm flashcard và học cùng Mentor AI.</p></div></div>
          </div>
        </section>
        <section className="landing-faq" aria-labelledby="faq-heading">
          <h2 id="faq-heading">Câu hỏi thường gặp</h2>
          <details><summary>UniQuizz hỗ trợ các nguồn nào khi tạo quiz?</summary><p>File PDF, DOCX, PPTX (tối đa 10 MB), URL, YouTube, văn bản hoặc tự soạn thủ công.</p></details>
          <details><summary>Tôi có thể chỉnh sửa câu hỏi sau khi tạo không?</summary><p>Có. Bạn có thể kiểm duyệt câu hỏi và đáp án trước khi lưu, sau đó chỉnh sửa quiz trong danh sách của mình.</p></details>
          <details><summary>Tôi có thể chơi cùng bạn bè không?</summary><p>Có. Hãy tạo phòng từ một bộ quiz hoặc nhập mã phòng để tham gia.</p></details>
          <details><summary>Dữ liệu học tập của tôi được xử lý như thế nào?</summary><p> Xem <Link to="/privacy" className="underline">chính sách bảo mật</Link> để biết thêm về dữ liệu tài khoản và tài liệu.</p></details>
        </section>
      </main>
      <footer className="landing-footer">
        <div><strong>UniQuizz × Đom Đóm 71</strong><span>© {new Date().getFullYear()} UniQuizz · Học nhanh, nhớ lâu.</span></div>
        <nav aria-label="Liên kết cuối trang">
          <Link to={isLoggedIn ? "/dashboard" : "/register"}>{isLoggedIn ? "Dashboard" : "Bắt đầu miễn phí"}</Link>
          <Link to="/myquizzes">Quiz của tôi</Link>
          <Link to="/terms">Điều khoản</Link>
          <Link to="/privacy">Bảo mật</Link>
          <a href="mailto:teeforwork21@gmail.com">Liên hệ</a>
        </nav>
      </footer>
    </div>
  );
}

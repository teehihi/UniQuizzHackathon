import { Link } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import Header from "../components/Header.jsx";
import FAQItem from "../components/FAQItem.jsx";
import Footer from "../components/Footer.jsx";
import { motion, useReducedMotion } from "framer-motion";
import "./Home.css";

const modes = [
  { icon: "quiz", color: "pink", title: "Tạo quiz bằng AI", description: "Tải tài liệu, tạo câu hỏi và kiểm duyệt trước khi học.", to: "/create", action: "Tạo quiz" },
  { icon: "flashcard", color: "yellow", title: "Flashcard", description: "Ôn thuật ngữ, từ vựng và kiến thức bằng thẻ ghi nhớ.", to: "/flashcard-hub", action: "Học flashcard" },
  { icon: "battle", color: "mint", title: "Đấu trí trực tiếp", description: "Tạo phòng hoặc tham gia cùng bạn bè để so tài.", to: "/join-room", action: "Tham gia phòng" },
  { icon: "mentor", color: "sky", title: "Mentor AI", description: "Nghe bài giảng và đặt câu hỏi ngay khi chưa hiểu.", to: "/mentor", action: "Gặp Mentor" },
];

const demoQuestions = [
  {
    question: "Hành tinh nào gần Mặt Trời nhất?",
    options: ["Sao Kim", "Sao Hỏa", "Sao Thủy", "Trái Đất"],
    answer: 2,
    explanation: "Sao Thủy là hành tinh gần Mặt Trời nhất.",
  },
  {
    question: "Cơ sở dữ liệu quan hệ thường được truy vấn bằng ngôn ngữ nào?",
    options: ["HTML", "SQL", "CSS", "JSON"],
    answer: 1,
    explanation: "SQL được dùng để truy vấn và quản lý dữ liệu quan hệ.",
  },
  {
    question: "Trong tiếng Anh, “curious” có nghĩa là gì?",
    options: ["Tò mò", "Bình tĩnh", "Mệt mỏi", "Vui vẻ"],
    answer: 0,
    explanation: "Curious nghĩa là tò mò, ham tìm hiểu.",
  },
];

function QuizIllustration() {
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selected, setSelected] = useState(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const question = demoQuestions[questionIndex];
  const correct = selected === question.answer;

  const choose = (index) => {
    if (selected !== null) return;
    setSelected(index);
    if (index === question.answer) setScore((value) => value + 1);
  };

  const next = () => {
    if (questionIndex === demoQuestions.length - 1) {
      setFinished(true);
      return;
    }
    setQuestionIndex((value) => value + 1);
    setSelected(null);
  };

  const replay = () => {
    setQuestionIndex(0);
    setSelected(null);
    setScore(0);
    setFinished(false);
  };

  return (
    <div className="stage" aria-label="Thử mini quiz tương tác">
      <div className="shape" aria-hidden="true" />
      <div className="sticker"><span className="demo-live-dot" /> MINI QUIZ · CHƠI THỬ NGAY</div>
      <div className="quiz">
        <div className="quiz-head">
          <span>UNIQUIZZ · KIẾN THỨC VUI</span>
          <span className="pill">{finished ? "KẾT QUẢ" : `CÂU ${questionIndex + 1}/${demoQuestions.length}`}</span>
        </div>
        <div className="quiz-body">
          <div className="demo-progress" aria-label={`Câu ${questionIndex + 1} trên ${demoQuestions.length}`}>{demoQuestions.map((_, i) => <i key={i} className={i <= questionIndex ? "active" : ""} />)}</div>
          {finished ? (
            <div className="demo-result" aria-live="polite">
              <span className="demo-medal" aria-hidden="true">★</span>
              <h2>{score === demoQuestions.length ? "Quá tuyệt vời!" : "Bạn đã hoàn thành!"}</h2>
              <div className="demo-result-score">{score}/{demoQuestions.length}</div>
              <p>Câu trả lời đúng · Sẵn sàng tự tạo quiz của bạn?</p>
              <button type="button" className="demo-next" onClick={replay}>Chơi lại ↻</button>
            </div>
          ) : (
            <div className="demo-question" key={questionIndex}>
              <h2>{question.question}</h2>
              <div className="answers" role="group" aria-label="Chọn đáp án mini quiz">
                {question.options.map((option, i) => (
                  <button
                    key={option}
                    type="button"
                    className={`answer ${selected !== null && i === question.answer ? "correct" : ""}`}
                    data-selected={selected === i}
                    aria-pressed={selected === i}
                    aria-disabled={selected !== null}
                    onClick={() => choose(i)}
                  >
                    <b>{String.fromCharCode(65 + i)}</b>{option}{selected !== null && i === question.answer ? " ✓" : ""}
                  </button>
                ))}
              </div>
              <div className="demo-bottom-row">
                <div className="feedback" data-correct={selected === null ? undefined : correct} aria-live="polite">
                  {selected === null ? "Chọn một đáp án để thử ngay!" : correct ? `✓ Chính xác! ${question.explanation}` : `Chưa đúng. ${question.explanation}`}
                </div>
                {selected !== null && <button type="button" className="demo-next" onClick={next}>{questionIndex === demoQuestions.length - 1 ? "Kết quả" : "Câu tiếp"}</button>}
              </div>
            </div>
          )}
        </div>
      </div>
      <img src="/landing/mascot.svg" className="mascot" alt="" aria-hidden="true" />
      <button type="button" className="flash" onClick={() => setFlipped((value) => !value)} aria-pressed={flipped} aria-label={flipped ? "Lật về mặt câu hỏi flashcard" : "Lật thẻ flashcard để xem đáp án"}>
        <small>▱ FLASHCARD · {flipped ? "BACK" : "FRONT"}</small>
        <strong key={String(flipped)} className="flash-word">{flipped ? "Ty thể" : "Mitochondria?"}</strong>
        <span>{flipped ? "Nhà máy năng lượng của tế bào." : "Bạn nhớ thuật ngữ này không?"}</span>
        <div className="mt-2 pt-1 border-t border-[#1f2551] text-[11px] font-bold">↻ &nbsp;Lật thẻ</div>
      </button>
      <span className="spark" aria-hidden="true">✳</span>
      <div className="label">Demo tương tác · không ảnh hưởng kết quả học</div>
    </div>
  );
}

const legacyFaqs = [
  { question: "UniQuizz có miễn phí không?", answer: "UniQuizz hỗ trợ sinh viên học tập và tạo quiz miễn phí." },
  { question: "File của tôi có được bảo mật không?", answer: "Bạn có thể xem chính sách bảo mật để biết cách dữ liệu tài khoản và tài liệu được xử lý, bao gồm việc lưu tài liệu khi bật Lưu vào RAG." },
  { question: "UniQuizz tạo câu hỏi bằng cách nào?", answer: "Hệ thống AI phân tích tài liệu và tạo câu hỏi theo dạng bạn chọn." },
  { question: "Tôi có thể chỉnh sửa câu hỏi sau khi tạo không?", answer: "Hoàn toàn được. Bạn có thể kiểm duyệt và tùy chỉnh câu hỏi, đáp án trước khi lưu hoặc chỉnh sửa quiz đã có." },
  { question: "UniQuizz hỗ trợ định dạng nào?", answer: "Hỗ trợ PDF, DOCX, PPTX, văn bản, URL và YouTube khi tạo quiz." },
  { question: "Có giới hạn dung lượng file không?", answer: "Hệ thống hiện cho phép tối đa 10MB khi tải tài liệu tạo quiz." },
];
const legacyFade = { hidden: { opacity: 0, y: 26 }, visible: { opacity: 1, y: 0, transition: { duration: 0.5 } } };

function LegacyBottom() {
  const reduceMotion = useReducedMotion();
  return (
    <div className="uq-legacy-bottom bg-white dark:bg-gray-900">
      <motion.section className="px-8 pt-10 pb-10 relative z-10 bg-white dark:bg-gray-900"
        variants={legacyFade} initial={reduceMotion ? false : "hidden"} whileInView="visible" viewport={{ once: true, amount: 0.2 }}>
        <div className="max-w-6xl mx-auto">
          <h2 className="text-2xl font-bold text-center text-gray-800 dark:text-gray-100">Câu hỏi thường gặp</h2>
          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-y-8 gap-x-12">
            {legacyFaqs.map((faq) => <FAQItem key={faq.question} {...faq} />)}
          </div>
        </div>
      </motion.section>
      <Footer />
    </div>
  );
}

export default function Home() {
  const landingRef = useRef(null);
  useEffect(() => {
    if (!landingRef.current || !("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.dataset.revealed = "true";
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.15 });
    landingRef.current.querySelectorAll("[data-reveal]").forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, []);


  return (
    <>
    <div className="uq-landing" ref={landingRef}>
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
          <div className="section-head" data-reveal>
            <h2 id="learning-modes-heading">Hôm nay học kiểu gì?</h2>
            <p>Chọn cách học của bạn, từ ôn một mình đến thử thách cả nhóm.</p>
          </div>
          <div className="cards">
            {modes.map((mode) => (
              <article className="card" key={mode.icon} data-reveal>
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
          <div className="section-head" data-reveal><h2 id="learning-flow-heading">Tự học hay cùng bạn bè?</h2><p>Mỗi ngày một cách học khác nhau. Bạn là người chọn nhịp độ.</p></div>
          <div className="path-grid">
            <article className="study-path" data-reveal>
              <div className="path-copy">
                <span className="path-kicker">01 · TỰ HỌC</span><h3>Từ bài giảng<br />đến bộ quiz.</h3>
                <p>Đưa tài liệu vào, tạo câu hỏi bằng AI, kiểm duyệt đáp án và luyện tập ngay.</p>
                <Link to="/create" className="path-cta">Tạo quiz mới <span aria-hidden="true">→</span></Link>
              </div>
              <div className="path-illustration" aria-hidden="true">
                <div className="source-ticket"><span>▤</span><div><b>Bài giảng của bạn</b><small>PDF · DOCX · PPTX</small></div></div>
                <div className="path-arrow">↓</div>
                <div className="source-ticket output-ticket"><span>✓</span><div><b>Quiz sẵn sàng</b><small>Kiểm tra và bắt đầu học</small></div></div>
              </div>
            </article>
            <article className="battle-path" data-reveal>
              <div className="path-copy">
                <span className="path-kicker">02 · SO TÀI</span><h3>Rủ hội bạn<br />vào trận!</h3>
                <p>Tạo phòng, gửi mã cho bạn bè, trả lời theo thời gian thực và xem bảng xếp hạng.</p>
                <Link to="/join-room" className="path-cta">Vào phòng đấu <span aria-hidden="true">→</span></Link>
              </div>
              <div className="path-illustration" aria-hidden="true">
                <div className="path-room"><small>MÃ PHÒNG MINH HỌA</small><strong>7 1 8 2</strong><div className="path-avatars"><span>T</span><span>K</span><span>L</span><span>+</span></div><b>Chờ người chơi</b></div>
              </div>
            </article>
          </div>
        </section>
      </main>
    </div>
    <LegacyBottom />
    </>
  );
}

import { Link } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import Header from "../components/Header.jsx";
import FAQItem from "../components/FAQItem.jsx";
import FeedbackCard from "../components/FeedbackCard.jsx";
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

const feedbackData = [
  {
    quote: "Quả thật là cứu tinh mùa thi! Chỉ mất 3 phút upload file slide 70 trang, AI đã trả về bộ quiz hoàn chỉnh.",
    name: "Nguyễn Ngọc Tuấn",
    role: "Sinh viên năm 3, ĐH HUTECH",
    avatarInitial: "P",
    bgColor: "bg-green-100",
  },
  {
    quote: "Giao diện Tết quá ấm áp! UniQuizz giúp mình giảm bớt áp lực ôn thi nhờ sự tập trung cao độ.",
    name: "Lê Kim Nghĩa",
    role: "Sinh viên năm 4, FTU",
    avatarInitial: "N",
    bgColor: "bg-yellow-100",
  },
  {
    quote: "Mentor AI quá đỉnh! Giải thích kiến thức siêu chi tiết. Cảm giác như có gia sư 1 kèm 1.",
    name: "Lê Quốc Khánh",
    role: "Sinh viên năm 2, UEH",
    avatarInitial: "T",
    bgColor: "bg-blue-100",
  },
  {
    quote: "Tuyệt vời cho Flash Card! AI tự động tách và tạo thẻ từ tài liệu rất thông minh.",
    name: "Trần Hoàng Văn",
    role: "Sinh viên năm cuối, HUB",
    avatarInitial: "L",
    bgColor: "bg-red-100",
  },
  {
    quote: "Cơ chế tạo quiz rất thông minh, không mắc lỗi dịch thuật. Công cụ tốt nhất tôi từng dùng.",
    name: "Công Trường",
    role: "Sinh viên IT, HCMUTE",
    avatarInitial: "H",
    bgColor: "bg-purple-100",
  },
];
function LegacyTestimonials() {
  const [startIndex, setStartIndex] = useState(0);
  const testimonialRef = useRef(null);
  const reduceMotion = useReducedMotion();
  const nextSlide = () => setStartIndex((previous) => (previous + 1) % feedbackData.length);
  const prevSlide = () => setStartIndex((previous) => (previous - 1 + feedbackData.length) % feedbackData.length);
  useEffect(() => {
    if (reduceMotion) return undefined;
    let timer;
    const stop = () => { window.clearInterval(timer); timer = undefined; };
    const start = () => {
      if (timer === undefined && !document.hidden) {
        timer = window.setInterval(() => setStartIndex(previous => (previous + 1) % feedbackData.length), 6000);
      }
    };
    let visible = true;
    const sync = () => { if (visible && !document.hidden) start(); else stop(); };
    let observer;
    if ("IntersectionObserver" in window && testimonialRef.current) {
      visible = false;
      observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
      observer.observe(testimonialRef.current);
    } else sync();
    document.addEventListener("visibilitychange", sync);
    return () => { stop(); observer?.disconnect(); document.removeEventListener("visibilitychange", sync); };
  }, [reduceMotion]);
  const visibleCards = [0, 1, 2].map((offset) => feedbackData[(startIndex + offset) % feedbackData.length]);
  return (
    <div className="legacy-testimonials" ref={testimonialRef}>
      {/* ⭐ TESTIMONIALS - Reviews từ người dùng ⭐ */}
      <motion.section
        className="py-24 relative z-10 overflow-hidden"
        variants={legacyFade}
        initial={reduceMotion ? false : "hidden"}
        whileInView="visible"
        viewport={{ once: true, amount: 0.2 }}
        custom={6}
      >
        {/* Background linear */}
        <div className="absolute inset-0 bg-linear-to-b from-gray-50 via-red-50/30 to-orange-50/30 dark:from-gray-900 dark:via-red-950/20 dark:to-orange-950/20"></div>
        {/* Decorative Elements */}
        <div className="absolute top-10 left-10 w-20 h-20 bg-red-200 dark:bg-red-800 rounded-full opacity-20 blur-2xl"></div>
        <div className="absolute bottom-10 right-10 w-32 h-32 bg-orange-200 dark:bg-orange-800 rounded-full opacity-20 blur-2xl"></div>
        <div className="max-w-6xl mx-auto px-4 text-center relative z-10">
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            whileInView={{ y: 0, opacity: 1 }}
            viewport={{ once: true }}
            className="mb-16"
          >
            <h3 className="text-4xl md:text-5xl font-extrabold text-gray-800 dark:text-gray-100 mb-4">
              Khách Hàng Nói Gì Về UniQuizz?
            </h3>
            <p className="text-gray-600 dark:text-gray-400 text-lg max-w-2xl mx-auto">
              Những chia sẻ về trải nghiệm học tập cùng UniQuizz.
            </p>
          </motion.div>
          <div className="relative max-w-5xl mx-auto px-4">
            {/* Navigation Buttons */}
            <button
              onClick={prevSlide}
              className="absolute left-0 top-1/2 -mt-6 z-20 p-4 rounded-full bg-white dark:bg-gray-800 shadow-2xl text-red-600 dark:text-red-400 
              border border-red-100 dark:border-red-900 md:-ml-12
              transform transition-all duration-300 ease-out 
              hover:bg-red-50 dark:hover:bg-gray-700 hover:scale-110 hover:shadow-xl"
              aria-label="Previous testimonial"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 19l-7-7 7-7"
                />
              </svg>
            </button>
            {/* Testimonial Cards */}
            <motion.div
              key={startIndex}
              initial={{ x: 100, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -100, opacity: 0 }}
              transition={{ duration: 0.6, ease: "easeOut" }}
              className="grid grid-cols-1 md:grid-cols-3 gap-6"
            >
              {visibleCards.map((card, index) => (
                <motion.div
                  key={index}
                  initial={{ y: 20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: index * 0.1 }}
                >
                  <FeedbackCard {...card} />
                </motion.div>
              ))}
            </motion.div>
            <button
              onClick={nextSlide}
              className="absolute right-0 top-1/2 -mt-6 z-20 p-4 rounded-full bg-white dark:bg-gray-800 shadow-2xl text-red-600 dark:text-red-400 
              border border-red-100 dark:border-red-900 md:-mr-12
              transform transition-all duration-300 ease-out 
              hover:bg-red-50 dark:hover:bg-gray-700 hover:scale-110 hover:shadow-xl"
              aria-label="Next testimonial"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 5l7 7-7 7"
                />
              </svg>
            </button>
          </div>
          {/* Pagination Dots */}
          <div className="flex justify-center mt-12 space-x-3">
            {feedbackData.map((_, i) => (
              <button
                key={i}
                onClick={() => setStartIndex(i)}
                className={`h-3 rounded-full transition-all duration-300 ease-out hover:scale-125 cursor-pointer
                ${i === startIndex
                    ? "bg-linear-to-r from-red-600 to-orange-600 dark:from-red-500 dark:to-orange-500 w-8 shadow-lg"
                    : "bg-gray-300 dark:bg-gray-600 w-3 hover:bg-gray-400 dark:hover:bg-gray-500"
                  }`}
                aria-label={`Chuyển đến feedback ${i + 1}`}
              ></button>
            ))}
          </div>
        </div>
      </motion.section>

    </div>
  );
}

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
      <LegacyTestimonials />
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

import { Link } from "react-router-dom";
import Header from "../components/Header.jsx";
import Footer from "../components/Footer.jsx";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowRight, faFile, faLayerGroup, faBookOpen } from "@fortawesome/free-solid-svg-icons";
import "./FlashcardHubPage.css";

export default function FlashcardHubPage() {
  return (
    <div className="min-h-screen uq-flash-hub flex flex-col">
      <Header />
      <main className="flash-hub-shell grow">
        <section className="flash-hub-hero" aria-labelledby="flash-title">
          <div><span className="flash-hub-kicker"><i/> UNIQUIZZ · FLASHCARD STUDIO</span><h1 id="flash-title">Học nhanh, <em>nhớ thật lâu.</em></h1><p>Biến kiến thức và từ vựng thành những chiếc thẻ nhỏ. Chọn cách học phù hợp với bạn hôm nay.</p></div>
          <div className="flash-hub-art" aria-hidden="true"><span className="flash-hero-orbit"/><div className="flash-hero-ticket"><span>FLASHCARD</span><b>Học mỗi ngày</b><small>Front ↔ Back</small></div><img src="/landing/mascot.svg" alt=""/><i>✦</i></div>
        </section>
        <div className="flash-hub-heading"><div><span>CHỌN CÁCH HỌC</span><h2>Bạn muốn học gì hôm nay?</h2></div><Link to="/my-flashcards" className="flash-library-link"><FontAwesomeIcon icon={faLayerGroup}/> Flashcard của tôi <FontAwesomeIcon icon={faArrowRight}/></Link></div>
        <div className="flash-hub-grid">
          <Link to="/create-flashcard" className="flash-path flash-knowledge">
            <div className="flash-path-art">
              <span className="flash-path-label"><FontAwesomeIcon icon={faFile}/> TỪ TÀI LIỆU</span>
              <div className="flash-doc"><span>DOCX</span><i/><i/><i/></div><span className="flash-art-arrow">→</span>
              <div className="flash-sample-card"><span>FRONT / BACK</span><img src="/landing/flashcard.svg" alt=""/></div><span className="flash-path-spark">✦</span>
            </div>
            <div className="flash-path-body"><h3>Hệ thống kiến thức</h3><p>Tải tài liệu DOCX để AI tự động tạo bộ flashcard với các cặp câu hỏi – đáp án chi tiết.</p><div className="flash-path-cta">Tải file & tạo flashcard <FontAwesomeIcon icon={faArrowRight}/></div></div>
          </Link>
          <Link to="/vocabulary" className="flash-path flash-vocab">
            <div className="flash-path-art">
              <span className="flash-path-label"><FontAwesomeIcon icon={faBookOpen}/> TỪ KHÓA & CHỦ ĐỀ</span>
              <div className="flash-word-card back"><span>NGHĨA</span><b>Tò mò</b><small>Muốn tìm hiểu thêm</small></div><div className="flash-word-card front"><span>TỪ VỰNG</span><b>Curious</b><small>↻ Lật thẻ để ôn</small></div><span className="flash-path-spark">✧</span>
            </div>
            <div className="flash-path-body"><h3>Học từ vựng</h3><p>Duyệt các bộ chủ đề có sẵn hoặc tạo danh sách từ vựng và định nghĩa nhanh bằng AI.</p><div className="flash-path-cta">Tạo flashcard theo từ khóa <FontAwesomeIcon icon={faArrowRight}/></div></div>
          </Link>
        </div>
        <div className="flash-hub-tip"><span>✦</span><p><strong>Học bằng cách tự nhớ trước khi lật thẻ.</strong> Thử trả lời trong đầu rồi kiểm tra mặt sau để ghi nhớ chủ động hơn.</p></div>
      </main>
      <Footer />
    </div>
  );
}

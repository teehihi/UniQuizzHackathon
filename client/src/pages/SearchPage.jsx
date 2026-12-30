import { useState, useEffect } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faMagnifyingGlass, faArrowRight, faBookOpen, faClipboardList, faLayerGroup, faUser, faCalendarDays, faCircleExclamation } from "@fortawesome/free-solid-svg-icons";
import "./SearchPage.css";
import Header from "../components/Header.jsx";
import Footer from "../components/Footer.jsx";
import SEOHead from "../components/SEOHead";

function SearchPage() {
  const location = useLocation();
  return <SearchView key={location.key} />;
}

function SearchView() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = (searchParams.get('q') || '').trim();
  const course = searchParams.get('courseCode') || '';
  const type = ['quiz', 'flashcard'].includes(searchParams.get('type')) ? searchParams.get('type') : 'all';
  const [searchQuery, setSearchQuery] = useState(query);
  const [courseCodeFilter, setCourseCodeFilter] = useState(course);
  const [searchType, setSearchType] = useState(type);
  const [results, setResults] = useState([]);
  const [isLoading, setIsLoading] = useState(!!query);
  const hasSearched = Boolean(query);
  const [searchError, setSearchError] = useState(false);

  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    let active = true;
    const params = new URLSearchParams({ q: query });
    if (course) params.set('courseCode', course);
    const endpoint = { all: 'all', quiz: 'quizzes', flashcard: 'flashcards' }[type];
    const base = import.meta.env.VITE_API_URL || 'http://localhost:5002';
    fetch(base + '/api/search/' + endpoint + '?' + params, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Search request failed');
        return response.json();
      })
      .then(data => {
        if (!data.success || !Array.isArray(data.data)) throw new Error('Invalid search results');
        if (active) setResults(data.data);
      })
      .catch(() => { if (active) setSearchError(true); })
      .finally(() => {
        clearTimeout(timeout);
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timeout);
    };
  }, [query, type, course]);

  const submitQuery = (query) => {
    if (!query.trim()) return;
    const params = new URLSearchParams({ q: query, type: searchType });
    if (courseCodeFilter) params.append('courseCode', courseCodeFilter);
    setSearchParams(params);
  };
  const handleSearch = (e) => {
    e.preventDefault();
    submitQuery(searchQuery);
  };

  return (
    <div className="min-h-screen uq-search-page flex flex-col">
      <SEOHead title="Tìm kiếm Quiz & Flashcard" description="Tìm kiếm quiz và flashcard công khai từ cộng đồng UniQuizz" />
      <Header />
      <main className="search-shell grow">
        <section className="search-hero">
          <div className="search-copy"><span className="search-kicker"><i/> KHÁM PHÁ CÙNG UNIQUIZZ</span><h1>Tìm kiếm kiến thức.<br/><em>Học theo cách của bạn.</em></h1><p>Khám phá quiz và flashcard công khai từ cộng đồng học tập.</p></div>
          <div className="search-hero-art" aria-hidden="true"><div className="search-art-bg"/><div className="search-art-tile quiz"><img src="/landing/quiz.svg" alt=""/><b>QUIZ</b></div><div className="search-art-tile flash"><img src="/landing/flashcard.svg" alt=""/><b>FLASHCARD</b></div><span className="search-art-lens"><FontAwesomeIcon icon={faMagnifyingGlass}/></span><span className="search-art-star">✦</span></div>
        </section>
        <form onSubmit={handleSearch} className="search-form">
          <label className="search-label" htmlFor="search-query">Bạn muốn học gì hôm nay?</label>
          <div className="search-query-row"><div className="search-query-input"><FontAwesomeIcon icon={faMagnifyingGlass}/><input id="search-query" type="text" value={searchQuery} onChange={(e)=>setSearchQuery(e.target.value)} placeholder="Nhập từ khóa, tên quiz hoặc flashcard..." /></div>
            <button className="search-submit" type="submit" disabled={!searchQuery.trim()||isLoading}>{isLoading ? <><span className="search-spinner"/> Đang tìm...</> : <>Tìm kiếm <FontAwesomeIcon icon={faArrowRight}/></>}</button></div>
          <div className="search-filters"><div><label htmlFor="search-type">Loại nội dung</label><select id="search-type" value={searchType} onChange={(e)=>setSearchType(e.target.value)}><option value="all">Tất cả</option><option value="quiz">Chỉ Quiz</option><option value="flashcard">Chỉ Flashcard</option></select></div>
            <div><label htmlFor="course-code">Mã học phần <span>(tùy chọn)</span></label><input id="course-code" type="text" value={courseCodeFilter} onChange={(e)=>setCourseCodeFilter(e.target.value)} placeholder="VD: IT3080, MATH101..." /></div>
          </div>
        </form>
        <section className="search-results" aria-live="polite" aria-busy={isLoading}>
          {isLoading ? <div className="search-state" role="status"><span className="search-state-icon"><span className="search-spinner"/></span><h2>Đang tìm kiếm...</h2><p>Đợi một chút nhé, UniQuizz đang tìm nội dung phù hợp.</p></div> :
           searchError ? <div className="search-state" role="alert"><span className="search-state-icon"><FontAwesomeIcon icon={faCircleExclamation}/></span><h2>Chưa tải được kết quả</h2><p>Kiểm tra kết nối rồi thử tìm lại.</p><button className="search-retry" type="button" onClick={()=>submitQuery(searchQuery)}>Thử lại</button></div> :
           hasSearched && results.length===0 ? <div className="search-state"><span className="search-state-icon"><FontAwesomeIcon icon={faMagnifyingGlass}/></span><h2>Không tìm thấy kết quả</h2><p>Thử từ khóa khác hoặc bỏ bớt bộ lọc để khám phá thêm nội dung.</p></div> :
           results.length>0 ? <>
            <div className="search-results-head"><div><div className="search-section-label">KẾT QUẢ TÌM KIẾM</div><h2>{searchParams.get('q') ? <>Kết quả cho “{searchParams.get('q')}”</> : "Nội dung phù hợp"}</h2></div><span className="search-result-count">{results.length} kết quả</span></div>
            <div className="search-grid">{results.map((item)=>{
              const quiz=(item.type || type)==='quiz';
              const date=item.createdAt && !Number.isNaN(new Date(item.createdAt).getTime()) ? new Date(item.createdAt).toLocaleDateString('vi-VN') : null;
              return <Link key={item._id} to={quiz ? `/quiz/${item._id}` : `/flashcard/${item._id}`} className="search-result-card" data-kind={quiz?"quiz":"flashcard"}>
                <div className="search-card-top"><div className="search-card-kind"><FontAwesomeIcon icon={quiz?faClipboardList:faLayerGroup}/> {quiz?"Quiz":"Flashcard"}</div><img src={quiz?"/landing/quiz.svg":"/landing/flashcard.svg"} alt=""/>{item.courseCode && <span className="search-course-chip">{item.courseCode}</span>}</div>
                <div className="search-card-body"><h3>{item.title}</h3><p className="search-author"><FontAwesomeIcon icon={faUser}/><span>{item.userId?.fullName || "Ẩn danh"}</span></p><div className="search-card-meta"><span><FontAwesomeIcon icon={faBookOpen}/> {quiz?`${item.questionCount ?? item.questions?.length ?? 0} câu hỏi`:`${item.cardCount ?? item.flashcards?.length ?? 0} thẻ`}</span>{date && <span><FontAwesomeIcon icon={faCalendarDays}/> {date}</span>}</div></div>
                <div className="search-card-link">Xem ngay <FontAwesomeIcon icon={faArrowRight}/></div>
              </Link>
            })}</div></> :
           <div className="search-state search-start"><span className="search-state-icon"><FontAwesomeIcon icon={faBookOpen}/></span><div><h2>Bắt đầu khám phá</h2><p>Nhập từ khóa hoặc thử một chủ đề để tìm bộ quiz, flashcard phù hợp.</p><div className="search-suggestions">{["Tiếng Anh","Toán học","Cơ sở dữ liệu"].map(query=><button key={query} type="button" onClick={()=>{setSearchQuery(query);submitQuery(query)}}><FontAwesomeIcon icon={faMagnifyingGlass}/> {query}</button>)}</div></div></div>}
        </section>
      </main>
      <Footer />
    </div>
  );
}
export default SearchPage;

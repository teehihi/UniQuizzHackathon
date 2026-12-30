import { useState, useEffect, useRef, useId } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import axios from 'axios';
import Header from '../components/Header';
import Footer from '../components/Footer';
import FallingBlossoms from '../components/FallingBlossoms';
import './CreateRoom.css';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTrash, faSignInAlt, faUsers, faClock, faGamepad, faTrophy, faTimes, faBolt, faSliders, faCheck, faArrowRight, faBookOpen, faUserPlus, faChevronDown, faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5002';


const normalizeQuizSearch = value => String(value ?? '').toLocaleLowerCase('vi')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');

function QuizDropdown({ quizzes, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(-1);
  const root = useRef(null);
  const trigger = useRef(null);
  const search = useRef(null);
  const list = useRef(null);
  const listId = useId();
  const chosen = quizzes.find(quiz => quiz._id === value);
  const visible = quizzes.filter(quiz => normalizeQuizSearch(
    `${quiz.title} ${quiz.courseCode || ''}`
  ).includes(normalizeQuizSearch(query.trim())));

  const close = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) trigger.current?.focus();
  };
  const show = () => {
    setQuery('');
    setActive(Math.max(0, quizzes.findIndex(quiz => quiz._id === value)));
    setOpen(true);
  };
  const select = quiz => {
    onChange(quiz._id);
    close(true);
  };
  useEffect(() => {
    if (!open) return;
    const outside = event => {
      if (!root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    // Don't summon the software keyboard just for opening the menu on a phone.
    if (window.matchMedia('(pointer:fine)').matches) search.current?.focus();
  }, [open]);
  useEffect(() => {
    const menu = list.current;
    const option = menu?.children[active];
    if (!open || !menu || !option) return;
    const bounds = menu.getBoundingClientRect();
    const item = option.getBoundingClientRect();
    if (item.top < bounds.top) menu.scrollTop -= bounds.top - item.top;
    else if (item.bottom > bounds.bottom) menu.scrollTop += item.bottom - bounds.bottom;
  }, [open, active, query]);

  const handleKeys = event => {
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      close(true);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) { show(); return; }
      setActive(index => visible.length ? Math.max(0, Math.min(visible.length - 1,
        index + (event.key === 'ArrowDown' ? 1 : -1))) : -1);
      search.current?.focus();
    } else if (open && event.key === 'Enter' && event.target === search.current && visible[active]) {
      event.preventDefault();
      select(visible[active]);
    }
  };

  return (
    <div ref={root} className="room-quiz-dropdown" data-open={open} onKeyDown={handleKeys}
      onBlur={event => { if (event.relatedTarget && !root.current?.contains(event.relatedTarget)) close(); }}>
      <button ref={trigger} type="button" id="room-quiz" className="room-select-trigger"
        aria-expanded={open} aria-controls={open ? listId : undefined} aria-haspopup="listbox"
        disabled={!quizzes.length} onClick={() => open ? close() : show()}>
        <span className="room-select-icon"><FontAwesomeIcon icon={faBookOpen} /></span>
        <span className="room-select-copy">
          <strong>{chosen?.title || 'Chọn bộ câu hỏi'}</strong>
          <small>{chosen ? `${chosen.questions?.length || 0} câu hỏi${chosen.courseCode ? ' · ' + chosen.courseCode : ''}` : `${quizzes.length} bộ quiz của bạn`}</small>
        </span>
        <FontAwesomeIcon icon={faChevronDown} className="room-select-chevron" />
      </button>
      {open && (
        <div className="room-quiz-menu">
          <div className="room-quiz-search">
            <FontAwesomeIcon icon={faMagnifyingGlass} />
            <input ref={search} type="text" role="combobox" aria-label="Tìm bộ câu hỏi"
              aria-expanded="true" aria-controls={listId} aria-autocomplete="list"
              aria-activedescendant={visible[active] ? `${listId}-${active}` : undefined}
              placeholder="Tìm tên quiz hoặc mã môn..." value={query}
              onChange={event => { setQuery(event.target.value); setActive(0); }} />
            {query && <button type="button" aria-label="Xóa tìm kiếm" onClick={() => { setQuery(''); setActive(0); search.current?.focus(); }}><FontAwesomeIcon icon={faTimes} /></button>}
          </div>
          <div className="room-quiz-menu-label">BỘ CÂU HỎI CỦA BẠN <span>{visible.length}</span></div>
          <div ref={list} role="listbox" id={listId} aria-label="Bộ câu hỏi" className="room-quiz-options">
            {visible.map((quiz, index) => (
              <div key={quiz._id} role="option" aria-selected={quiz._id === value} id={`${listId}-${index}`}
                className="room-quiz-option" data-active={index === active}
                onMouseEnter={() => setActive(index)} onMouseDown={event => event.preventDefault()}
                onClick={() => select(quiz)}>
                <span className="room-quiz-option-icon"><FontAwesomeIcon icon={faBookOpen} /></span>
                <span className="room-select-copy"><strong>{quiz.title}</strong><small>{quiz.questions?.length || 0} câu hỏi{quiz.courseCode ? ' · ' + quiz.courseCode : ''}</small></span>
                {quiz._id === value && <span className="room-quiz-option-check"><FontAwesomeIcon icon={faCheck} /></span>}
              </div>
            ))}
          </div>
          {!visible.length && <div className="room-quiz-no-results" role="status">Không tìm thấy bộ câu hỏi phù hợp.</div>}
        </div>
      )}
    </div>
  );
}

export default function CreateRoom() {
  const navigate = useNavigate();
  const [quizzes, setQuizzes] = useState([]);
  const [myRooms, setMyRooms] = useState([]);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [roomToDelete, setRoomToDelete] = useState(null);
  const [showLeaderboardModal, setShowLeaderboardModal] = useState(false);
  const [selectedLeaderboard, setSelectedLeaderboard] = useState(null);
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedQuiz, setSelectedQuiz] = useState('');
  const [mode, setMode] = useState('auto');
  const [settings, setSettings] = useState({
    timePerQuestion: 30,
    showLeaderboardEvery: 5,
    allowLateJoin: true
  });

  useEffect(() => {
    loadQuizzes();
    loadMyRooms();
  }, []);

  const loadQuizzes = async () => {
    try {
      const token = localStorage.getItem('token');
      if (!token) {
        toast.error('Vui lòng đăng nhập');
        navigate('/login');
        return;
      }

      const response = await axios.get(`${API_URL}/api/decks`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      setQuizzes(response.data);
    } catch (error) {
      toast.error('Lỗi khi tải danh sách quiz');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const loadMyRooms = async () => {
    try {
      const token = localStorage.getItem('token');
      if (!token) return;
      const response = await axios.get(`${API_URL}/api/rooms/my/rooms`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setMyRooms(response.data);
    } catch (error) {
      console.error('Error loading rooms:', error);
    }
  };

  const handleDeleteRoom = (room) => {
    setRoomToDelete(room);
    setShowDeleteModal(true);
  };

  const confirmDeleteRoom = async () => {
    if (!roomToDelete) return;
    try {
      const token = localStorage.getItem('token');
      await axios.delete(`${API_URL}/api/rooms/${roomToDelete.roomCode}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      toast.success('Đã xóa phòng');
      loadMyRooms(); // Reload list
      setShowDeleteModal(false);
      setRoomToDelete(null);
    } catch (error) {
      toast.error('Lỗi khi xóa phòng: ' + (error.response?.data?.message || error.message));
    }
  };

  const handleJoinExistingRoom = (roomCode) => {
    const user = JSON.parse(localStorage.getItem('user'));
    const displayName = user?.fullName || user?.email || 'Host';
    navigate(`/room/${roomCode}`, {
      state: { displayName, isCreator: true }
    });
  };

  const handleViewLeaderboard = async (roomCode) => {
    try {
      setLoadingLeaderboard(true);
      setShowLeaderboardModal(true);
      setSelectedLeaderboard(null);
      const res = await axios.get(`${API_URL}/api/rooms/${roomCode}/leaderboard`);
      setSelectedLeaderboard(res.data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Chưa có bảng xếp hạng cho phòng này hoặc đã hết hạn 15 ngày');
      setShowLeaderboardModal(false);
    } finally {
      setLoadingLeaderboard(false);
    }
  };

  const handleCreateRoom = async () => {
    if (!selectedQuiz) {
      toast.error('Vui lòng chọn quiz');
      return;
    }

    try {
      const token = localStorage.getItem('token');
      const user = JSON.parse(localStorage.getItem('user'));
      const displayName = user?.fullName || user?.email || 'Host';

      const { initSocket } = await import('../utils/socket');

      const socket = initSocket(token);

      // Đợi socket connect
      if (!socket.connected) {
        await new Promise((resolve) => {
          socket.once('connect', resolve);
        });
      }

      // Leave tất cả rooms cũ trước khi tạo mới
      socket.emit('leave-all-rooms');

      console.log('[Create Room] Sending mode:', mode, 'settings:', settings);

      socket.emit('create-room', {
        quizId: selectedQuiz,
        mode,
        settings
      }, (response) => {
        if (response.error) {
          toast.error(response.error);
          return;
        }

        console.log('[Create Room] Room created:', response.roomCode, 'Mode:', response.room?.mode);
        toast.success(`Phòng đã được tạo: ${response.roomCode}`);
        // Navigate với state để truyền displayName và flag isCreator
        navigate(`/room/${response.roomCode}`, {
          state: {
            displayName,
            isCreator: true // Flag để biết đây là người tạo phòng
          }
        });
      });
    } catch (error) {
      toast.error('Lỗi khi tạo phòng: ' + error.message);
      console.error('Create room error:', error);
    }
  };

  const chosenQuiz = quizzes.find(quiz => quiz._id === selectedQuiz);
  const validNumber = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
  const validSettings = validNumber(settings.timePerQuestion, 10, 120) &&
    validNumber(settings.showLeaderboardEvery, 1, 20);
  const setNumber = (key, value) => setSettings(prev => ({ ...prev, [key]: value === '' ? '' : Number(value) }));
  const clampNumber = (key, min, max, fallback) => setSettings(prev => ({
    ...prev, [key]: prev[key] === '' || !Number.isFinite(prev[key])
      ? fallback : Math.min(max, Math.max(min, Math.round(prev[key])))
  }));
  const statusLabel = { waiting: 'Đang chờ', playing: 'Đang chơi', paused: 'Tạm dừng', finished: 'Kết thúc' };

  return (
    <div className="uq-study-screen">
      <FallingBlossoms ambient />
      <div className="min-h-screen uq-create-room">
        <Header />
        <main className="room-shell">
          <section className="room-hero">
            <div className="room-hero-copy">
              <span className="room-kicker"><i /> UNIQUIZZ · MULTIPLAYER</span>
              <h1>Tạo phòng <em>thi đấu</em></h1>
              <p>Biến kiến thức thành một cuộc thi. Chọn bộ câu hỏi, điều chỉnh luật chơi và mời bạn bè vào phòng.</p>
              <div className="room-hero-tags"><span><FontAwesomeIcon icon={faUsers} /> Chơi cùng bạn bè</span><span><FontAwesomeIcon icon={faTrophy} /> Xếp hạng trực tiếp</span></div>
            </div>
            <div className="room-hero-art" aria-hidden="true">
              <div className="room-art-shape" />
              <div className="room-art-ticket"><img src="/landing/battle.svg" alt="" /><b>QUIZ BATTLE</b></div>
              <img className="room-art-mascot" src="/landing/mascot.svg" alt="" />
              <span className="room-art-star">✦</span>
            </div>
          </section>

          {loading ? (
            <div className="room-loading" role="status"><span className="room-spinner" /> Đang tải danh sách quiz…</div>
          ) : (
            <div className="room-config-grid">
              <section className="room-panel room-setup">
                <div className="room-section-heading"><span className="room-section-number">01</span><div><h2>Chọn bộ câu hỏi</h2><p>Chọn nội dung sẽ dùng trong cuộc thi.</p></div></div>
                <label htmlFor="room-quiz" className="room-label">Chọn Quiz</label>
                <QuizDropdown quizzes={quizzes} value={selectedQuiz} onChange={setSelectedQuiz} />
                {chosenQuiz && <div className="room-selected-note"><FontAwesomeIcon icon={faCheck} /><span>{chosenQuiz.questions?.length || 0} câu hỏi {chosenQuiz.courseCode ? '· ' + chosenQuiz.courseCode : ''} đã chọn</span></div>}
                {quizzes.length === 0 && <div className="room-empty-quiz">Bạn chưa có bộ quiz. <button type="button" onClick={() => navigate('/create')}>Tạo quiz mới <FontAwesomeIcon icon={faArrowRight} /></button></div>}

                <div className="room-divider" />
                <div className="room-section-heading"><span className="room-section-number">02</span><div><h2>Chế độ thi đấu</h2><p>Chọn nhịp độ phù hợp với buổi học.</p></div></div>
                <div className="room-mode-grid" role="radiogroup" aria-label="Chế độ thi đấu">
                  <label className="room-mode" data-selected={mode === 'auto'}>
                    <input type="radio" name="room-mode" value="auto" checked={mode === 'auto'} onChange={e => setMode(e.target.value)} />
                    <span className="room-mode-icon" data-tone="mint"><FontAwesomeIcon icon={faBolt} /></span>
                    <span className="room-mode-copy"><strong>Tự động</strong><small>Tự chuyển câu khi hết giờ hoặc mọi người đã trả lời.</small></span>
                    <span className="room-mode-check" aria-hidden="true"><FontAwesomeIcon icon={faCheck} /></span>
                  </label>
                  <label className="room-mode" data-selected={mode === 'manual'}>
                    <input type="radio" name="room-mode" value="manual" checked={mode === 'manual'} onChange={e => setMode(e.target.value)} />
                    <span className="room-mode-icon" data-tone="pink"><FontAwesomeIcon icon={faSliders} /></span>
                    <span className="room-mode-copy"><strong>Thủ công</strong><small>Host điều khiển chuyển câu và bảng xếp hạng.</small></span>
                    <span className="room-mode-check" aria-hidden="true"><FontAwesomeIcon icon={faCheck} /></span>
                  </label>
                </div>

                <div className="room-divider" />
                <div className="room-section-heading"><span className="room-section-number">03</span><div><h2>Luật chơi</h2><p>Tùy chỉnh thời gian và cách người chơi tham gia.</p></div></div>
                <div className="room-setting-grid">
                  <div className="room-setting">
                    <label htmlFor="room-seconds" className="room-label"><FontAwesomeIcon icon={faClock} /> Thời gian mỗi câu (giây)</label>
                    <div className="room-number-row"><input id="room-seconds" type="number" min="10" max="120" step="1" value={settings.timePerQuestion} onChange={e => setNumber('timePerQuestion', e.target.value)} onBlur={() => clampNumber('timePerQuestion', 10, 120, 30)} /><span>10–120 giây</span></div>
                    <div className="room-presets">{[15, 30, 60].map(n => <button type="button" key={n} aria-pressed={settings.timePerQuestion === n} onClick={() => setNumber('timePerQuestion', n)}>{n}s</button>)}</div>
                  </div>
                  {mode === 'auto' && <div className="room-setting">
                    <label htmlFor="room-rank-every" className="room-label"><FontAwesomeIcon icon={faTrophy} /> Hiện bảng xếp hạng sau mỗi (câu)</label>
                    <div className="room-number-row"><input id="room-rank-every" type="number" min="1" max="20" step="1" value={settings.showLeaderboardEvery} onChange={e => setNumber('showLeaderboardEvery', e.target.value)} onBlur={() => clampNumber('showLeaderboardEvery', 1, 20, 5)} /><span>1–20 câu</span></div>
                    <div className="room-presets">{[1, 5, 10].map(n => <button type="button" key={n} aria-pressed={settings.showLeaderboardEvery === n} onClick={() => setNumber('showLeaderboardEvery', n)}>{n} câu</button>)}</div>
                  </div>}
                </div>
                <label className="room-late-join">
                  <span className="room-late-icon"><FontAwesomeIcon icon={faUserPlus} /></span>
                  <span className="room-late-copy"><strong>Cho phép tham gia muộn</strong><small>Người chơi có thể vào phòng sau khi trò chơi bắt đầu.</small></span>
                  <span className="room-switch"><input type="checkbox" checked={settings.allowLateJoin} onChange={e => setSettings(prev => ({ ...prev, allowLateJoin: e.target.checked }))} /><i aria-hidden="true" /></span>
                </label>
              </section>

              <aside className="room-panel room-summary">
                <div className="room-summary-heading"><span className="room-summary-icon"><FontAwesomeIcon icon={faGamepad} /></span><div><h2>Sẵn sàng thi đấu?</h2><p>Thông tin phòng bạn sắp tạo.</p></div></div>
                <div className="room-ticket">
                  <div className="room-ticket-top"><span><i /> PHÒNG THI ĐẤU</span><FontAwesomeIcon icon={faTrophy} /></div>
                  <div className="room-ticket-body"><span>BỘ CÂU HỎI</span><strong>{chosenQuiz?.title || 'Chưa chọn quiz'}</strong><p>{chosenQuiz ? (chosenQuiz.questions?.length || 0) + ' câu hỏi' : 'Chọn quiz để bắt đầu'}</p></div>
                  <div className="room-ticket-bottom"><div><small>MÃ PHÒNG</small><b>••••••</b></div><span>Mã sẽ có sau khi tạo</span></div>
                </div>
                <dl className="room-summary-details">
                  <div><dt>Chế độ</dt><dd>{mode === 'auto' ? 'Tự động' : 'Thủ công'}</dd></div>
                  <div><dt>Thời gian mỗi câu</dt><dd>{settings.timePerQuestion || '—'} giây</dd></div>
                  {mode === 'auto' && <div><dt>Bảng xếp hạng</dt><dd>Mỗi {settings.showLeaderboardEvery || '—'} câu</dd></div>}
                  <div><dt>Tham gia muộn</dt><dd data-enabled={settings.allowLateJoin}>{settings.allowLateJoin ? 'Cho phép' : 'Không cho phép'}</dd></div>
                </dl>
                <div className="room-summary-actions">
                  {!validSettings && <p className="room-invalid" role="alert">Kiểm tra lại thời gian và số câu.</p>}
                  <button className="room-primary" onClick={handleCreateRoom} disabled={!chosenQuiz || !validSettings}>Tạo phòng <FontAwesomeIcon icon={faArrowRight} /></button>
                  <button type="button" className="room-secondary" onClick={() => navigate('/myquizzes')}>Hủy</button>
                </div>
                <div className="room-tip"><FontAwesomeIcon icon={faUsers} /><p>Sau khi tạo phòng, chia sẻ mã cho bạn bè. Người chơi có thể tham gia bằng tên hiển thị.</p></div>
              </aside>
            </div>
          )}

          {!loading && <section className="room-library">
            <div className="room-library-heading"><div><span className="room-overline">QUẢN LÝ THI ĐẤU</span><h2>Phòng của bạn <span>{myRooms.length}</span></h2><p>Vào lại phòng cũ hoặc xem bảng xếp hạng đã lưu.</p></div></div>
            {myRooms.length === 0 ? <div className="room-library-empty"><span><FontAwesomeIcon icon={faGamepad} /></span><div><h3>Chưa có phòng nào</h3><p>Phòng thi đấu của bạn sẽ xuất hiện ở đây.</p></div></div> : (
              <div className="room-library-grid">
                {myRooms.map(room => (
                  <article key={room._id} className="room-card">
                    <div className="room-card-cover" data-status={room.status}>
                      <span className="room-card-icon"><FontAwesomeIcon icon={faGamepad} /></span>
                      <span className="room-status" data-status={room.status}><i />{statusLabel[room.status] || room.status}</span>
                      <span className="room-card-code">{room.roomCode}</span>
                    </div>
                    <div className="room-card-body">
                      <h3 title={room.quizId?.title}>{room.quizId?.title || 'Quiz không xác định'}</h3>
                      <div className="room-card-meta"><span><FontAwesomeIcon icon={faUsers} /> {room.participants?.length || 0} người</span><span><FontAwesomeIcon icon={faClock} /> {new Date(room.createdAt).toLocaleDateString('vi-VN')}</span></div>
                      <div className="room-card-actions">
                        <button onClick={() => handleJoinExistingRoom(room.roomCode)} className="room-card-join"><FontAwesomeIcon icon={faSignInAlt} /> Vào lại</button>
                        <button onClick={() => handleViewLeaderboard(room.roomCode)} className="room-card-rank" title="Xem Bảng xếp hạng (lưu 15 ngày)"><FontAwesomeIcon icon={faTrophy} /> BXH</button>
                        <button onClick={() => handleDeleteRoom(room)} className="room-card-delete" title="Xóa phòng" aria-label="Xóa phòng"><FontAwesomeIcon icon={faTrash} /></button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>}
        </main>
        <Footer />

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="room-dialog-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div role="dialog" aria-modal="true" aria-label="Xác nhận xóa phòng" className="room-dialog bg-white dark:bg-gray-800 rounded-2xl shadow-2xl max-w-md w-full p-6 border border-gray-200 dark:border-gray-700">
            <div className="text-center">
              <div className="mx-auto flex items-center justify-center h-16 w-16 rounded-full bg-red-100 dark:bg-red-900/30 mb-4">
                <FontAwesomeIcon icon={faTrash} className="h-8 w-8 text-red-600" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">
                Xác nhận xóa phòng?
              </h3>
              <p className="text-gray-500 dark:text-gray-400 mb-6">
                Bạn có chắc chắn muốn xóa phòng <span className="font-mono font-bold text-blue-600 bg-blue-50 dark:bg-blue-900/30 px-2 py-0.5 rounded text-sm">{roomToDelete?.roomCode}</span> không?
                <br />
                <span className="text-sm text-red-500 mt-2 block font-semibold">⚠️ Thao tác này không thể hoàn tác.</span>
              </p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowDeleteModal(false)}
                className="flex-1 px-4 py-3 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-xl hover:bg-gray-200 dark:hover:bg-gray-600 font-bold transition-colors"
              >
                Hủy bỏ
              </button>
              <button
                onClick={confirmDeleteRoom}
                className="flex-1 px-4 py-3 bg-red-600 text-white rounded-xl hover:bg-red-700 font-bold shadow-lg shadow-red-500/30 transition-all hover:scale-[1.02]"
              >
                Xóa ngay
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 🏆 Leaderboard Modal (Lưu trữ 15 ngày) */}
      {showLeaderboardModal && (
        <div className="room-dialog-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div role="dialog" aria-modal="true" aria-label="Bảng xếp hạng" className="room-dialog bg-white dark:bg-gray-800 rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-gray-200 dark:border-gray-700 max-h-[85vh] flex flex-col">
            <div className="flex justify-between items-center pb-4 border-b border-gray-100 dark:border-gray-700">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center text-amber-600">
                  <FontAwesomeIcon icon={faTrophy} className="text-xl" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                    Bảng xếp hạng phòng: <span className="font-mono text-blue-600 dark:text-blue-400">{selectedLeaderboard?.roomCode}</span>
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {selectedLeaderboard?.quizTitle || 'Quiz'} • ⏱️ Lưu trữ 15 ngày
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowLeaderboardModal(false)}
                aria-label="Đóng bảng xếp hạng" className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-2 rounded-lg"
              >
                <FontAwesomeIcon icon={faTimes} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-2">
              {loadingLeaderboard ? (
                <div className="text-center py-10 text-gray-400">Đang tải bảng xếp hạng...</div>
              ) : selectedLeaderboard?.rankings?.length > 0 ? (
                selectedLeaderboard.rankings.map((player, idx) => {
                  const rank = player.rank || idx + 1;
                  return (
                    <div
                      key={idx}
                      className={`flex items-center justify-between p-3 rounded-xl border transition-colors ${
                        rank === 1
                          ? 'bg-amber-50/80 border-amber-300 dark:bg-amber-950/20 dark:border-amber-700'
                          : rank === 2
                          ? 'bg-slate-50 border-slate-200 dark:bg-slate-800/40 dark:border-slate-700'
                          : rank === 3
                          ? 'bg-orange-50/60 border-orange-200 dark:bg-orange-950/20 dark:border-orange-800'
                          : 'bg-white dark:bg-gray-800 border-gray-100 dark:border-gray-700'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                            rank === 1
                              ? 'bg-amber-400 text-amber-950 shadow-sm'
                              : rank === 2
                              ? 'bg-slate-300 text-slate-800'
                              : rank === 3
                              ? 'bg-amber-700 text-white'
                              : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
                          }`}
                        >
                          {rank}
                        </span>
                        <div>
                          <p className="font-semibold text-sm text-gray-900 dark:text-white">
                            {player.displayName}
                          </p>
                          {player.totalAnswers > 0 && (
                            <p className="text-xs text-gray-400">
                              Đúng {player.correctAnswers}/{player.totalAnswers} câu
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="font-bold text-amber-600 dark:text-amber-400 text-base">
                          {player.score?.toLocaleString() || 0}
                        </span>
                        <span className="text-xs text-gray-400 block">điểm</span>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="text-center py-10 text-gray-400">Chưa có ai thi đấu trong phòng này</div>
              )}
            </div>

            <div className="pt-3 border-t border-gray-100 dark:border-gray-700 flex justify-end">
              <button
                onClick={() => setShowLeaderboardModal(false)}
                className="px-5 py-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-xl hover:bg-gray-200 dark:hover:bg-gray-600 font-semibold text-sm transition-colors"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}

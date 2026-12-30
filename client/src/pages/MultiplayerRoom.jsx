import { useState, useEffect, useRef, useCallback, useEffectEvent } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { initSocket, getSocket } from '../utils/socket';
import { soundManager } from '../utils/sounds';
import HostGameHUD from '../components/HostGameHUD';
import Header from '../components/Header';
import { getAuthToken } from '../utils/auth';
import ConfirmModal from '../components/ConfirmModal';
import ShareRoomModal from '../components/ShareRoomModal';
import FallingBlossoms from '../components/FallingBlossoms';
import StageBackground from '../components/StageBackground'; // Removed unused import
import RoomCodeBanner from '../components/RoomCodeBanner';
import ParticipantAvatar from '../components/ParticipantAvatar';
import CountdownOverlay from '../components/CountdownOverlay';
import MemeIntermission from '../components/MemeIntermission';
import PlayerResultSummary from '../components/PlayerResultSummary';
import HostLeaderboard from '../components/HostLeaderboard';
import CharacterCustomizerModal from '../components/CharacterCustomizerModal';
import CharacterAvatar from '../components/CharacterAvatar';
import { toast } from 'react-toastify';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'; // Đã sửa import FontAwesomeIcon
import {
  faVolumeHigh,
  faVolumeMute,
  faRightFromBracket,
  faTrash,
  faTrophy,
  faCopy,
  faPlay,
  faUsers,
  faCheckCircle,
  faTimesCircle,
  faLightbulb,
  faUserEdit
} from '@fortawesome/free-solid-svg-icons';

export default function MultiplayerRoom() {
  const { roomCode } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const [room, setRoom] = useState(null);
  const [quiz, setQuiz] = useState(null);
  const [isHost, setIsHost] = useState(false);
  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState(null);
  const [hasAnswered, setHasAnswered] = useState(false);
  const [timeLeft, setTimeLeft] = useState(30);
  const [leaderboard, setLeaderboard] = useState([]);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [gameStatus, setGameStatus] = useState('waiting'); // waiting, playing, finished
  const [participants, setParticipants] = useState([]);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [isMuted, setIsMuted] = useState(soundManager.getMuted());
  const [answerResult, setAnswerResult] = useState(null); // { isCorrect, points, correctAnswer }
  const [showCorrectAnswer, setShowCorrectAnswer] = useState(false); // Hiển thị đáp án đúng
  const [nextQuestionProgress, setNextQuestionProgress] = useState(0); // Progress bar 0-100
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showCountdown, setShowCountdown] = useState(false);
  const [showMeme, setShowMeme] = useState(false);

  // Character Customization State
  const [showCustomizer, setShowCustomizer] = useState(false);
  const [myCharacterConfig, setMyCharacterConfig] = useState(() => {
    const saved = localStorage.getItem('myCharacterConfig');
    return saved ? JSON.parse(saved) : { skin: 0, face: 0, hair: 0, shirts: 0, pants: 0, shoes: 0 };
  });

  const socketRef = useRef(null);
  const answerTimeRef = useRef(0);
  const sequenceRef = useRef(0);
  const intervalBoardRef = useRef(null);
  const syncRef = useRef(null);
  const readOutfit = useEffectEvent(() => myCharacterConfig);
  const [playerName, setPlayerName] = useState('');
  const handleCountdownComplete = useCallback(() => {
    setShowCountdown(false);
    soundManager.startMusic();
    syncRef.current?.();
  }, []);

  useEffect(() => {
    const token = getAuthToken();
    let user = null;
    try {
      user = JSON.parse(localStorage.getItem('user'));
    } catch {
      // Ignore an incomplete previous login. Guests still have a display name.
    }
    const displayName = location.state?.displayName || (token && (user?.fullName || user?.email));
    if (!displayName && !token) {
      navigate(`/join-room?code=${roomCode}`, { replace: true });
      return;
    }

    const socket = initSocket(token);
    socketRef.current = socket;
    const key = `uq-room:${roomCode}:${location.key}`;
    let resumeToken = sessionStorage.getItem(key);
    let active = true;
    let host = false;
    let phase = 'waiting';
    let index = -1;
    let revision = 0;
    let timer, revealTimer, progressTimer;

    function clearQuestion() {
      sequenceRef.current++;
      clearInterval(timer);
      clearInterval(progressTimer);
      clearTimeout(revealTimer);
      clearTimeout(intervalBoardRef.current);
      setNextQuestionProgress(0);
      setShowCorrectAnswer(false);
      setShowLeaderboard(false);
      setShowMeme(false);
      setSelectedAnswer(null);
      setAnswerResult(null);
      setHasAnswered(false);
      setAnsweredCount(0);
    }

    function reveal() {
      if (host || phase !== 'playing') return;
      clearInterval(timer);
      clearInterval(progressTimer);
      setShowCorrectAnswer(true);
      const started = Date.now();
      progressTimer = setInterval(() => {
        const percent = Math.min(100, (Date.now() - started) / 30);
        setNextQuestionProgress(percent);
        if (percent === 100) clearInterval(progressTimer);
      }, 50);
    }

    function startTimer(seconds, elapsed) {
      answerTimeRef.current = Date.now() - elapsed;
      let previous;
      const tick = () => {
        const left = Math.max(0, Math.ceil(seconds - (Date.now() - answerTimeRef.current) / 1000));
        if (left === previous) return;
        previous = left;
        setTimeLeft(left);
        if (left > 0 && left <= 5) soundManager.play('tick');
        if (left === 0) {
          clearInterval(timer);
          if (host) return;
          setHasAnswered(true);
          reveal();
          // An unanswered player only receives the correct choice after expiry.
          const current = index;
          socket.emit('get-room-data', { roomCode }, data => {
            if (active && current === index && data?.room?.currentQuestionIndex === current) {
              setCurrentQuestion(data.quiz.questions[current]);
            }
          });
        }
      };
      timer = setInterval(tick, 200);
      tick();
    }

    function restore(data) {
      if (!data?.room || !data.quiz) {
        toast.error(data?.error || 'Dữ liệu phòng không hợp lệ');
        navigate(`/join-room?code=${roomCode}`, { replace: true });
        return;
      }
      const next = data.room;
      const changed = index !== next.currentQuestionIndex || phase !== next.status;
      clearQuestion();
      phase = next.status;
      index = next.currentQuestionIndex;
      host = !!data.isHost;
      setIsHost(host);
      setRoom(next);
      setQuiz(data.quiz);
      setGameStatus(phase);
      setParticipants(next.participants);
      setCurrentQuestionIndex(index);
      setAnsweredCount(data.answeredCount || 0);
      if (data.leaderboard) setLeaderboard(data.leaderboard);
      setShowCountdown(false);
      setPlayerName(next.participants.find(p => p.socketId === socket.id)?.displayName || displayName);
      if (phase !== 'playing') return;
      setCurrentQuestion(data.quiz.questions[index]);
      setSelectedAnswer(data.choice?.answer ?? null);
      setAnswerResult(data.choice || null);
      setHasAnswered(!!data.choice);
      if (changed && !host && index > 0 && index % 3 === 0) setShowMeme(true);
      startTimer(next.settings.timePerQuestion, data.elapsed || 0);
      if (data.choice && data.totalParticipants === data.answeredCount) reveal();
    }

    function sync() {
      const id = ++revision;
      socket.timeout(10000).emit('get-room-data', { roomCode }, (err, data) => {
        if (!active || id !== revision) return;
        if (err) return toast.error('Chưa tải được câu hỏi. Vui lòng kiểm tra kết nối.');
        restore(data);
      });
    }
    syncRef.current = sync;

    // Socket IDs change on reconnect. Rejoin for every connection and read the
    // authoritative score, answer and remaining time, including any missed events.
    function joinRoom() {
      const id = ++revision;
      socket.timeout(12000).emit('join-room', {
        roomCode, displayName: displayName || 'Người chơi', characterConfig: readOutfit(),
        resume: !!resumeToken, resumeToken
      }, (err, data) => {
        if (!active || id !== revision) return;
        if (err) {
          if (socket.connected) toast.error('Chưa nhận được phản hồi từ phòng. Vui lòng tải lại.');
          return;
        }
        if (data?.success) {
          resumeToken = data.resumeToken || resumeToken || 'member';
          sessionStorage.setItem(key, resumeToken);
        }
        restore(data);
      });
    }

    const handlers = {
      connect: joinRoom,
      'participants-updated': data => {
        setParticipants(data.participants);
        if (data.answeredCount != null) setAnsweredCount(data.answeredCount);
        if (host) {
          socket.emit('get-leaderboard', { roomCode }, result => {
            if (active && result.success) setLeaderboard(result.leaderboard);
          });
        }
      },
      'participant-joined': data => {
        soundManager.play('join');
        toast.info(`${data.displayName} đã tham gia phòng`);
      },
      'game-started': data => {
        soundManager.play('start');
        setLeaderboard(data.leaderboard || []);
        setShowCountdown(true);
      },
      'question-changed': data => {
        if (!data.isFinished) sync();
      },
      'answer-submitted': data => {
        if (data.questionIndex != null && data.questionIndex !== index) return;
        setAnsweredCount(data.answeredCount);
        setLeaderboard(data.leaderboard);
        if (data.answeredCount === data.totalParticipants) {
          clearTimeout(revealTimer);
          revealTimer = setTimeout(reveal, 500);
        }
      },
      'leaderboard-show': data => {
        setLeaderboard(data.leaderboard);
        setShowLeaderboard(true);
      },
      'game-ended': data => {
        ++revision;
        phase = 'finished';
        clearQuestion();
        setShowCountdown(false);
        soundManager.play('finish');
        soundManager.stopMusic();
        setGameStatus('finished');
        setLeaderboard(data.leaderboard);
        toast.success('Trò chơi kết thúc!');
      },
      'room-deleted': () => {
        sessionStorage.removeItem(key);
        toast.error('Phòng đã bị xóa bởi host');
        navigate(token ? '/myquizzes' : '/');
      },
      'room-restarted': data => {
        toast.info(data.message);
        clearQuestion();
        setLeaderboard([]);
        setShowCountdown(false);
        phase = 'waiting';
        index = 0;
        setCurrentQuestionIndex(0);
        setGameStatus(phase);
        setParticipants([]);
        setRoom(data.room);
        soundManager.stopBackgroundMusic();
        if (!host) joinRoom();
      }
    };
    for (const [event, listener] of Object.entries(handlers)) socket.on(event, listener);
    if (socket.connected) joinRoom();
    return () => {
      active = false;
      ++sequenceRef.current;
      syncRef.current = null;
      clearInterval(timer);
      clearInterval(progressTimer);
      clearTimeout(revealTimer);
      clearTimeout(intervalBoardRef.current);
      for (const [event, listener] of Object.entries(handlers)) socket.off(event, listener);
      if (socket.connected) socket.emit('leave-room', { roomCode });
      soundManager.stopBackgroundMusic();
    };
  }, [roomCode, navigate, location]);

  const handleAnswerSelect = answer => {
    if (hasAnswered || gameStatus !== 'playing') return;
    const socket = getSocket();
    if (!socket.connected) return toast.error('Đang kết nối lại phòng…');
    const seq = sequenceRef.current;
    setSelectedAnswer(answer);
    setHasAnswered(true);
    socket.timeout(8000).emit('submit-answer', {
      roomCode, questionIndex: currentQuestionIndex, round: room.startedAt, answer,
      timeSpent: Math.max(0, Date.now() - answerTimeRef.current)
    }, (err, result) => {
      if (seq !== sequenceRef.current) return;
      if (err || result?.error) {
        toast.error(result?.error || 'Chưa nhận được kết quả. Đang đồng bộ lại…');
        if (socket.connected) syncRef.current?.();
        return;
      }
      setAnswerResult(result);
      soundManager.play(result.isCorrect ? 'correct' : 'wrong');
      if (room.mode === 'auto' && (currentQuestionIndex + 1) % room.settings.showLeaderboardEvery === 0) {
        intervalBoardRef.current = setTimeout(() => {
          if (seq === sequenceRef.current) setShowLeaderboard(true);
        }, 2000);
      }
    });
  };

  const handleStartGame = () => {
    const socket = getSocket();
    socket.emit('start-game', { roomCode }, (response) => {
      if (response.error) {
        toast.error(response.error);
      }
    });
  };

  const handleNextQuestion = () => {
    const socket = getSocket();
    socket.emit('next-question', { roomCode, questionIndex: currentQuestionIndex, round: room.startedAt }, (response) => {
      if (response.error) {
        toast.error(response.error);
      }
    });
  };

  const handleShowLeaderboard = () => {
    const socket = getSocket();
    socket.emit('show-leaderboard', { roomCode }, (response) => {
      if (response.error) {
        toast.error(response.error);
      }
    });
  };

  const handleEndGame = () => {
    const socket = getSocket();
    socket.emit('end-game', { roomCode }, (response) => {
      if (response.error) {
        toast.error(response.error);
      }
    });
  };

  const handleRestartRoom = () => {
    getSocket().emit('restart-room', { roomCode }, response => {
      if (response?.error) toast.error(response.error);
    });
  };

  const handleLeaveRoom = () => navigate(getAuthToken() ? '/myquizzes' : '/');

  const handleDeleteRoom = async () => {
    try {
      const token = localStorage.getItem('token');
      const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5002';

      const response = await fetch(`${API_URL}/api/rooms/${roomCode}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) throw new Error();
      // Stop background music
      soundManager.stopBackgroundMusic();

      // Disconnect socket hoàn toàn khi xóa phòng
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }

      toast.success('Đã xóa phòng');
      navigate('/myquizzes');
    } catch (error) {
      toast.error('Lỗi khi xóa phòng');
      console.error(error);
    }
  };

  // NEW: Thêm hàm xử lý xóa participant (Chỉ Host)
  const handleRemoveParticipant = (socketId) => {
    if (!isHost) return;
    const participant = participants.find(p => p.socketId === socketId);
    if (!participant) return;

    if (window.confirm(`Bạn có chắc muốn kick ${participant.displayName} ra khỏi phòng?`)) {
      const socket = getSocket();
      socket.emit('kick-participant', { roomCode, socketId }, (response) => {
        if (response.error) {
          toast.error(response.error);
        } else {
          toast.success(`${participant.displayName} đã bị kick`);
        }
      });
    }
  };

  const handleSaveCharacter = (newConfig) => {
    console.log('[Character Save] Starting...', newConfig);
    setMyCharacterConfig(newConfig);
    localStorage.setItem('myCharacterConfig', JSON.stringify(newConfig));
    console.log('[Character Save] Saved to localStorage');

    // Broadcast update to room if connected
    if (socketRef.current && roomCode) {
      console.log('[Character Save] Broadcasting to room:', roomCode);
      socketRef.current.emit('update-character', {
        roomCode,
        characterConfig: newConfig
      }, (response) => {
        if (response?.error) {
          console.error('[Character Save] ERROR:', response.error);
          toast.error('Không thể cập nhật trang phục');
        } else {
          console.log('[Character Save] SUCCESS:', response);
          toast.success('Đã lưu trang phục!');
        }
      });
    } else {
      console.warn('[Character Save] Not connected to room');
      toast.success('Đã lưu trang phục!');
    }

    console.log('[Character Save] Complete - NO NAVIGATION');
    // Close modal is handled by CharacterCustomizerModal component
    // No navigation should occur here
  };

  if (!room || !quiz) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-600 mx-auto mb-4"></div>
          <p className="text-gray-600 dark:text-gray-400 mb-4">Đang tải phòng...</p>
          <button
            onClick={() => {
              soundManager.stopBackgroundMusic();
              navigate('/myquizzes');
            }}
            className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
          >
            Quay lại
          </button>
        </div>
      </div>
    );
  }

  if (!quiz.questions || quiz.questions.length === 0) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-600 mb-4">Quiz không có câu hỏi nào!</p>
          <button
            onClick={() => {
              soundManager.stopBackgroundMusic();
              navigate('/myquizzes');
            }}
            className="px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
          >
            Quay lại
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 relative overflow-hidden custom-cursor">
      {/* Global Festive Background - Always visible, fixed to prevent jitter */}
      <div
        className="fixed inset-0 z-0 pointer-events-none transition-all duration-1000 ease-in-out"
        style={{
          backgroundImage: "url('/backgrounds/festive-bg.png')",
          backgroundSize: 'cover',
          backgroundPosition: 'center bottom',
          backgroundAttachment: 'fixed' // Ensure it doesn't scroll
        }}
      >
        <div className="absolute inset-0 bg-black/20" /> {/* Slight overlay for readability */}
      </div>

      {showCountdown && <CountdownOverlay onComplete={handleCountdownComplete} />}

      {/* Character Customizer Modal */}
      <CharacterCustomizerModal
        isOpen={showCustomizer}
        onClose={() => setShowCustomizer(false)}
        initialConfig={myCharacterConfig}
        onSave={handleSaveCharacter}
      />

      {/* Falling Blossoms Effect */}
      <FallingBlossoms />
      {/* Ẩn header khi đang chơi */}
      <div className="relative z-50">
        {gameStatus !== 'playing' && <Header />}
      </div>

      {/* Quiz Info Bar - Hiện khi đang chơi thay cho header (Chỉ hiện cho Player, Host có Dashboard riêng) */}
      {gameStatus === 'playing' && !isHost && (
        <div className="bg-white dark:bg-gray-800 shadow-md border-b border-gray-200 dark:border-gray-700 relative z-40">
          <div className="container mx-auto px-4 py-3">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-4">
                <h1 className="text-lg font-bold text-gray-800 dark:text-white">
                  {quiz.title}
                </h1>
                <span className="text-sm text-gray-500 dark:text-gray-400">
                  Mã: <span className="font-mono font-bold text-red-600 mr-4">{roomCode}</span>
                </span>
              </div>
              <div className="flex items-center gap-4">
                <span className="text-sm text-gray-600 dark:text-gray-400">
                  <FontAwesomeIcon icon={faUsers} className="mr-1" />
                  {participants.filter(p => p.isOnline).length}
                </span>
                <button
                  onClick={() => {
                    const newMuted = soundManager.toggleMute();
                    setIsMuted(newMuted);
                  }}
                  className="p-2 text-purple-600 hover:bg-purple-50 dark:hover:bg-purple-900/20 rounded transition-all duration-300 ease-in-out"
                  title={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
                >
                  <FontAwesomeIcon icon={isMuted ? faVolumeMute : faVolumeHigh} />
                </button>
              </div>
            </div>

            {/* Progress Bar - Chỉ hiện cho players, không hiện cho host */}
            {!isHost && currentQuestion && (
              <div className="flex items-center gap-3">
                <span className="text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap">
                  Câu {currentQuestionIndex + 1}/{quiz.questions.length}
                </span>
                <div className="relative flex-1 bg-gray-200 dark:bg-gray-700 rounded-full h-2 overflow-hidden">
                  <div
                    className="absolute inset-y-0 left-0 bg-gradient-to-r from-red-600 via-orange-500 to-yellow-500 rounded-full transition-all duration-600"
                    style={{ width: `${((currentQuestionIndex + 1) / quiz.questions.length) * 100}%` }}
                  >
                    <div className="absolute inset-0 bg-white/20 animate-pulse"></div>
                  </div>
                </div>
                <span className="text-xs font-bold text-red-600 dark:text-red-400 whitespace-nowrap">
                  {Math.round(((currentQuestionIndex + 1) / quiz.questions.length) * 100)}%
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      <div className={`container mx-auto px-4 ${gameStatus === 'playing' ? 'py-4' : 'py-8'} relative z-30`}>
        {/* Room Info - Chỉ hiện khi kết thúc (Finished) */}
        {gameStatus === 'finished' && (
          <div className="bg-white/90 dark:bg-gray-800/80 backdrop-blur-md rounded-lg shadow-xl border border-white/10 p-6 mb-6 relative transition-all hover:bg-white/95 dark:hover:bg-gray-800/90">
            <div className="flex justify-between items-center">
              <div className="flex-1">
                <h1 className="text-2xl font-bold text-gray-800 dark:text-white mb-2">
                  {quiz.title}
                </h1>
                <p className="text-gray-600 dark:text-gray-400">
                  Mã phòng: <span className="font-mono font-bold text-red-600">{roomCode}</span>
                </p>
              </div>

              <div className="text-right flex-1">
                <div className="flex gap-2 justify-end">
                  <button
                    onClick={() => setShowLeaveModal(true)}
                    className="px-3 py-1 text-sm bg-gray-500 text-white rounded hover:bg-gray-600 transition-all duration-300 ease-in-out flex items-center gap-1"
                  >
                    <FontAwesomeIcon icon={faRightFromBracket} />
                    Rời phòng
                  </button>
                  {isHost && (
                    <button
                      onClick={() => setShowDeleteModal(true)}
                      className="px-3 py-1 text-sm bg-red-600 text-white rounded hover:bg-red-700 transition-all duration-300 ease-in-out flex items-center gap-1"
                    >
                      <FontAwesomeIcon icon={faTrash} />
                      Xóa phòng
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Waiting Room */}
        {gameStatus === 'waiting' && (
          <> {/* <--- SỬA LỖI: Bọc hai khối JSX trong Fragment */}
            <div className="flex flex-col items-center relative z-20 w-full h-[calc(100vh-100px)]">
              {/* Banner - Pushed to Top */}
              <div className="w-full max-w-5xl shrink-0 z-30 mb-auto mt-2 md:mt-6 flex flex-col items-center">
                <RoomCodeBanner roomCode={roomCode} onShareClick={() => setShowShareModal(true)} />

                <div className="flex gap-2 md:gap-4 mt-4 md:mt-6 z-50 relative flex-wrap justify-center px-4">
                  <button
                    onClick={() => {
                      const newMuted = soundManager.toggleMute();
                      setIsMuted(newMuted);
                      toast.info(newMuted ? '🔇 Đã tắt âm thanh' : '🔊 Đã bật âm thanh');
                    }}
                    className="px-4 py-2 md:px-6 md:py-3 rounded-2xl font-bold text-xs md:text-sm transition-all flex items-center gap-2 bg-black/60 hover:bg-[#5D4037] text-[#EFEBE9] border-2 border-white/10 backdrop-blur-sm shadow-xl"
                    title={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
                  >
                    <FontAwesomeIcon icon={isMuted ? faVolumeMute : faVolumeHigh} />
                    <span className="hidden md:inline">{isMuted ? 'Bật âm' : 'Tắt âm'}</span>
                  </button>

                  {!isHost && (
                    <button
                      onClick={() => setShowCustomizer(true)}
                      className="px-4 py-2 md:px-6 md:py-3 rounded-2xl font-bold text-xs md:text-sm transition-all flex items-center gap-2 bg-black/60 hover:bg-[#5D4037] text-[#EFEBE9] border-2 border-white/10 backdrop-blur-sm shadow-xl"
                    >
                      <FontAwesomeIcon icon={faUserEdit} />
                      <span>Trang phục</span>
                    </button>
                  )}

                  <button
                    onClick={() => setShowLeaveModal(true)}
                    className="px-4 py-2 md:px-6 md:py-3 rounded-2xl font-bold text-xs md:text-sm transition-all flex items-center gap-2 bg-black/60 hover:bg-[#5D4037] text-[#EFEBE9] border-2 border-white/10 backdrop-blur-sm shadow-xl"
                  >
                    <FontAwesomeIcon icon={faRightFromBracket} />
                    <span>Rời phòng</span>
                  </button>

                  {isHost && (
                    <>
                      <button
                        onClick={() => setShowDeleteModal(true)}
                        className="px-4 py-2 md:px-6 md:py-3 rounded-2xl font-bold text-xs md:text-sm transition-all flex items-center gap-2 bg-black/60 hover:bg-[#5D4037] text-[#EFEBE9] border-2 border-white/10 backdrop-blur-sm shadow-xl"
                      >
                        <FontAwesomeIcon icon={faTrash} />
                        <span className="hidden md:inline">Hủy phòng</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
              {/* Participants Stage - Positioned on the "floor" */}
              {/* Using absolute positioning to anchor to the bottom of the viewport/image */}
              <div className="absolute bottom-[10%] md:bottom-[15%] lg:bottom-[10%] left-0 right-0 z-10 px-4 pb-20 pointer-events-none">
                <div className="flex flex-wrap justify-center items-end gap-2 md:gap-6 max-w-7xl mx-auto perspective-1000 pointer-events-auto">
                  <AnimatePresence>
                    {participants.map((p) => (
                      <motion.div
                        key={p.socketId}
                        initial={{ opacity: 0, y: 100, scale: 0.5 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, scale: 0, y: 50 }}
                        layout
                        className="relative group flex flex-col items-center"
                        style={{ transformStyle: 'preserve-3d' }}
                      >
                        {/* Name Tag */}
                        {/* Name Tag (moved inside CharacterAvatar check for better grouping) */}

                        {/* Use CharacterAvatar if config exists, else fallback to ParticipantAvatar (or just wrap logic) */}
                        {p.characterConfig && Object.keys(p.characterConfig).length > 0 ? (
                          <div className="relative flex flex-col items-center">
                            {/* Clean Minimal Nameplate */}
                            <div className="mb-2 select-none pointer-events-none group-hover:scale-105 transition-transform duration-200">
                              <div
                                className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap shadow-lg flex items-center gap-1.5 backdrop-blur-md transition-all ${
                                  p.isHost
                                    ? 'bg-black/65 text-amber-300 border border-amber-400/50 shadow-[0_0_10px_rgba(245,158,11,0.3)]'
                                    : p.socketId === socketRef.current?.id
                                    ? 'bg-black/65 text-yellow-300 border border-yellow-300/40 shadow-[0_0_10px_rgba(250,204,21,0.25)]'
                                    : 'bg-black/55 text-white/90 border border-white/10'
                                }`}
                              >
                                {p.isHost && <span className="text-xs leading-none">👑</span>}
                                <span className="tracking-wide">{p.displayName}</span>
                                {p.socketId === socketRef.current?.id && (
                                  <span className="text-[10px] text-yellow-300/80 font-normal ml-0.5">
                                    (Bạn)
                                  </span>
                                )}
                              </div>
                            </div>

                            <CharacterAvatar
                              config={p.characterConfig}
                              size={120}
                            />
                          </div>
                        ) : (
                          <ParticipantAvatar
                            name={p.displayName}
                            isHost={p.isHost}
                            isOnline={p.isOnline}
                            onRemove={isHost && !p.isHost ? () => handleRemoveParticipant(p.socketId) : undefined}
                          />
                        )}
                        {/* Shadow directly on the "floor" */}
                        <div className="w-16 h-4 bg-black/30 blur-sm rounded-[100%] mt-[-5px]" />
                      </motion.div>
                    ))}
                  </AnimatePresence>

                  {participants.length === 0 && (
                    <div className="text-white/50 text-center pb-8 flex flex-col items-center">
                      <div className="w-20 h-4 bg-black/20 blur-md rounded-[100%]" />
                      <p className="mt-4 text-lg font-medium text-yellow-200/80">Sàn diễn đang trống...</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Start Game Button - Fixed at bottom center, floating above the floor line */}
              {gameStatus === 'waiting' && isHost && (
                <div className="flex-none z-50 mb-4 w-full flex justify-center absolute bottom-12">
                  <button
                    onClick={handleStartGame}
                    disabled={participants.length === 0}
                    className="px-12 py-4 bg-gradient-to-r from-red-600 to-yellow-600 hover:from-red-500 hover:to-yellow-500 text-white font-black text-2xl rounded-2xl shadow-[0_10px_30px_rgba(220,38,38,0.5)] hover:shadow-[0_10px_50px_rgba(250,204,21,0.6)] hover:-translate-y-1 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-4 border-2 border-yellow-400/50"
                  >
                    <FontAwesomeIcon icon={faPlay} className="text-yellow-300" />
                    <span className="drop-shadow-md">BẮT ĐẦU</span>
                  </button>
                </div>
              )}
            </div>


          </>
        )}

        {/* Host Dashboard - Hiển thị khi Host đang chơi và chưa hiện leaderboard cuối game */}
        {
          gameStatus === 'playing' && isHost && (
            <>
              {/* Host Controls (Manual Mode) */}
              {isHost && room.mode === 'manual' && (
                <div className="mt-6 bg-white dark:bg-gray-800 rounded-lg shadow-md p-4 flex flex-wrap gap-3 justify-center">
                  <button
                    onClick={handleNextQuestion}
                    className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-semibold shadow-md hover:shadow-lg transition"
                  >
                    ➡️ Câu tiếp theo
                  </button>
                  <button
                    onClick={handleShowLeaderboard}
                    className="px-6 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 font-semibold shadow-md hover:shadow-lg transition"
                  >
                    <FontAwesomeIcon icon={faTrophy} className="mr-2" />
                    Bảng xếp hạng
                  </button>
                  <button
                    onClick={handleEndGame}
                    className="px-6 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 font-semibold shadow-md hover:shadow-lg transition"
                  >
                    🏁 Kết thúc
                  </button>
                </div>
              )}
            <HostGameHUD
              room={room}
              quiz={quiz}
              currentQuestion={currentQuestion}
              currentQuestionIndex={currentQuestionIndex}
              participants={participants}
              timeLeft={timeLeft}
              answeredCount={answeredCount}
              leaderboard={leaderboard}
              isMuted={isMuted}
              onToggleMute={() => {
                const newMuted = soundManager.toggleMute();
                setIsMuted(newMuted);
                toast.info(newMuted ? 'Đã tắt âm thanh' : 'Đã bật âm thanh');
              }}
            />
            </>
          )
        }

        {/* MEME OVERLAY - Triggered by showMeme state */}
        <AnimatePresence>
          {showMeme && (
            <MemeIntermission onComplete={() => setShowMeme(false)} />
          )}
        </AnimatePresence>

        {/* Playing - Host luôn xem leaderboard, Players xem quiz */}
        {
          gameStatus === 'playing' && !isHost && currentQuestion && !showLeaderboard && (
            <div className="max-w-4xl mx-auto min-h-[600px] flex items-center justify-center w-full">
              {/* Quiz Content - Giống QuizPlayer */}
              <div className="bg-white/90 dark:bg-gray-800/90 backdrop-blur-sm p-6 md:p-10 rounded-2xl shadow-2xl border-2 border-red-100 dark:border-red-900 w-full">
                {/* Timer & Stats */}
                <div className="flex justify-between items-center mb-6 p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
                  <div className="text-center">
                    <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Thời gian</p>
                    <div className={`text-3xl font-bold ${timeLeft <= 5 ? 'text-red-600 animate-pulse' : 'text-gray-800 dark:text-white'
                      }`}>
                      {timeLeft}s
                    </div>
                  </div>
                  <div className="text-center">
                    <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Đã trả lời</p>
                    <div className="text-3xl font-bold text-blue-600 dark:text-blue-400">
                      {answeredCount}/{participants.filter(p => p.isOnline).length}
                    </div>
                  </div>
                </div>

                {/* Question */}
                <div className="mb-8">
                  <div className="flex items-start gap-3 mb-6">
                    <div className="flex-shrink-0 w-10 h-10 bg-gradient-to-br from-red-600 to-orange-600 rounded-full flex items-center justify-center text-white font-bold shadow-lg">
                      {currentQuestionIndex + 1}
                    </div>
                    <h2 className="text-2xl md:text-3xl font-bold text-gray-800 dark:text-white leading-tight">
                      {currentQuestion?.question || 'Đang tải câu hỏi...'}
                    </h2>
                  </div>

                  {/* Options */}
                  <div className="grid grid-cols-1 gap-4">
                    {currentQuestion?.options?.map((option, index) => {
                      const isCorrect = option === (answerResult?.correctAnswer || currentQuestion.answer);
                      const isSelected = option === selectedAnswer;

                      let buttonClass = "relative w-full p-5 border-2 rounded-xl text-left font-medium transition-all duration-300 flex items-center gap-4";

                      // Chỉ hiện đáp án khi showCorrectAnswer = true (hết giờ hoặc tất cả đã trả lời)
                      if (!showCorrectAnswer) {
                        // Chưa hiện đáp án - chỉ highlight câu đã chọn
                        if (isSelected) {
                          buttonClass += " bg-blue-100 dark:bg-blue-900/30 border-blue-400 dark:border-blue-600 text-blue-800 dark:text-blue-200 shadow-lg scale-105";
                        } else {
                          buttonClass += " bg-white dark:bg-gray-700 border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-blue-50 dark:hover:bg-blue-900/20 hover:border-blue-200 dark:hover:border-blue-700 hover:scale-102";
                        }
                      } else {
                        // Hiển thị đáp án đúng/sai khi hết giờ
                        if (isCorrect) {
                          buttonClass += " bg-green-100 dark:bg-green-900/30 border-green-500 dark:border-green-600 text-green-800 dark:text-green-200 shadow-lg";
                        } else if (isSelected) {
                          buttonClass += " bg-red-100 dark:bg-red-900/30 border-red-500 dark:border-red-600 text-red-800 dark:text-red-200 shadow-lg";
                        } else {
                          buttonClass += " bg-gray-50 dark:bg-gray-700/50 border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-400 opacity-70";
                        }
                      }

                      return (
                        <button
                          key={index}
                          onClick={() => handleAnswerSelect(option)}
                          disabled={hasAnswered}
                          className={buttonClass}
                        >
                          <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-white font-bold ${showCorrectAnswer
                            ? isCorrect
                              ? 'bg-green-600'
                              : isSelected
                                ? 'bg-red-600'
                                : 'bg-gray-400'
                            : isSelected
                              ? 'bg-blue-600'
                              : 'bg-gray-400'
                            }`}>
                            {String.fromCharCode(65 + index)}
                          </div>
                          <span className="flex-1">{option}</span>
                          {showCorrectAnswer && isCorrect && (
                            <svg className="w-6 h-6 text-green-600" fill="currentColor" viewBox="0 0 20 20">
                              <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                            </svg>
                          )}
                          {showCorrectAnswer && isSelected && !isCorrect && (
                            <svg className="w-6 h-6 text-red-600" fill="currentColor" viewBox="0 0 20 20">
                              <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                            </svg>
                          )}
                        </button>
                      );
                    }) || []}
                  </div>

                  {/* Waiting Message - Hiển thị khi đã trả lời nhưng chưa hết giờ */}
                  {hasAnswered && !showCorrectAnswer && (
                    <div className="mt-6 p-6 rounded-xl border-2 bg-blue-50 dark:bg-blue-900/20 border-blue-400 dark:border-blue-600 animate-pulse">
                      <div className="flex items-center gap-4">
                        <div className="flex-shrink-0 w-12 h-12 rounded-full bg-blue-500 flex items-center justify-center">
                          <svg className="w-6 h-6 text-white animate-spin" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                        </div>
                        <div className="flex-1">
                          <h3 className="text-lg font-bold text-blue-800 dark:text-blue-200 mb-1">
                            Đã ghi nhận câu trả lời!
                          </h3>
                          <p className="text-blue-700 dark:text-blue-300 text-sm">
                            Đang chờ người chơi khác hoặc hết thời gian để xem kết quả...
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Answer Result - Hiển thị sau khi trả lời */}
                  {answerResult && showCorrectAnswer && (
                    <div className={`mt-6 p-6 rounded-xl border-2 ${answerResult.isCorrect
                      ? 'bg-green-50 dark:bg-green-900/20 border-green-500 dark:border-green-600'
                      : 'bg-red-50 dark:bg-red-900/20 border-red-500 dark:border-red-600'
                      }`}>
                      <div className="flex items-start gap-4">
                        <div className={`flex-shrink-0 w-12 h-12 rounded-full flex items-center justify-center ${answerResult.isCorrect ? 'bg-green-500' : 'bg-red-500'
                          }`}>
                          <FontAwesomeIcon
                            icon={answerResult.isCorrect ? faCheckCircle : faTimesCircle}
                            className="text-white text-2xl"
                          />
                        </div>
                        <div className="flex-1">
                          <h3 className={`text-xl font-bold mb-2 ${answerResult.isCorrect
                            ? 'text-green-800 dark:text-green-200'
                            : 'text-red-800 dark:text-red-200'
                            }`}>
                            {answerResult.isCorrect ? 'Chính xác!' : 'Sai rồi!'}
                          </h3>
                          {answerResult.isCorrect ? (
                            <p className="text-green-700 dark:text-green-300 text-lg">
                              Bạn được <span className="font-bold text-2xl">+{answerResult.points}</span> điểm
                            </p>
                          ) : (
                            <div className="space-y-2">
                              <p className="text-red-700 dark:text-red-300">
                                <FontAwesomeIcon icon={faLightbulb} className="mr-2" />
                                Đáp án đúng là:
                              </p>
                              <p className="text-red-800 dark:text-red-200 font-bold text-lg bg-white/50 dark:bg-gray-800/50 p-3 rounded-lg">
                                {answerResult.correctAnswer}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Progress Bar - Chuyển câu tiếp theo */}
                      {nextQuestionProgress > 0 && (
                        <div className="mt-4">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-sm text-gray-600 dark:text-gray-400">
                              Chuyển câu tiếp theo...
                            </span>
                            <span className="text-sm font-bold text-gray-700 dark:text-gray-300">
                              {Math.ceil((100 - nextQuestionProgress) / 100 * 3)}s
                            </span>
                          </div>
                          <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2 overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-blue-500 to-purple-500 transition-all duration-100 ease-linear"
                              style={{ width: `${nextQuestionProgress}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>


            </div>
          )
        }



        {/* Player Result Summary - Hiển thị khi game finished */}
        {
          gameStatus === 'finished' && !isHost && (
            <PlayerResultSummary
              playerData={{
                ...(leaderboard.find(p => p.displayName === playerName) || {
                  displayName: playerName,
                  score: 0,
                  correctAnswers: 0
                }),
                totalAnswers: quiz?.questions?.length || room?.quiz?.questions?.length || 0
              }}
              leaderboard={leaderboard}
              onExit={() => {
                soundManager.stopBackgroundMusic();
                navigate('/myquizzes');
              }}
            />
          )
        }

        {/* HOST LEADERBOARD (Podium) - Hiển thị khi game finished */}
        {
          gameStatus === 'finished' && isHost && (
            <HostLeaderboard
              leaderboard={leaderboard}
              onRestart={handleRestartRoom}
              onExit={() => {
                soundManager.stopBackgroundMusic();
                if (socketRef.current) {
                  socketRef.current.disconnect();
                }
                navigate('/create-room');
              }}
            />
          )
        }

        {/* Leaderboard cho Players (Chỉ hiện khi chưa finish hoặc nếu muốn xem lại) */}
        {
          showLeaderboard && !isHost && gameStatus !== 'finished' && (
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6">
              <h2 className="text-2xl font-bold text-center text-gray-800 dark:text-white mb-6 flex items-center justify-center gap-2">
                <FontAwesomeIcon icon={faTrophy} className="text-yellow-500" />
                Bảng xếp hạng
              </h2>

              <div className="space-y-3">
                {leaderboard.map((player, index) => (
                  <div
                    key={index}
                    className={`flex items-center justify-between p-4 rounded-lg ${index === 0
                      ? 'bg-yellow-100 dark:bg-yellow-900/20 border-2 border-yellow-500'
                      : index === 1
                        ? 'bg-gray-100 dark:bg-gray-700'
                        : index === 2
                          ? 'bg-orange-100 dark:bg-orange-900/20'
                          : 'bg-gray-50 dark:bg-gray-700/50'
                      }`}
                  >
                    <div className="flex items-center gap-4">
                      <span className="text-2xl font-bold text-gray-600 dark:text-gray-400">
                        #{index + 1}
                      </span>
                      <div>
                        <p className="font-semibold text-gray-800 dark:text-white">
                          {player.displayName}
                        </p>
                        <p className="text-sm text-gray-600 dark:text-gray-400">
                          {player.correctAnswers} / {player.totalAnswers} đúng
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-bold text-red-600">{player.score}</p>
                      <p className="text-xs text-gray-600 dark:text-gray-400">điểm</p>
                    </div>
                  </div>
                ))}
              </div>

              {gameStatus !== 'finished' && (
                <button
                  onClick={() => setShowLeaderboard(false)}
                  className="mt-6 w-full px-6 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700"
                >
                  Tiếp tục
                </button>
              )}

              {gameStatus === 'finished' && (
                <button
                  onClick={() => {
                    soundManager.stopBackgroundMusic();
                    navigate('/myquizzes');
                  }}
                  className="mt-6 w-full px-6 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700"
                >
                  Về trang chủ
                </button>
              )}
            </div>
          )
        }
      </div>

      {/* Replaced unused Footer with an empty div */}
      <div className="h-0 w-full"></div>

      {/* Share Room Modal */}
      <ShareRoomModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        roomCode={roomCode}
        quizTitle={quiz?.title || 'Quiz'}
        participants={participants}
        currentSocketId={socketRef.current?.id}
      />

      {/* Confirm Modals */}
      <ConfirmModal
        isOpen={showLeaveModal}
        onClose={() => setShowLeaveModal(false)}
        onConfirm={handleLeaveRoom}
        title="Rời phòng"
        message="Bạn có chắc muốn rời phòng? Điểm số của bạn sẽ được lưu lại."
        confirmText="Rời phòng"
        cancelText="Ở lại"
        type="warning"
      />

      <ConfirmModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={handleDeleteRoom}
        title="Xóa phòng"
        message="Bạn có chắc muốn xóa phòng này? Tất cả người chơi sẽ bị đá ra và dữ liệu sẽ bị xóa vĩnh viễn."
        confirmText="Xóa phòng"
        cancelText="Hủy"
        type="danger"
      />
    </div>
  );
}
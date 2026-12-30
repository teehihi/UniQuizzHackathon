'use strict';

const jwt = require('jsonwebtoken');
const Room = require('./models/Room');
const Deck = require('./models/Deck');
const { syncRoomToBackup, restoreRoomIfMissing } = require('./services/roomPersistenceService');
const state = require('./services/roomState');

module.exports = io => {
  const timers = new Map();
  const broadcast = room => {
    io.to(room.roomCode).emit('participants-updated', {
      participants: state.participants(room), count: room.participants.length, ...state.progress(room)
    });
  };

  function cancelTimer(code) {
    clearTimeout(timers.get(code));
    timers.delete(code);
  }

  // Only the server advances an auto game. A sleeping phone or delayed second
  // client's countdown must not advance a different question.
  function schedule(room) {
    const code = room.roomCode;
    cancelTimer(code);
    if (room.mode !== 'auto' || room.status !== 'playing' || !room.advanceAt) return;
    const due = room.advanceAt.getTime();
    const expected = { questionIndex: room.currentQuestionIndex, round: room.startedAt.toISOString() };
    const timer = setTimeout(async () => {
      if (timers.get(code) !== timer) return;
      timers.delete(code);
      try {
        await advance(code, expected, null, due);
      } catch (err) {
        console.error('Auto advance failed:', err.name);
      }
    }, Math.max(0, due - Date.now()));
    timer.unref();
    timers.set(code, timer);
  }

  function announceFinish(room) {
    cancelTimer(room.roomCode);
    io.to(room.roomCode).emit('game-ended', {
      leaderboard: room.finalLeaderboard, finishedAt: room.finishedAt
    });
    return state.archive(room).catch(err => console.error('Leaderboard archive failed:', err.name));
  }

  async function advance(code, data, userId, autoDue) {
    const result = await state.updateRoom(code, room => {
      if (!autoDue && (room.mode !== 'manual' || String(room.hostId) !== userId)) {
        return { error: 'Chỉ host mới có thể chuyển câu thủ công' };
      }
      if (room.status !== 'playing' || (data.round && data.round !== room.startedAt?.toISOString()) ||
          (data.questionIndex != null && data.questionIndex !== room.currentQuestionIndex) ||
          (autoDue && (room.mode !== 'auto' || room.advanceAt?.getTime() !== autoDue))) {
        return { skip: true };
      }
      if (!room.quizId?.questions?.length) return { error: 'Bộ quiz không còn khả dụng' };
      room.currentQuestionIndex++;
      if (room.currentQuestionIndex >= room.quizId.questions.length) state.finish(room);
      else state.startQuestion(room);
    });
    if (result.error) return { error: result.error };
    if (result.skip) return { success: true, ignored: true };
    const { room } = result;
    io.to(code).emit('question-changed', {
      questionIndex: room.currentQuestionIndex, isFinished: room.status === 'finished'
    });
    if (room.status === 'finished') await announceFinish(room);
    else schedule(room);
    return { success: true };
  }

  async function leaveRoom(socket, code) {
    socket.leave(code);
    const result = await state.updateRoom(code, room => state.leave(room, socket.id));
    if (result.room && !result.skip) broadcast(result.room);
  }

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (token && token !== 'guest') {
      try {
        socket.userId = jwt.verify(token, process.env.JWT_SECRET).userId;
      } catch {
        // An expired login cannot grant host controls. Public play remains available.
      }
    }
    next();
  });

  io.on('connection', socket => {
    function handle(event, fn) {
      socket.on(event, async (data, callback) => {
        const ack = typeof callback === 'function' ? callback : () => {};
        const code = typeof data?.roomCode === 'string' ? data.roomCode.trim().toUpperCase() : '';
        if (event !== 'create-room' && !/^[A-Z0-9]{6}$/.test(code)) {
          return ack({ error: 'Mã phòng không hợp lệ' });
        }
        try {
          const result = await fn(code, data || {});
          ack(result || { success: true });
        } catch (err) {
          console.error(event, err.name);
          ack({ error: 'Không thể cập nhật phòng, vui lòng thử lại.' });
        }
      });
    }

    const leaveAll = () => {
      for (const code of Array.from(socket.rooms)) {
        if (code !== socket.id) leaveRoom(socket, code).catch(err => console.error('leave-room', err.name));
      }
    };
    socket.on('disconnecting', leaveAll);
    socket.on('leave-all-rooms', leaveAll);
    handle('leave-room', async code => {
      if (socket.rooms.has(code)) await leaveRoom(socket, code);
    });

    handle('create-room', async (_, { quizId, mode = 'auto', settings = {} }) => {
      if (!socket.userId) return { error: 'Chỉ người dùng đã đăng nhập mới có thể tạo phòng' };
      if (!/^[0-9a-f]{24}$/i.test(quizId) || !['auto', 'manual'].includes(mode) || !settings) {
        return { error: 'Thông tin phòng không hợp lệ' };
      }
      const { timePerQuestion = 30, showLeaderboardEvery = 5, allowLateJoin = true } = settings;
      if (!Number.isInteger(timePerQuestion) || timePerQuestion < 10 || timePerQuestion > 120 ||
          !Number.isInteger(showLeaderboardEvery) || showLeaderboardEvery < 1 || showLeaderboardEvery > 20 ||
          typeof allowLateJoin !== 'boolean') return { error: 'Cài đặt thời gian hoặc bảng xếp hạng không hợp lệ' };
      const quiz = await Deck.exists({ _id: quizId, userId: socket.userId, 'questions.0': { $exists: true } });
      if (!quiz) return { error: 'Không tìm thấy quiz hoặc bạn không có quyền' };
      const roomCode = await Room.generateRoomCode();
      const room = await Room.create({
        roomCode, quizId, hostId: socket.userId, mode, settings: { timePerQuestion, showLeaderboardEvery, allowLateJoin }
      });
      await syncRoomToBackup(room);
      socket.join(roomCode);
      return { success: true, roomCode, room };
    });

    handle('join-room', async (code, data) => {
      const displayName = typeof data.displayName === 'string' ? data.displayName.trim() : '';
      if (!displayName || displayName.length > 254) return { error: 'Tên hiển thị không hợp lệ' };
      await restoreRoomIfMissing(code);
      const result = await state.updateRoom(code, room => state.join(room, socket, { ...data, displayName }));
      if (result.error) return { error: result.error };
      const { room, isHost, oldSocketId, rejoined, resumeToken } = result;
      if (oldSocketId && oldSocketId !== socket.id) io.sockets.sockets.get(oldSocketId)?.leave(code);
      if (!socket.connected) {
        await leaveRoom(socket, code);
        return;
      }
      socket.join(code);
      if (room.status === 'playing' && !timers.has(code)) schedule(room);
      if (!isHost) {
        broadcast(room);
        if (!rejoined) io.to(code).emit('participant-joined', { displayName });
      }
      return { success: true, ...state.snapshot(room, socket), resumeToken, leaderboard: state.rankings(room) };
    });

    handle('get-room-data', async code => {
      if (!socket.rooms.has(code)) return { error: 'Bạn chưa tham gia phòng' };
      const room = await Room.findOne({ roomCode: code }).populate('quizId');
      if (!room?.quizId) return { error: 'Không tìm thấy phòng hoặc quiz' };
      return { success: true, ...state.snapshot(room, socket) };
    });

    handle('update-character', async (code, { characterConfig }) => {
      const result = await state.updateRoom(code, room => {
        const player = room.participants.find(p => p.socketId === socket.id);
        if (!player) return { skip: true };
        player.characterConfig = characterConfig;
      });
      if (result.error) return { error: result.error };
      if (!result.skip) broadcast(result.room);
    });

    handle('submit-answer', async (code, data) => {
      const result = await state.updateRoom(code, room => state.submit(room, socket.id, data));
      if (result.error) return { error: result.error };
      const { room, participantName, answeredCount, totalParticipants, isCorrect, points, correctAnswer } = result;
      if (answeredCount === totalParticipants) schedule(room);
      io.to(code).emit('answer-submitted', {
        participantName, answeredCount, totalParticipants, questionIndex: data.questionIndex,
        leaderboard: state.rankings(room)
      });
      return { success: true, isCorrect, points, correctAnswer };
    });

    handle('start-game', async code => {
      const result = await state.updateRoom(code, room => {
        if (String(room.hostId) !== socket.userId) return { error: 'Chỉ host mới có thể bắt đầu' };
        if (room.status !== 'waiting') return { skip: true };
        if (!room.quizId?.questions?.length) return { error: 'Bộ quiz không còn khả dụng' };
        if (!room.participants.some(p => p.isOnline)) return { error: 'Vui lòng chờ người chơi tham gia' };
        room.status = 'playing';
        room.startedAt = new Date();
        state.startQuestion(room, state.COUNTDOWN_MS);
      });
      if (result.error) return { error: result.error };
      const { room } = result;
      const leaderboard = state.rankings(room);
      if (!result.skip) {
        schedule(room);
        io.to(code).emit('game-started', { startedAt: room.startedAt, leaderboard });
      }
      return { success: true, leaderboard };
    });

    // Older clients still emit this after their animation. The timer above owns the transition.
    handle('auto-next-question', async () => ({ success: true, ignored: true }));
    handle('next-question', (code, data) => advance(code, data, socket.userId));

    handle('end-game', async code => {
      const result = await state.updateRoom(code, room => {
        if (String(room.hostId) !== socket.userId) return { error: 'Chỉ host mới có thể kết thúc' };
        if (room.status !== 'playing') return { skip: true };
        state.finish(room);
      });
      if (result.error) return { error: result.error };
      if (!result.skip) await announceFinish(result.room);
      return { success: true, leaderboard: result.room.finalLeaderboard };
    });

    handle('restart-room', async code => {
      const result = await state.updateRoom(code, room => {
        if (String(room.hostId) !== socket.userId) return { error: 'Chỉ chủ phòng mới có thể bắt đầu lại' };
        if (room.status !== 'finished') return { skip: true };
        state.lobby(room);
      });
      if (result.error) return { error: result.error };
      const { room } = result;
      if (!result.skip) {
        cancelTimer(code);
        await syncRoomToBackup(room);
        io.to(code).emit('room-restarted', {
          room: state.snapshot(room, socket).room,
          message: 'Chủ phòng đã làm mới phòng để bắt đầu lượt chơi mới!'
        });
      }
      return { success: true, room: state.snapshot(room, socket).room };
    });

    handle('get-leaderboard', async code => {
      if (!socket.rooms.has(code)) return { error: 'Bạn chưa tham gia phòng' };
      const room = await Room.findOne({ roomCode: code });
      if (!room) return { error: 'Không tìm thấy phòng' };
      return { success: true, leaderboard: state.rankings(room) };
    });

    handle('show-leaderboard', async code => {
      const room = await Room.findOne({ roomCode: code });
      if (!room || String(room.hostId) !== socket.userId || room.mode !== 'manual') {
        return { error: 'Chỉ chủ phòng mới có thể hiện bảng xếp hạng' };
      }
      io.to(code).emit('leaderboard-show', { leaderboard: state.rankings(room) });
    });
  });
};

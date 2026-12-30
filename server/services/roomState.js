'use strict';

const { createHash, randomBytes } = require('node:crypto');
const Room = require('../models/Room');
const RoomLeaderboard = require('../models/RoomLeaderboard');

const COUNTDOWN_MS = 4500; // CountdownOverlay: 3 ticks, then "GO" for 1.5 s.
const RESULTS_MS = 3500; // 500 ms feedback, then the existing 3 s transition.
const ARCHIVE_MS = 15 * 86400000;
const pending = new Map();

// Order writes within one room, not across rooms. Keep the DB version check for
// saves from another process. Never emit or acknowledge inside a retried mutation.
function updateRoom(code, change) {
  const previous = pending.get(code) || Promise.resolve();
  const job = previous.catch(() => {}).then(async () => {
    for (let retry = 0; ; retry++) {
      const room = await Room.findOne({ roomCode: code }).populate('quizId');
      if (!room) return { error: 'Không tìm thấy phòng' };
      const result = change(room) || {};
      if (result.error || result.skip) return { ...result, room };
      try {
        await room.save();
        return { ...result, room };
      } catch (err) {
        if (err.name !== 'VersionError' || retry >= 4) throw err;
        await new Promise(resolve => setTimeout(resolve, 20 * (retry + 1)));
      }
    }
  });
  pending.set(code, job);
  return job.finally(() => {
    if (pending.get(code) === job) pending.delete(code);
  });
}

function rankings(room) {
  return room.participants.map(p => ({
    displayName: p.displayName, score: p.score,
    correctAnswers: p.answers.filter(a => a.isCorrect).length,
    totalAnswers: p.answers.length, isOnline: p.isOnline,
    socketId: p.socketId, characterConfig: p.characterConfig
  })).sort((a, b) => b.score - a.score).map((row, i) => ({ ...row, rank: i + 1 }));
}

function lobby(room) {
  room.status = 'waiting';
  room.currentQuestionIndex = 0;
  room.participants = [];
  room.startedAt = room.finishedAt = room.questionStartedAt = room.advanceAt = null;
  // Preserve the previous archive for "Xem bảng xếp hạng" in My Rooms only.
}

function startQuestion(room, delay = 0) {
  room.questionStartedAt = new Date(Date.now() + delay);
  room.advanceAt = room.mode === 'auto'
    ? new Date(room.questionStartedAt.getTime() + room.settings.timePerQuestion * 1000 + 3000)
    : null;
}

function finish(room) {
  room.status = 'finished';
  room.finishedAt = new Date();
  room.advanceAt = null;
  room.finalLeaderboard = rankings(room);
  room.leaderboardExpiresAt = new Date(room.finishedAt.getTime() + ARCHIVE_MS);
}

async function archive(room) {
  // The same save that finishes the game already persisted the fallback in Room.
  // A delayed write from an earlier round must not replace a newer archive.
  await RoomLeaderboard.updateOne(
    { roomCode: room.roomCode, finishedAt: room.finishedAt },
    { $setOnInsert: {
      roomCode: room.roomCode, quizTitle: room.quizId?.title || '', hostId: room.hostId,
      rankings: room.finalLeaderboard, finishedAt: room.finishedAt, createdAt: room.finishedAt
    } },
    { upsert: true }
  );
}

const digest = token => createHash('sha256').update(token).digest('hex');

function join(room, socket, { displayName, characterConfig, resumeToken, resume }) {
  if (!room.quizId?.questions?.length) return { error: 'Bộ quiz không còn khả dụng' };
  if (String(room.hostId) === socket.userId) {
    if (room.status === 'finished' && !resume) {
      lobby(room);
      return { isHost: true };
    }
    return { isHost: true, skip: true };
  }
  const hash = typeof resumeToken === 'string' && /^[a-f0-9]{48}$/.test(resumeToken)
    ? digest(resumeToken) : null;
  const existing = room.participants.find(p => socket.userId
    ? String(p.userId) === socket.userId
    : p.isGuest && (p.socketId === socket.id || (hash && hash === p.resumeHash)));
  if (room.status === 'finished' && !(existing && resume)) {
    return { error: 'Phòng đã kết thúc ván trước. Vui lòng chờ chủ phòng mở lại!' };
  }
  if (existing) {
    const oldSocketId = existing.socketId;
    existing.socketId = socket.id;
    existing.isOnline = true;
    return { oldSocketId, rejoined: true };
  }
  if (room.status === 'playing' && !room.settings.allowLateJoin) {
    return { error: 'Không thể tham gia khi game đang chơi' };
  }
  // Display names are not credentials. Two browsers must never share a score.
  if (room.participants.some(p => p.displayName === displayName)) {
    return { error: 'Tên này đã có trong phòng. Vui lòng chọn tên khác.' };
  }
  const key = socket.userId ? null : randomBytes(24).toString('hex');
  room.participants.push({
    userId: socket.userId || null, displayName, isGuest: !socket.userId,
    socketId: socket.id, resumeHash: key ? digest(key) : undefined,
    characterConfig: characterConfig || {}
  });
  return { resumeToken: key };
}

function leave(room, socketId) {
  const participant = room.participants.find(p => p.socketId === socketId);
  if (!participant) return { skip: true };
  if (room.status === 'waiting') {
    room.participants = room.participants.filter(p => p.socketId !== socketId);
  } else {
    participant.isOnline = false;
    participant.socketId = null;
  }
}

function progress(room) {
  const online = room.participants.filter(p => p.isOnline);
  const answeredCount = online.filter(p =>
    p.answers.some(a => a.questionIndex === room.currentQuestionIndex)).length;
  return { answeredCount, totalParticipants: online.length };
}

function submit(room, socketId, { questionIndex, answer, timeSpent, round }) {
  const participant = room.participants.find(p => p.socketId === socketId && p.isOnline);
  if (!participant) return { error: 'Không tìm thấy người chơi' };
  if (room.status !== 'playing' || questionIndex !== room.currentQuestionIndex ||
      (round && round !== room.startedAt?.toISOString())) {
    return { error: 'Câu hỏi đã thay đổi' };
  }
  const question = room.quizId?.questions?.[questionIndex];
  const maxTime = room.settings.timePerQuestion * 1000;
  if (!question || !question.options.includes(answer) || !Number.isFinite(timeSpent) || timeSpent < 0) {
    return { error: 'Câu trả lời không hợp lệ' };
  }
  if (participant.answers.some(a => a.questionIndex === questionIndex)) {
    return { error: 'Đã trả lời câu này rồi' };
  }
  // Account for transit time and preserve the existing scoring formula.
  const elapsed = room.questionStartedAt ? Date.now() - room.questionStartedAt.getTime() : timeSpent;
  if (elapsed > maxTime + 1000 || timeSpent > maxTime + 1000) return { error: 'Đã hết giờ' };
  const duration = Math.max(0, elapsed - 1000, timeSpent);
  const isCorrect = answer === question.answer;
  const points = isCorrect ? Math.round(1000 + 500 * Math.max(0, 1 - duration / maxTime)) : 0;
  participant.answers.push({ questionIndex, answer, isCorrect, answeredAt: new Date(), timeSpent: duration, points });
  participant.score += points;
  const counts = progress(room);
  if (room.mode === 'auto' && counts.answeredCount === counts.totalParticipants) {
    room.advanceAt = new Date(Date.now() + RESULTS_MS);
  }
  return { points, isCorrect, correctAnswer: question.answer, participantName: participant.displayName, ...counts };
}

// Keep the answer history and resume credentials out of the shared room view.
function participants(room) {
  return room.participants.map(({ displayName, score, socketId, isGuest, isOnline, characterConfig }) =>
    ({ displayName, score, socketId, isGuest, isOnline, characterConfig }));
}

function snapshot(room, socket) {
  const isHost = String(room.hostId) === socket.userId;
  const { roomCode, mode, status, settings, currentQuestionIndex, startedAt, questionStartedAt, advanceAt } = room;
  const player = room.participants.find(p => p.socketId === socket.id);
  const choice = player?.answers.find(a => a.questionIndex === currentQuestionIndex);
  const elapsed = questionStartedAt ? Math.max(0, Date.now() - questionStartedAt.getTime()) : 0;
  const timeUp = elapsed >= settings.timePerQuestion * 1000;
  const quiz = {
    _id: room.quizId._id, title: room.quizId.title, courseCode: room.quizId.courseCode,
    questions: room.quizId.questions.map(({ question, options, answer }, i) =>
      isHost || (i === currentQuestionIndex && (choice || timeUp)) ? { question, options, answer } : { question, options })
  };
  return {
    room: { roomCode, mode, status, settings, currentQuestionIndex, startedAt, questionStartedAt, advanceAt,
      quizId: quiz._id, participants: participants(room) },
    isHost, quiz, elapsed, ...progress(room),
    choice: choice && { answer: choice.answer, isCorrect: choice.isCorrect, points: choice.points,
      correctAnswer: quiz.questions[currentQuestionIndex]?.answer }
  };
}

module.exports = { updateRoom, rankings, lobby, startQuestion, finish, archive, join, leave, progress,
  submit, participants, snapshot, COUNTDOWN_MS, ARCHIVE_MS };

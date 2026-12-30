// models/Room.js
const mongoose = require('mongoose');

const ParticipantSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null // null nếu là guest
  },
  displayName: {
    type: String,
    required: true
  },
  isGuest: {
    type: Boolean,
    default: false
  },
  resumeHash: String,
  socketId: {
    type: String,
    default: null // Track socket connection
  },
  score: {
    type: Number,
    default: 0
  },
  answers: [{
    questionIndex: Number,
    answer: String,
    isCorrect: Boolean,
    answeredAt: Date,
    points: Number,
    timeSpent: Number // milliseconds
  }],
  joinedAt: {
    type: Date,
    default: Date.now
  },
  isOnline: {
    type: Boolean,
    default: true
  },
  characterConfig: {
    type: Object,
    default: {} // Stores skin, face, hair, etc.
  }
}, { toJSON: { transform: (_, value) => { delete value.resumeHash; return value; } } });

const RoomSchema = new mongoose.Schema({
  roomCode: {
    type: String,
    required: true,
    unique: true,
    uppercase: true
  },
  quizId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Deck',
    required: true
  },
  hostId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  mode: {
    type: String,
    enum: ['auto', 'manual'], // auto: tự động chuyển câu, manual: host điều khiển
    default: 'auto'
  },
  settings: {
    timePerQuestion: {
      type: Number,
      default: 30 // seconds
    },
    showLeaderboardEvery: {
      type: Number,
      default: 5 // Hiện leaderboard sau mỗi X câu (chỉ dùng cho mode auto)
    },
    allowLateJoin: {
      type: Boolean,
      default: true
    }
  },
  participants: [ParticipantSchema],
  currentQuestionIndex: {
    type: Number,
    default: 0
  },
  status: {
    type: String,
    enum: ['waiting', 'playing', 'paused', 'finished'],
    default: 'waiting'
  },
  startedAt: {
    type: Date
  },
  questionStartedAt: Date,
  advanceAt: Date,
  finishedAt: {
    type: Date
  },
  finalLeaderboard: [{
    displayName: String,
    score: Number,
    correctAnswers: Number,
    totalAnswers: Number,
    rank: Number,
    characterConfig: Object
  }],
  leaderboardExpiresAt: {
    type: Date
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
}, { optimisticConcurrency: true });

// BẢO VỆ TUYỆT ĐỐI: KHÔNG DÙNG TTL INDEX - PHÒNG TỒN TẠI VĨNH VIỄN
// Chặn mọi hành vi Room.deleteMany xóa hàng loạt (từ cronjob ngầm hay code cũ)
RoomSchema.pre('deleteMany', function() {
  console.warn('⛔ BLOCKED Room.deleteMany! Rooms are persistent and cannot be bulk-deleted.');
  this.setQuery({ _id: null }); // Match nothing -> Không cho phép xóa bất kỳ phòng nào
});

// Generate unique room code
RoomSchema.statics.generateRoomCode = async function() {
  const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code;
  let exists = true;
  
  while (exists) {
    code = '';
    for (let i = 0; i < 6; i++) {
      code += characters.charAt(Math.floor(Math.random() * characters.length));
    }
    exists = await this.findOne({ roomCode: code });
  }
  
  return code;
};

module.exports = mongoose.model('Room', RoomSchema);

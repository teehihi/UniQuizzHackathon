const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  deckId: { type: mongoose.Schema.Types.ObjectId, ref: 'Deck', required: true },
  attemptId: { type: String, required: true },
  correct: { type: Number, required: true },
  total: { type: Number, required: true },
  score: { type: Number, required: true },
  finishedAt: { type: Date, default: Date.now },
});
schema.index({ userId: 1, attemptId: 1 }, { unique: true });
schema.index({ userId: 1, finishedAt: -1 });
schema.index({ finishedAt: -1, userId: 1 });
module.exports = mongoose.models.QuizAttempt || mongoose.model('QuizAttempt', schema);

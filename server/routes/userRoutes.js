const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const Deck = require('../models/Deck');
const FlashcardSet = require('../models/FlashcardSet');
const QuizAttempt = require('../models/QuizAttempt');
const auth = require('../middleware/auth');
const { grade, summarize } = require('../services/dashboardStatistics');

router.post('/quiz-attempts', auth, async (req, res) => {
  try {
    const { deckId, attemptId, answers } = req.body || {};
    if (!mongoose.isValidObjectId(deckId) || typeof attemptId !== 'string' ||
        !/^[a-zA-Z0-9-]{16,100}$/.test(attemptId)) {
      return res.status(400).json({ message: 'Lượt làm không hợp lệ' });
    }
    const userId = req.user.userId;
    const existing = await QuizAttempt.findOne({ userId, attemptId });
    if (existing) {
      if (String(existing.deckId) !== deckId) return res.status(409).json({ message: 'Lượt làm đã tồn tại' });
      return res.json({ score: existing.score });
    }
    const deck = await Deck.findOne({ _id: deckId, $or: [{ userId }, { isPublic: true }] }).lean();
    if (!deck) return res.status(404).json({ message: 'Không tìm thấy quiz' });
    const result = grade(deck.questions, answers);
    if (!result) return res.status(400).json({ message: 'Danh sách câu trả lời không hợp lệ' });

    // Retries return the existing result, never increment the dashboard twice.
    try {
      const saved = await QuizAttempt.findOneAndUpdate(
        { userId, attemptId },
        { $setOnInsert: { userId, deckId, attemptId, ...result, finishedAt: new Date() } },
        { upsert: true, new: true, runValidators: true }
      );
      if (String(saved.deckId) !== deckId) return res.status(409).json({ message: 'Lượt làm đã tồn tại' });
      res.json({ score: saved.score });
    } catch (error) {
      if (error.code !== 11000) throw error;
      const saved = await QuizAttempt.findOne({ userId, attemptId });
      if (!saved || String(saved.deckId) !== deckId) return res.status(409).json({ message: 'Lượt làm đã tồn tại' });
      res.json({ score: saved.score });
    }
  } catch (error) {
    console.error('Lỗi khi lưu lượt làm quiz:', error.message);
    res.status(500).json({ message: 'Không thể lưu lượt làm' });
  }
});

// Aggregate anonymous practice rankings. One best score per user and deck, so
// repeatedly submitting the same deck does not inflate the ranking.
async function ranking(userId, since) {
  const rows = await QuizAttempt.aggregate([
    { $match: since ? { finishedAt: { $gte: since } } : {} },
    { $group: { _id: { user: '$userId', deck: '$deckId' }, best: { $max: '$score' } } },
    { $group: { _id: '$_id.user', score: { $sum: '$best' }, quizzes: { $sum: 1 } } },
    { $sort: { score: -1, quizzes: -1, _id: 1 } }
  ]);
  const mapped = rows.map((row, i) => {
    const isCurrentUser = String(row._id) === String(userId);
    return { rank: i + 1, name: isCurrentUser ? 'Bạn' : 'Người học ' + (i + 1), score: row.score, quizzes: row.quizzes, isCurrentUser };
  });
  return { rows: mapped.slice(0, 8), currentUser: mapped.find(row => row.isCurrentUser) || null };
}
router.get('/dashboard', auth, async (req, res) => {
  try {
    const userId = req.user.userId;
    const now = new Date();
    const [totalQuizzes, flashcardSets, attempts, week, month, all] = await Promise.all([
      Deck.countDocuments({ userId }),
      FlashcardSet.find({ userId }).select('flashcards').lean(),
      QuizAttempt.find({ userId }).select('deckId correct total score finishedAt').lean(),
      ranking(userId, new Date(now.getTime() - 7 * 86400000)),
      ranking(userId, new Date(now.getTime() - 30 * 86400000)),
      ranking(userId, null)
    ]);
    res.json({
      totalQuizzes,
      totalFlashcards: flashcardSets.reduce((sum, set) => sum + (set.flashcards?.length || 0), 0),
      ...summarize(attempts, now),
      leaderboard: { week, month, all }
    });
  } catch (error) {
    console.error('Lỗi khi lấy dashboard:', error.message);
    res.status(500).json({ message: 'Không thể tải thống kê' });
  }
});
module.exports = router;

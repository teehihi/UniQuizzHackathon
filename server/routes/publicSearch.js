'use strict';

const Deck = require('../models/Deck');
const FlashcardSet = require('../models/FlashcardSet');

// Search text and course codes (including C++, C# and [lab]) are literals.
function literal(term) {
  return new RegExp(term.trim().replace(/[.*+?^$()|[\]\\]/g, '\\$&'), 'i');
}

async function cards(model, type, filter, limit) {
  const quiz = type === 'quiz';
  const rows = await model.aggregate([
    { $match: filter },
    { $sort: { createdAt: -1, _id: -1 } },
    { $limit: limit },
    { $project: {
      title: 1, courseCode: 1, createdAt: 1, userId: 1, type: { $literal: type },
      [quiz ? 'questionCount' : 'cardCount']: { $size: { $ifNull: [quiz ? '$questions' : '$flashcards', []] } }
    } }
  ]);
  return model.populate(rows, { path: 'userId', select: 'fullName -_id' });
}

function publicSearch(type) {
  return async (req, res) => {
    const { q, courseCode = '', limit = '20' } = req.query;
    if (typeof q !== 'string' || !q.trim() || q.length > 200 ||
        typeof courseCode !== 'string' || courseCode.length > 80 ||
        typeof limit !== 'string' || !/^[1-9]\d{0,2}$/.test(limit) || Number(limit) > 100) {
      return res.status(400).json({ message: 'Từ khóa, mã học phần hoặc giới hạn kết quả chưa hợp lệ.' });
    }
    const term = literal(q);
    const filter = { isPublic: true, $or: [{ title: term }, { courseCode: term }] };
    if (courseCode.trim()) filter.courseCode = literal(courseCode);
    try {
      const n = Number(limit);
      const [quizzes, sets] = await Promise.all([
        type === 'flashcard' ? [] : cards(Deck, 'quiz', filter, n),
        type === 'quiz' ? [] : cards(FlashcardSet, 'flashcard', filter, n)
      ]);
      const data = [...quizzes, ...sets].sort((a, b) =>
        b.createdAt - a.createdAt || String(b._id).localeCompare(String(a._id))).slice(0, n);
      const quizCount = data.filter(item => item.type === 'quiz').length;
      res.json({ success: true, data, count: data.length, quizCount, flashcardCount: data.length - quizCount });
    } catch {
      res.status(500).json({ message: 'Không thể tải kết quả tìm kiếm. Vui lòng thử lại.' });
    }
  };
}

module.exports = publicSearch;

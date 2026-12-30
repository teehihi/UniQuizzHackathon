const express = require('express');
const verifyToken = require('./middleware/auth');
const { acceptSource, extract, SourceError } = require('./services/lessonSource');
const mongoose = require('mongoose');

// Import services
const { 
  GenerationError,
  generateQuizFromText, 
  generateWordsFromTopic,
  generateSingleWordFromTopic,
  generateFlashcardsFromText,
  generateLectureFromFile,
  generateMentorResponse,
  listAvailableModels
} = require('./geminiService');

const { synthesizeWithGoogleTranslate } = require('./services/ttsService');
const RAGService = require('./services/ragService');

// Import models
const Deck = require('./models/Deck');
const User = require('./models/User');
const Topic = require('./models/Topic');
const FlashcardSet = require('./models/FlashcardSet');
const Voice = require('./models/voice');
const Lecture = require('./models/Lecture');

const router = express.Router();
const { cleanQuestions } = require('./utils/quizInput');
const publicSearch = require('./routes/publicSearch');

for (const key of ['id', 'topicId']) {
  router.param(key, (req, res, next, id) => {
    if (!mongoose.isObjectIdOrHexString(id)) return res.status(400).json({ message: 'Mã tài liệu không hợp lệ.' });
    next();
  });
}

function generationFailure(res, error) {
  if (error instanceof GenerationError || error instanceof SourceError) {
    return res.status(error.statusCode).json({ message: error.message });
  }
  console.error('Generation request failed', error?.name);
  return res.status(500).json({ message: 'Không thể xử lý yêu cầu. Vui lòng thử lại.' });
}

function nonempty(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function checkedCount(raw, fallback, max) {
  if (raw === undefined) return fallback;
  if (!['string', 'number'].includes(typeof raw) || !/^[1-9]\d*$/.test(String(raw))) return null;
  return Number(raw) <= max ? Number(raw) : null;
}

/* =======================================================
   3. AUTH ROUTES
======================================================= */

// REGISTER
router.post('/auth/register', async (req, res) => {
  try {
    const { email, password, fullName = '' } = req.body || {};
    if (typeof email !== 'string' || email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
        typeof password !== 'string' || typeof fullName !== 'string' || fullName.trim().length > 150) {
      return res.status(400).json({ message: 'Thông tin đăng ký không hợp lệ' });
    }
    if (!process.env.JWT_SECRET) return res.status(503).json({ message: 'Chưa thể đăng ký. Vui lòng thử lại.' });
    if (Buffer.byteLength(password) > 72) return res.status(400).json({ message: 'Mật khẩu tối đa 72 byte UTF-8' });
    if (password.length < 6)
      return res.status(400).json({ message: 'Mật khẩu phải có ít nhất 6 ký tự' });

    const exists = await User.exists({ email: email.trim().toLowerCase() });
    if (exists)
      return res.status(400).json({ message: 'Email này đã được sử dụng' });

    const user = new User({ email: email.trim().toLowerCase(), password, fullName });
    await user.save();

    const token = verifyToken.issueToken(user);

    res.status(201).json({
      message: 'Đăng ký thành công',
      token,
      user: { id: user._id, email: user.email, fullName: user.fullName }
    });
  } catch (error) {
    if (error.code === 11000) return res.status(400).json({ message: 'Email này đã được sử dụng' });
    if (error.name === 'ValidationError') return res.status(400).json({ message: 'Thông tin đăng ký không hợp lệ' });
    res.status(500).json({ message: 'Chưa thể tạo tài khoản. Vui lòng thử lại.' });
  }
});

// LOGIN
router.post('/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password)
      return res.status(400).json({ message: 'Email và mật khẩu là bắt buộc' });

    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user) return res.status(401).json({ message: 'Email hoặc mật khẩu không đúng' });

    const check = await user.comparePassword(password);
    if (!check) return res.status(401).json({ message: 'Email hoặc mật khẩu không đúng' });

    const token = verifyToken.issueToken(user);

    res.json({
      message: 'Đăng nhập thành công',
      token,
      user: { id: user._id, email: user.email, fullName: user.fullName }
    });
  } catch {
    res.status(500).json({ message: 'Chưa thể đăng nhập. Vui lòng thử lại.' });
  }
});

/* =======================================================
   4. CONTENT EXTRACTION ROUTES
======================================================= */

router.post('/extract-content', verifyToken, acceptSource, async (req, res) => {
  try {
    const result = await extract(req.lesson);
    res.json({ success: true, content: result.text, metadata: result.metadata });
  } catch (error) {
    generationFailure(res, error);
  }
});

router.post('/upload', verifyToken, acceptSource, async (req, res) => {
  try {
    const { title, courseCode, questionCount, useRAG, storeDocument, preview } = req.body;
    const count = checkedCount(questionCount, 10, 20);
    if (!count) return res.status(400).json({ message: 'Số câu hỏi AI phải từ 1 đến 20.' });
    if (!nonempty(title) || (courseCode != null && typeof courseCode !== 'string')) {
      return res.status(400).json({ message: 'Tiêu đề hoặc mã học phần không hợp lệ.' });
    }

    const { text, metadata } = await extract(req.lesson);
    const ai = await generateQuizFromText(text, count, {
      template: 'universityExam', difficulty: 3, userId: req.userId,
      useRAG: useRAG === 'true' || useRAG === true,
      customInstructions: 'Tạo quiz cho môn học ' + (courseCode || 'Tổng hợp')
    });
    let questions;
    try {
      questions = cleanQuestions(ai.questions);
    } catch {
      throw new GenerationError();
    }

    const isPreview = preview === 'true' || preview === true || req.query.preview === 'true';
    const data = { title: title.trim(), courseCode: courseCode || 'GENERAL', summary: ai.summary, questions };
    const response = isPreview ? { ...data, preview: true } :
      (await Deck.create({ ...data, userId: req.userId })).toObject();
    response.ragMetadata = ai.ragMetadata || null;
    response.storedDocument = null;
    if (metadata.source === 'title-description') response.sourceNote = metadata.note;
    // Save only a validated generation. A failed optional index must not erase a usable quiz.
    if ((storeDocument === 'true' || storeDocument === true) && !res.destroyed) {
      try {
        const doc = await RAGService.storeDocument(req.userId, data.title, text, {
          fileName: data.title, ...req.lesson.metadata, tags: [courseCode].filter(Boolean)
        });
        response.storedDocument = { id: doc._id, title: doc.title, chunks: doc.metadata?.totalChunks };
      } catch {
        response.storageWarning = 'Đã tạo câu hỏi nhưng chưa lưu được tài liệu vào thư viện.';
      }
    }
    res.status(isPreview ? 200 : 201).json(response);
  } catch (error) {
    generationFailure(res, error);
  }
});

// CREATE DECK (Save verified quiz with user edits)
router.post('/decks', verifyToken, async (req, res) => {
  try {
    const { title, courseCode, summary, questions, isPublic } = req.body;
    if (!title || !title.trim()) {
      return res.status(400).json({ message: 'Thiếu tiêu đề bộ quiz.' });
    }
    if (!Array.isArray(questions) || questions.length === 0) {
      return res.status(400).json({ message: 'Bộ quiz phải có ít nhất 1 câu hỏi.' });
    }

    if (isPublic !== undefined && typeof isPublic !== 'boolean') {
      return res.status(400).json({ message: 'Trạng thái chia sẻ không hợp lệ.' });
    }
    const cleanedQuestions = cleanQuestions(questions);

    const deck = new Deck({
      title: title.trim(),
      courseCode: (courseCode || 'GENERAL').trim(),
      summary: Array.isArray(summary) ? summary : [],
      questions: cleanedQuestions,
      userId: req.userId,
      isPublic: Boolean(isPublic)
    });

    const saved = await deck.save();
    res.status(201).json(saved);
  } catch (error) {
    console.error('Lỗi khi lưu deck:', error);
    res.status(400).json({ message: error.message || 'Lỗi khi lưu bộ quiz.' });
  }
});

// GET ALL DECKS
router.get('/decks', verifyToken, async (req, res) => {
  try {
    const decks = await Deck.find({ userId: new mongoose.Types.ObjectId(req.userId) })
      .sort({ createdAt: -1 });

    res.json(decks);
  } catch {
    res.status(500).json({ message: 'Lỗi server' });
  }
});

// GET SINGLE DECK (Authenticated - for owner)
router.get('/decks/:id', verifyToken, async (req, res) => {
  try {
    const deck = await Deck.findOne({
      _id: req.params.id,
      userId: new mongoose.Types.ObjectId(req.userId)
    });

    if (!deck)
      return res.status(404).json({ message: 'Không tìm thấy deck' });

    res.json(deck);
  } catch {
    res.status(500).json({ message: 'Lỗi server' });
  }
});

// GET PUBLIC DECK (No authentication required - for shared links)
router.get('/decks/public/:id', async (req, res) => {
  try {
    const deck = await Deck.findOne({
      _id: req.params.id,
      isPublic: true
    });

    if (!deck)
      return res.status(404).json({ message: 'Quiz không tồn tại hoặc chưa được chia sẻ công khai' });

    res.json(deck);
  } catch (error) {
    console.error('Error fetching public deck:', error);
    res.status(500).json({ message: 'Lỗi server' });
  }
});

// UPDATE DECK (Authenticated - for owner)
router.put('/decks/:id', verifyToken, async (req, res) => {
  try {
    const deck = await Deck.findOne({
      _id: req.params.id,
      userId: new mongoose.Types.ObjectId(req.userId)
    });

    if (!deck) {
      return res.status(404).json({ message: 'Không tìm thấy deck hoặc bạn không có quyền chỉnh sửa' });
    }

    const { title, courseCode, summary, questions, isPublic } = req.body;
    if (!title || !title.trim()) {
      return res.status(400).json({ message: 'Thiếu tiêu đề bộ quiz.' });
    }
    if (!Array.isArray(questions) || questions.length === 0) {
      return res.status(400).json({ message: 'Bộ quiz phải có ít nhất 1 câu hỏi.' });
    }

    if (isPublic !== undefined && typeof isPublic !== 'boolean') {
      return res.status(400).json({ message: 'Trạng thái chia sẻ không hợp lệ.' });
    }
    const cleanedQuestions = cleanQuestions(questions);

    deck.title = title.trim();
    if (courseCode !== undefined) {
      deck.courseCode = (courseCode || 'GENERAL').trim();
    }
    if (summary !== undefined && Array.isArray(summary)) {
      deck.summary = summary;
    }
    deck.questions = cleanedQuestions;
    if (isPublic !== undefined) {
      deck.isPublic = Boolean(isPublic);
    }

    const updatedDeck = await deck.save();
    res.json(updatedDeck);
  } catch (error) {
    console.error('Lỗi khi cập nhật deck:', error);
    res.status(400).json({ message: error.message || 'Lỗi khi cập nhật bộ quiz.' });
  }
});

// UPDATE DECK PUBLIC STATUS
router.patch('/decks/:id/public', verifyToken, async (req, res) => {
  try {
    const { isPublic } = req.body || {};
    if (typeof isPublic !== 'boolean') return res.status(400).json({ message: 'Trạng thái chia sẻ không hợp lệ.' });
    
    const deck = await Deck.findOne({
      _id: req.params.id,
      userId: new mongoose.Types.ObjectId(req.userId)
    });

    if (!deck)
      return res.status(404).json({ message: 'Không tìm thấy deck' });

    deck.isPublic = isPublic;
    await deck.save();

    res.json({ 
      message: isPublic ? 'Quiz đã được chia sẻ công khai' : 'Quiz đã được đặt về riêng tư',
      deck 
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
});

// DELETE DECK
router.delete('/decks/:id', verifyToken, async (req, res) => {
  try {
    const deck = await Deck.findOne({
      _id: req.params.id,
      userId: new mongoose.Types.ObjectId(req.userId)
    });

    if (!deck)
      return res.status(404).json({ message: 'Không tìm thấy deck để xóa' });

    await Deck.findByIdAndDelete(req.params.id);
    res.json({ message: 'Đã xóa thành công', deletedId: deck._id });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
});

/* =======================================================
   6. TOPICS ROUTES
======================================================= */

router.get('/topics', verifyToken, async (req, res) => {
  try {
    const topics = await Topic.find({
      $or: [{ isSystem: true }, { author: req.userId }]
    }).sort({ isSystem: -1, createdAt: -1 });

    res.json(topics);
  } catch {
    res.status(500).json({ message: 'Lỗi server' });
  }
});

router.get('/topics/:id', verifyToken, async (req, res) => {
  try {
    const topic = await Topic.findOne({ _id: req.params.id, $or: [{ isSystem: true }, { author: req.userId }] });

    if (!topic)
      return res.status(404).json({ message: 'Không có quyền truy cập' });

    res.json(topic);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
});

// CREATE TOPIC BY AI
router.post('/topics/generate', verifyToken, async (req, res) => {
  try {
    const { title } = req.body;

    if (!nonempty(title))
      return res.status(400).json({ message: 'Thiếu title' });

    const ai = await generateWordsFromTopic(title);

    const topic = new Topic({
      title,
      words: ai.words,
      isSystem: false,
      author: req.userId
    });

    const saved = await topic.save();
    res.status(201).json(saved);

  } catch (error) {
    generationFailure(res, error);
  }
});

// Thay đổi endpoint này để CHỈ GỌI AI và trả về word data (KHÔNG LƯU DB)
router.post('/topics/generate-single', verifyToken, async (req, res) => {
  try {
    const { title } = req.body;
    if (!nonempty(title)) {
      return res.status(400).json({ message: 'Thiếu "title" của chủ đề.' });
    }

    const aiWord = await generateSingleWordFromTopic(title);

    if (!aiWord || !aiWord.word || !aiWord.definition || !aiWord.example) {
      throw new Error("AI không trả về dữ liệu từ vựng hợp lệ.");
    }

    // Endpoint này chỉ dùng để gợi ý nghĩa/ví dụ cho client
    res.status(200).json(aiWord); 

  } catch (error) {
    generationFailure(res, error);
  }
});

// Endpoint MỚI: Thêm 1 từ vào Topic đã tồn tại (ĐƯỢC GỌI KHI NHẤN LƯU)
router.post('/topics/:topicId/words', verifyToken, async (req, res) => {
    try {
        const { topicId } = req.params;
        const { word, definition, example } = req.body;

        if (!nonempty(word) || !nonempty(definition) || (example != null && typeof example !== 'string')) {
            return res.status(400).json({ message: 'Từ và Định nghĩa là bắt buộc.' });
        }

        const currentUserId = new mongoose.Types.ObjectId(req.userId);

        // Tìm topic (chỉ cho phép author sửa)
        const topic = await Topic.findOne({ 
            _id: topicId,
            author: currentUserId 
        });

        if (!topic) {
            return res.status(404).json({ message: 'Không tìm thấy Topic hoặc bạn không có quyền sửa.' });
        }

        // Tạo đối tượng từ mới
        const newWordEntry = { 
            word: word.trim(), 
            definition: definition.trim(), 
            example: example ? example.trim() : ''
        };

        // Thêm từ mới vào mảng 'words'
        topic.words.push(newWordEntry);
        await topic.save();

        console.log(` Đã thêm từ '${word}' vào Topic ID: ${topicId}`);
        res.status(200).json(topic);

    } catch (error) {
        console.error('Lỗi khi thêm từ vào topic:', error);
        res.status(500).json({ message: 'Lỗi server: ' + error.message });
    }
});

/* =======================================================
   7. FLASHCARDS ROUTES
======================================================= */

// AI generate flashcards (Hỗ trợ multi-format)
router.post('/flashcards/generate', verifyToken, acceptSource, async (req, res) => {
  try {
    const { title, courseCode } = req.body;
    const count = checkedCount(req.body.count, 20, 50);
    if (!count || count < 8) return res.status(400).json({ message: 'Số thẻ phải từ 8 đến 50.' });
    if (!nonempty(title) || (courseCode != null && typeof courseCode !== 'string')) {
      return res.status(400).json({ message: 'Tiêu đề hoặc mã học phần không hợp lệ.' });
    }
    const { text } = await extract(req.lesson);
    const { flashcards } = await generateFlashcardsFromText(text, { count });
    const set = await FlashcardSet.create({
      title: title.trim(), courseCode: courseCode || '', flashcards, userId: req.userId
    });
    res.status(201).json(set);
  } catch (error) {
    generationFailure(res, error);
  }
});

// Tạo flashcard set thủ công
router.post('/flashcards', verifyToken, async (req, res) => {
  console.log('Đã nhận request POST /api/flashcards...');
  try {
    const { title, courseCode = '', flashcards } = req.body || {};
    if (typeof title !== 'string' || !title.trim() || typeof courseCode !== 'string') {
      return res.status(400).json({ message: 'Tiêu đề hoặc mã học phần không hợp lệ.' });
    }
    if (!Array.isArray(flashcards) || !flashcards.length || flashcards.some(fc =>
      typeof fc?.front !== 'string' || !fc.front.trim() || typeof fc.back !== 'string' || !fc.back.trim())) {
      return res.status(400).json({ message: 'Vui lòng nhập đủ hai mặt của mỗi thẻ.' });
    }
    const cleaned = flashcards.map(fc => ({
      front: fc.front.trim(), back: fc.back.trim(),
      hint: typeof fc.hint === 'string' ? fc.hint.trim() : undefined,
      tags: Array.isArray(fc.tags) ? fc.tags.filter(tag => typeof tag === 'string') : undefined
    }));
    const setDoc = await FlashcardSet.create({
      title: title.trim(), courseCode: courseCode.trim(), flashcards: cleaned, userId: req.userId
    });
    console.log(' Tạo flashcard set thủ công thành công! ID:', setDoc._id);
    return res.status(201).json(setDoc);
  } catch (e) {
    console.error('Lỗi POST /api/flashcards:', e);
    return res.status(500).json({ message: 'Lỗi nội bộ: ' + e.message });
  }
});

// Danh sách flashcard sets
router.get('/flashcards', verifyToken, async (req, res) => {
  try {
    const currentUserId = new mongoose.Types.ObjectId(req.userId);
    
    // Chỉ tìm các set CÓ userId khớp
    const sets = await FlashcardSet.find({
        userId: currentUserId 
    }).sort({ createdAt: -1 });
    
    console.log(` Flashcards fetched for User ID: ${req.userId}. Count: ${sets.length}`);
    
    res.json(sets);
  } catch (error) {
     console.error('❌ Lỗi khi lấy danh sách flashcard sets:', error);
     res.status(500).json({ message: 'Lỗi server' });
  }
});

// Chi tiết 1 set
router.get('/flashcards/:id', verifyToken, async (req, res) => {
    try {
        const set = await FlashcardSet.findOne({ _id: req.params.id, userId: req.userId });

        if (!set) {
            return res.status(404).json({ message: 'Không tìm thấy bộ Flashcard này.' });
        }
        
        res.json(set);
    } catch (error) {
        console.error('Lỗi khi lấy chi tiết Flashcard Set:', error);
        res.status(500).json({ message: 'Lỗi server khi truy vấn chi tiết Flashcard Set.' });
    }
});

// GET PUBLIC FLASHCARD SET (No authentication required - for shared links)
router.get('/flashcards/public/:id', async (req, res) => {
  try {
    const set = await FlashcardSet.findOne({
      _id: req.params.id,
      isPublic: true
    });

    if (!set)
      return res.status(404).json({ message: 'Flashcard set không tồn tại hoặc chưa được chia sẻ công khai' });

    res.json(set);
  } catch (error) {
    console.error('Error fetching public flashcard set:', error);
    res.status(500).json({ message: 'Lỗi server' });
  }
});

// UPDATE FLASHCARD SET PUBLIC STATUS
router.patch('/flashcards/:id/public', verifyToken, async (req, res) => {
  try {
    const { isPublic } = req.body || {};
    if (typeof isPublic !== 'boolean') return res.status(400).json({ message: 'Trạng thái chia sẻ không hợp lệ.' });
    
    const set = await FlashcardSet.findOne({
      _id: req.params.id,
      userId: new mongoose.Types.ObjectId(req.userId)
    });

    if (!set)
      return res.status(404).json({ message: 'Không tìm thấy flashcard set' });

    set.isPublic = isPublic;
    await set.save();

    res.json({ 
      message: isPublic ? 'Flashcard set đã được chia sẻ công khai' : 'Flashcard set đã được đặt về riêng tư',
      set 
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
});

// Xóa 1 set flashcard
router.delete('/flashcards/:id', verifyToken, async (req, res) => {
    try {
        const setDoc = await FlashcardSet.findOne({ 
            _id: req.params.id, 
            userId: new mongoose.Types.ObjectId(req.userId) 
        });
        if (!setDoc) return res.status(404).json({ message: 'Không tìm thấy bộ flashcard để xóa' });
        
        await FlashcardSet.findByIdAndDelete(req.params.id);
        console.log(' Đã xóa flashcard set:', setDoc._id);
        res.json({ message: 'Đã xóa flashcard set thành công', deletedId: setDoc._id });
    } catch (error) {
        res.status(500).json({ message: 'Lỗi server: ' + error.message });
    }
});

/* =======================================================
   8. MENTOR + LECTURE ROUTES
======================================================= */

const { createLectureAnalysis } = require('./services/lectureAnalysis');
const analyzeLecture = createLectureAnalysis({
  findPrevious: (userId, digest) => Lecture.findOne({
    userId, 'metadata.analysisFingerprint': digest
  }).sort({ createdAt: -1 }).select('title sections').lean(),
  extract: (input, format) => extract({ input, format }),
  generate: (text) => generateLectureFromFile(text),
});
// Upload tài liệu → sinh bài giảng (Hỗ trợ multi-format) + Lưu lịch sử
router.post('/mentor/upload', verifyToken, acceptSource, async (req, res) => {
  const started = Date.now();
  try {
    const { input, format, sourceInfo, digestInput, reuse = true } = req.lesson;
    const { ai, digest, cacheHit, timing, extractedLength } = await analyzeLecture({
      userId: req.userId, input, format, reuse, digestInput
    });
    if (!reuse) sourceInfo.size = extractedLength;
    const saveStart = Date.now();
    const lecture = new Lecture({
      userId: req.userId,
      title: ai.title,
      sections: ai.sections,
      sourceFile: sourceInfo,
      metadata: {
        ...(digest ? { analysisFingerprint: digest } : {}),
        totalSections: ai.sections.length,
        estimatedDuration: Math.ceil(ai.sections.length * 2),
        language: 'vi'
      }
    });
    await lecture.save();
    console.info('[Lecture Upload] timing', {
      format, cacheHit, ...timing, saveMs: Date.now() - saveStart, totalMs: Date.now() - started
    });
    res.status(201).json({ ...ai, _id: lecture._id, createdAt: lecture.createdAt });
  } catch (error) {
    generationFailure(res, error);
  }
});

// Lấy danh sách lịch sử bài giảng
router.get('/mentor/lectures', verifyToken, async (req, res) => {
  try {
    const { limit = 20, skip = 0 } = req.query;
    
    const lectures = await Lecture.find({ userId: req.userId })
      .sort({ lastAccessedAt: -1 })
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .select('title createdAt lastAccessedAt accessCount metadata sourceFile');

    const total = await Lecture.countDocuments({ userId: req.userId });

    res.json({
      lectures,
      total,
      hasMore: total > parseInt(skip) + lectures.length
    });
  } catch (error) {
    console.error('[Get Lectures] Error:', error);
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
});

// Lấy chi tiết 1 bài giảng
router.get('/mentor/lectures/:id', verifyToken, async (req, res) => {
  try {
    const lecture = await Lecture.findOne({
      _id: req.params.id,
      userId: req.userId
    });

    if (!lecture) {
      return res.status(404).json({ message: 'Không tìm thấy bài giảng' });
    }

    // Cập nhật lần truy cập
    await lecture.markAccessed();

    res.json(lecture);
  } catch (error) {
    console.error('[Get Lecture Detail] Error:', error);
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
});

// Xóa bài giảng
router.delete('/mentor/lectures/:id', verifyToken, async (req, res) => {
  try {
    const lecture = await Lecture.findOne({
      _id: req.params.id,
      userId: req.userId
    });

    if (!lecture) {
      return res.status(404).json({ message: 'Không tìm thấy bài giảng' });
    }

    await Lecture.findByIdAndDelete(req.params.id);
    console.log(` Deleted lecture: ${lecture._id}`);

    res.json({ message: 'Đã xóa bài giảng thành công', deletedId: lecture._id });
  } catch (error) {
    console.error('[Delete Lecture] Error:', error);
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
});

// Mentor Chat
router.post('/mentor/chat', verifyToken, async (req, res) => {
  try {
    const { question, lectureContext } = req.body;

    if (!nonempty(question) || question.length > 4000 ||
        (lectureContext != null && typeof lectureContext !== 'string')) {
      return res.status(400).json({ message: 'Câu hỏi hoặc ngữ cảnh không hợp lệ.' });
    }
    const { answer } = await generateMentorResponse(question.trim(), lectureContext || '');
    res.json({ response: answer });
  } catch (error) {
    generationFailure(res, error);
  }
});

/* =======================================================
   9. VOICE CONFIG + TTS ROUTES
======================================================= */

// Get voice config
router.get('/mentor/voice-config', verifyToken, async (req, res) => {
  try {
    let v = await Voice.findOne({ userId: req.userId });

    if (!v) {
      v = new Voice({
        userId: req.userId,
        engine: azureTTSService.getConfig() ? 'azure' : vieNeuTTSService.isAvailable() ? 'vieneu' : 'web-speech',
        gender: 'female',
        language: 'vi',
        voiceName: '',
        rate: 1.0,
        pitch: 1.0,
        volume: 1.0
      });
      await v.save();
    }

    res.json(v);
  } catch (e) {
    res.status(500).json({ message: 'Lỗi server: ' + e.message });
  }
});

// Update voice config
router.put('/mentor/voice-config', verifyToken, async (req, res) => {
  try {
    const { engine, gender, language, voiceName, rate, pitch, volume } = req.body;
    if (engine === 'azure' && voiceName && !azureTTSService.isVoiceAllowed(voiceName)) {
      return res.status(400).json({ message: 'Giọng đọc không hợp lệ.' });
    }

    let v = await Voice.findOne({ userId: req.userId });
    if (!v) v = new Voice({ userId: req.userId });

    if (engine !== undefined) v.engine = engine;
    if (gender !== undefined) v.gender = gender;
    if (language !== undefined) v.language = language;
    if (voiceName !== undefined) v.voiceName = voiceName;
    if (rate !== undefined) v.rate = rate;
    if (pitch !== undefined) v.pitch = pitch;
    if (volume !== undefined) v.volume = volume;

    await v.save();
    res.json(v);

  } catch (e) {
    res.status(500).json({ message: 'Lỗi server: ' + e.message });
  }
});

// TTS generate - Google Translate (Fallback)
router.post('/mentor/tts/synthesize', verifyToken, async (req, res) => {
  try {
    const { text, options } = req.body;

    if (!text)
      return res.status(400).json({ message: 'Thiếu text' });

    const maxLength = 5000;
    const processedText =
      text.length > maxLength ? text.substring(0, maxLength) : text;

    const opts = {
      language: options?.language || 'vi',
      gender: options?.gender || 'female',
      rate: options?.rate || 1.0,
      volume: options?.volume || 1.0
    };

    const audio = await synthesizeWithGoogleTranslate(processedText, opts);

    const buffer = Buffer.isBuffer(audio)
      ? audio
      : Buffer.from(audio);

    res.setHeader('Content-Type', 'audio/webm');
    res.setHeader('Content-Length', buffer.length);

    res.send(buffer);

  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
});

// Optional Azure Speech service (select the F0 pricing tier in Azure).
const azureTTSService = require('./services/azureTTSService');

router.post('/mentor/tts/azure-synthesize', verifyToken, async (req, res) => {
  const { text, voiceId = azureTTSService.VOICE } = req.body || {};
  if (!azureTTSService.isVoiceAllowed(voiceId)) {
    return res.status(400).json({ message: 'Giọng đọc không hợp lệ.', fallback: true });
  }
  if (typeof text !== 'string' || !text.trim() || text.length > azureTTSService.MAX_TEXT_LENGTH) {
    return res.status(400).json({ message: 'Nội dung đọc không hợp lệ (tối đa 5000 ký tự).', fallback: true });
  }
  if (!azureTTSService.getConfig()) {
    return res.status(503).json({ message: 'Azure Speech chưa được cấu hình.', fallback: true });
  }
  try {
    const audio = await azureTTSService.synthesizeSpeech(text, { voiceId });
    res.set({ 'Content-Type': 'audio/mpeg', 'Content-Length': audio.length, 'Cache-Control': 'private, no-store' });
    res.send(audio);
  } catch {
    res.status(503).json({ message: 'Azure Speech tạm thời không khả dụng.', fallback: true });
  }
});

// Dedicated vocabulary pronunciation: fixed English neural voices; no
// Vietnamese Mentor settings or implicit provider/device fallback.
const vocabularyTTS = require('./services/vocabularyTTSService');
router.post('/vocabulary/tts', verifyToken, async (req, res) => {
  if (!azureTTSService.getConfig()) return res.status(503).json({ message: 'Giọng đọc chuẩn tạm thời chưa khả dụng.' });
  try {
    const audio = await vocabularyTTS.pronounce(req.userId, req.body);
    res.set({ 'Content-Type': 'audio/mpeg', 'Content-Length': audio.length, 'Cache-Control': 'private, no-store' });
    res.send(audio);
  } catch (error) {
    if (error.status === 400 || error.status === 429) return res.status(error.status).json({ message: error.message });
    return res.status(503).json({ message: 'Giọng đọc chuẩn tạm thời không khả dụng. Vui lòng thử lại.' });
  }
});

// Optional Vietnamese-first TTS; the server chooses the voice and endpoint.
const vieNeuTTSService = require('./services/vieneuTTSService');

router.post('/mentor/tts/vieneu-synthesize', verifyToken, async (req, res) => {
  const { text } = req.body || {};
  if (typeof text !== 'string' || !text.trim() || text.length > vieNeuTTSService.MAX_TEXT_LENGTH) {
    return res.status(400).json({ message: 'Nội dung đọc không hợp lệ (tối đa 5000 ký tự).', fallback: true });
  }
  if (!vieNeuTTSService.isAvailable()) {
    return res.status(503).json({ message: 'VieNeu TTS chưa được cấu hình.', fallback: true });
  }
  try {
    const audio = await vieNeuTTSService.synthesizeSpeech(text);
    res.set({
      'Content-Type': 'audio/wav',
      'Content-Length': audio.length,
      'Cache-Control': 'private, no-store',
    });
    res.send(audio);
  } catch {
    // Do not expose upstream addresses, credentials, content or provider response.
    res.status(503).json({ message: 'VieNeu TTS tạm thời không khả dụng.', fallback: true });
  }
});

// TTS generate - Google Cloud TTS (Premium)
const googleTTSService = require('./services/googleTTSService');

router.post('/mentor/tts/google-synthesize', verifyToken, async (req, res) => {
  try {
    const { text, options } = req.body;

    if (typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ message: 'Text is required' });
    }

    // Kiểm tra Google Cloud TTS có sẵn không
    if (!googleTTSService.isAvailable()) {
      return res.status(503).json({ 
        message: 'Google Cloud TTS not available. Please check credentials.',
        fallback: true 
      });
    }

    const maxLength = 5000;
    const processedText = text.length > maxLength ? text.substring(0, maxLength) : text;

    // Cấu hình TTS với SSML để giọng truyền cảm hơn
    const ttsOptions = {
      language: options?.language || 'vi-VN',
      gender: options?.gender || 'FEMALE',
      voiceName: options?.voiceName || null,
      rate: options?.rate || 1.0,
      pitch: options?.pitch || 0.0,
      volume: options?.volume || 0.0,
      useSSML: true, // Bật SSML để giọng đọc tự nhiên và truyền cảm hơn
    };

    // Synthesize với Google Cloud TTS
    const audioBuffer = await googleTTSService.synthesizeSpeech(processedText, ttsOptions);

    // Trả về audio
    res.set({
      'Content-Type': 'audio/mpeg',
      'Content-Length': audioBuffer.length,
      'Cache-Control': 'private, no-store',
    });
    res.send(audioBuffer);
  } catch (error) {
    console.error('❌ Google Cloud TTS Error:', error);
    res.status(500).json({
      message: 'Lỗi khi tạo giọng đọc',
      error: error.message,
      fallback: true // Client có thể fallback về Google Translate TTS
    });
  }
});

// Lấy danh sách giọng đọc
router.get('/mentor/tts/voices', verifyToken, async (req, res) => {
  try {
    if (!googleTTSService.isAvailable()) {
      return res.status(503).json({ 
        message: 'Google Cloud TTS not available',
        voices: [] 
      });
    }

    const { language = 'vi-VN' } = req.query;
    const voices = await googleTTSService.listVoices(language);
    
    // Sắp xếp: WaveNet/Neural2 trước, Standard sau
    const sortedVoices = voices.sort((a, b) => {
      const aScore = a.name.includes('Wavenet') ? 3 : a.name.includes('Neural') ? 2 : 1;
      const bScore = b.name.includes('Wavenet') ? 3 : b.name.includes('Neural') ? 2 : 1;
      return bScore - aScore;
    });

    res.json({ 
      voices: sortedVoices,
      count: sortedVoices.length 
    });
  } catch (error) {
    console.error('❌ Error listing voices:', error);
    res.status(500).json({ 
      message: 'Lỗi khi lấy danh sách giọng',
      error: error.message 
    });
  }
});

// Kiểm tra trạng thái Google Cloud TTS
router.get('/mentor/tts/status', verifyToken, (req, res) => {
  const isAvailable = googleTTSService.isAvailable();
  const vieNeuConfig = vieNeuTTSService.getConfig();
  const azureConfig = azureTTSService.getConfig();
  res.json({
    googleCloudTTS: isAvailable,
    azureTTS: Boolean(azureConfig),
    azureVoice: azureConfig?.voice || null,
    azureVoices: azureConfig ? azureTTSService.VOICES.map(({ id, label }) => ({ id, label })) : [],
    googleDefaultVoice: googleTTSService.getRecommendedVoice('vi-VN', 'FEMALE'),
    vieNeuTTS: Boolean(vieNeuConfig),
    vieNeuVoice: vieNeuConfig?.voice || null,
    fallbackTTS: true, // Legacy endpoint is registered; availability not probed.
    message: vieNeuConfig ? 'VieNeu TTS is configured' : azureConfig ? 'Azure Speech is configured' : isAvailable 
      ? 'Google Cloud TTS is available' 
      : 'No server TTS provider configured; browser and explicit legacy options are separate'
  });
});

/* =======================================================
   10. DEBUG ROUTES
======================================================= */

router.get('/test', (req, res) => {
  res.json({ status: 'OK', message: 'API Routes đang chạy!' });
});

router.get('/debug/models', async (req, res) => {
  const models = await listAvailableModels();
  res.json(models);
});

/* =======================================================
   11. SEARCH ROUTES - TÌM KIẾM QUIZ CÔNG KHAI
======================================================= */

router.get('/search/quizzes', publicSearch('quiz'));
router.get('/search/flashcards', publicSearch('flashcard'));
router.get('/search/all', publicSearch('all'));

// User Dashboard Routes
const userRoutes = require('./routes/userRoutes');
router.use('/user', userRoutes);

// Profile Routes
const profileRoutes = require('./routes/profileRoutes');
router.use('/profile', profileRoutes);

// Room Routes
const roomRoutes = require('./routes/roomRoutes');
router.use('/rooms', roomRoutes);

// Email Verification Routes - DISABLED (OTP feature not ready)
// TODO: Enable when email service is configured
// const emailRoutes = require('./routes/emailRoutes');
// router.use('/email', emailRoutes);

/* =======================================================
   RAG (Retrieval-Augmented Generation) ENDPOINTS
======================================================= */

// Import validation middleware and error handler
const {
  validateSearchQuery,
  validatePagination,
  validateSearchOptions,
  validateAdvancedSearch,
  validateUserId,
  validateSuggestionRequest,
  validateFeedbackRequest,
  validateClickRequest,
  createRateLimiter
} = require('./middleware/searchValidation');

const { errorHandler } = require('./utils/errorHandler');
const { searchLogger } = require('./utils/searchLogger');
const { InputValidator } = require('./utils/errorHandler');

// Rate limiting for search operations
const searchRateLimit = createRateLimiter(60, 60000); // 60 requests per minute
const suggestionRateLimit = createRateLimiter(120, 60000); // 120 requests per minute for suggestions

// Lấy danh sách documents của user
router.get('/rag/documents', 
  verifyToken, 
  validateUserId,
  validatePagination,
  validateSearchOptions,
  searchRateLimit,
  errorHandler.wrapAsync(async (req, res) => {
    const { fileType, search, sortBy = 'createdAt' } = req.query;
    if (fileType && (typeof fileType !== 'string' || !['txt', 'docx', 'pdf', 'pptx', 'url', 'youtube'].includes(fileType))) {
      return res.status(400).json({ message: 'Loại tài liệu không hợp lệ.' });
    }
    if (!['createdAt', 'updatedAt', 'title', 'fileType'].includes(sortBy)) {
      return res.status(400).json({ message: 'Sắp xếp không hợp lệ.' });
    }
    const { page, limit } = req.validatedPagination;
    
    const result = await RAGService.getUserDocuments(req.validatedUserId, {
      ...req.validatedOptions,
      page,
      limit,
      fileType,
      search,
      sortBy
    });
    
    res.json({
      success: true,
      documents: result.items,
      pagination: result.pagination
    });
  })
);

// Tìm kiếm documents với enhanced filtering
router.get('/rag/search', 
  verifyToken,
  validateUserId,
  validateSearchQuery,
  validatePagination,
  validateSearchOptions,
  searchRateLimit,
  errorHandler.wrapAsync(async (req, res) => {
    const { highlightTerms = true } = req.validatedOptions;
    const { page, limit } = req.validatedPagination;
    
    const startTime = Date.now();
    
    const documents = await RAGService.searchDocuments(req.validatedUserId, req.validatedQuery, {
      ...req.validatedOptions,
      page,
      limit,
      highlightTerms
    });
    
    const responseTime = Date.now() - startTime;
    
    // Record search in history for suggestions (async, don't wait)
    suggestionEngine.recordSearch(req.validatedUserId, req.validatedQuery, documents, {
      ...req.validatedOptions,
      page,
      limit
    }, {
      strategy: req.validatedOptions.searchStrategies ? req.validatedOptions.searchStrategies[0] : 'exact',
      responseTime,
      userAgent: req.get('User-Agent'),
      ipAddress: req.ip || req.connection.remoteAddress
    }).catch(error => {
      searchLogger.error('Failed to record search history', { 
        error: error.message,
        userId: req.validatedUserId,
        query: req.validatedQuery
      });
    });
    
    res.json({
      success: true,
      documents: documents.items || documents,
      pagination: documents.pagination,
      searchMetrics: {
        responseTime,
        query: req.validatedQuery,
        totalResults: documents.pagination?.totalItems ?? documents.items?.length ?? 0
      }
    });
  })
);

// Advanced search with boolean operators and enhanced filters
router.post('/rag/search/advanced', 
  verifyToken,
  validateUserId,
  validateAdvancedSearch,
  searchRateLimit,
  errorHandler.wrapAsync(async (req, res) => {
    const startTime = Date.now();
    
    const documents = await RAGService.advancedSearch(req.validatedUserId, req.validatedQuery, {
      ...req.validatedOptions,
      limit: req.validatedLimit,
      sortBy: req.validatedSortBy,
      sortOrder: req.validatedSortOrder,
      dateRange: req.validatedDateRange
    });
    
    const responseTime = Date.now() - startTime;
    
    // Record search in history for suggestions (async, don't wait)
    suggestionEngine.recordSearch(req.validatedUserId, req.validatedQuery, documents, {
      ...req.validatedOptions,
      limit: req.validatedLimit,
      dateRange: req.validatedDateRange
    }, {
      strategy: 'advanced',
      responseTime,
      userAgent: req.get('User-Agent'),
      ipAddress: req.ip || req.connection.remoteAddress
    }).catch(error => {
      searchLogger.error('Failed to record advanced search history', { 
        error: error.message,
        userId: req.validatedUserId,
        query: req.validatedQuery
      });
    });
    
    res.json({
      success: true,
      documents,
      query: {
        original: req.validatedQuery,
        parsed: RAGService.parseAdvancedQuery(req.validatedQuery)
      },
      appliedFilters: {
        ...req.validatedOptions,
        totalFilters: Object.values(req.validatedOptions).filter(f => 
          f && (Array.isArray(f) ? f.length > 0 : Object.keys(f).length > 0)
        ).length
      },
      searchMetrics: {
        responseTime,
        totalResults: documents.pagination?.totalItems ?? documents.items?.length ?? 0
      }
    });
  })
);

// Lấy context liên quan cho một query
router.post('/rag/context', 
  verifyToken,
  validateUserId,
  errorHandler.wrapAsync(async (req, res) => {
    const { query, maxChunks = 5, maxContextLength = 3000, includePublic = false } = req.body;
    
    if (typeof includePublic !== 'boolean') {
      return res.status(400).json({ message: 'Tùy chọn tìm tài liệu công khai không hợp lệ.' });
    }
    if (!query) {
      return res.status(400).json({ 
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Query is required',
          field: 'query'
        }
      });
    }
    
    // Validate query
    const validatedQuery = InputValidator.validateSearchQuery(query);
    
    // Validate numeric parameters
    const validatedMaxChunks = Math.min(Math.max(parseInt(maxChunks) || 5, 1), 20);
    const validatedMaxContextLength = Math.min(Math.max(parseInt(maxContextLength) || 3000, 100), 10000);
    
    const result = await RAGService.getRelevantContext(req.validatedUserId, validatedQuery, {
      maxChunks: validatedMaxChunks,
      maxContextLength: validatedMaxContextLength,
      includePublic: Boolean(includePublic)
    });
    
    res.json({
      success: true,
      ...result
    });
  })
);

// Xóa document
router.delete('/rag/documents/:id', 
  verifyToken,
  validateUserId,
  errorHandler.wrapAsync(async (req, res) => {
    const documentId = req.params.id;
    
    // Validate document ID format
    if (!/^[0-9a-fA-F]{24}$/.test(documentId)) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid document ID format',
          field: 'documentId'
        }
      });
    }
    
    const Document = require('./models/Document');
    
    const document = await Document.findOne({
      _id: documentId,
      userId: req.validatedUserId
    });
    
    if (!document) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Document not found or access denied'
        }
      });
    }
    
    await RAGService.deleteDocument(documentId, req.validatedUserId);
    suggestionEngine.clearCacheForUser(req.validatedUserId);
    
    // Log document deletion
    searchLogger.info('Document deleted', {
      documentId,
      userId: req.validatedUserId,
      title: document.title
    });
    
    res.json({
      success: true,
      message: 'Document deleted successfully',
      documentId
    });
  })
);

// Cập nhật document (title, tags, isPublic)
router.put('/rag/documents/:id', 
  verifyToken,
  validateUserId,
  errorHandler.wrapAsync(async (req, res) => {
    const documentId = req.params.id;
    const { title, tags, isPublic } = req.body;
    
    // Validate document ID format
    if (!/^[0-9a-fA-F]{24}$/.test(documentId)) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid document ID format',
          field: 'documentId'
        }
      });
    }
    
    // Validate title if provided
    if (title !== undefined) {
      if (typeof title !== 'string' || title.trim().length === 0) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Title must be a non-empty string',
            field: 'title'
          }
        });
      }
      
      if (title.length > 200) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Title is too long (max 200 characters)',
            field: 'title'
          }
        });
      }
    }
    
    // Validate tags if provided
    if (tags !== undefined) {
      if (!Array.isArray(tags)) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Tags must be an array',
            field: 'tags'
          }
        });
      }
      
      if (tags.length > 20) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Too many tags (max 20)',
            field: 'tags'
          }
        });
      }
    }
    
    const Document = require('./models/Document');
    
    const document = await Document.findOne({
      _id: documentId,
      userId: req.validatedUserId
    });
    
    if (!document) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Document not found or access denied'
        }
      });
    }
    
    if (isPublic !== undefined && typeof isPublic !== 'boolean') {
      return res.status(400).json({ message: 'Trạng thái chia sẻ phải là giá trị đúng hoặc sai.' });
    }
    const updated = await RAGService.updateDocument(documentId, {
      title: title?.trim(),
      tags: tags?.filter(tag => typeof tag === 'string').map(tag => tag.trim()).filter(Boolean),
      isPublic
    }, req.validatedUserId);

    suggestionEngine.clearCacheForUser(req.validatedUserId);
    // Log document update
    searchLogger.info('Document updated', {
      documentId,
      userId: req.validatedUserId,
      updates: { title: title !== undefined, tags: tags !== undefined, isPublic: isPublic !== undefined }
    });
    
    res.json({
      success: true,
      document: updated
    });
  })
);

// Nâng cấp mentor response với RAG
router.post('/mentor/chat-rag', 
  verifyToken,
  validateUserId,
  errorHandler.wrapAsync(async (req, res) => {
    const { question, lectureId, useRAG = true } = req.body;
    if (typeof useRAG !== 'boolean') {
      return res.status(400).json({ message: 'Tùy chọn RAG không hợp lệ.' });
    }
    
    if (!question) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Question is required',
          field: 'question'
        }
      });
    }
    
    // Validate question
    const validatedQuestion = InputValidator.validateSearchQuery(question);
    
    // Validate lecture ID if provided
    if (lectureId && !/^[0-9a-fA-F]{24}$/.test(lectureId)) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid lecture ID format',
          field: 'lectureId'
        }
      });
    }
    
    // Lấy lecture context nếu có
    let lectureContext = '';
    if (lectureId) {
      const lecture = await Lecture.findOne({
        _id: lectureId,
        userId: req.validatedUserId
      });
      
      if (!lecture) return res.status(404).json({ message: 'Không tìm thấy bài giảng.' });
      if (lecture) {
        lectureContext = lecture.sections
          .map(section => `${section.title}: ${section.content}`)
          .join('\n\n');
        
        // Mark lecture as accessed
        await lecture.markAccessed();
      }
    }
    
    // Generate response với RAG
    let response;
    try {
      response = await generateMentorResponse(validatedQuestion, lectureContext, {
        userId: req.validatedUserId, useRAG: useRAG === true,
        customInstructions: 'Trả lời như một giảng viên thân thiện, dễ hiểu.'
      });
    } catch (error) {
      return generationFailure(res, error);
    }

    // Log mentor interaction
    searchLogger.info('Mentor chat interaction', {
      userId: req.validatedUserId,
      questionLength: validatedQuestion.length,
      lectureId,
      useRAG: Boolean(useRAG)
    });
    
    res.json({
      success: true,
      ...response
    });
  })
);

/* =======================================================
   RAG SEARCH SUGGESTIONS AND HISTORY ENDPOINTS
======================================================= */

const SuggestionEngine = require('./utils/suggestionEngine');
const SearchHistory = require('./models/SearchHistory');

// Initialize suggestion engine
const suggestionEngine = new SuggestionEngine({
  maxSuggestions: 10,
  minQueryLength: 1,
  cacheTimeout: 5 * 60 * 1000 // 5 minutes
});

// Get real-time search suggestions (Requirements 3.1, 3.2, 3.5)
router.get('/rag/search/suggestions', 
  verifyToken,
  validateUserId,
  validateSuggestionRequest,
  suggestionRateLimit,
  errorHandler.wrapAsync(async (req, res) => {
    const suggestions = await suggestionEngine.getSuggestions(req.validatedUserId, req.validatedPartialQuery, {
      maxSuggestions: req.validatedLimit,
      includeContentSuggestions: req.validatedIncludeContent,
      includeHistorySuggestions: req.validatedIncludeHistory,
      includeRecentSearches: req.validatedIncludeRecent,
      timeWindow: req.validatedTimeWindow
    });
    
    res.json({
      success: true,
      query: req.validatedPartialQuery,
      suggestions: suggestions.map(s => ({
        text: s.text,
        type: s.type,
        source: s.source,
        frequency: s.frequency,
        relevanceScore: s.relevanceScore
      })),
      count: suggestions.length,
      cached: false // Could implement cache hit detection
    });
  })
);

// Get user search history (Requirement 3.4)
router.get('/rag/search/history', 
  verifyToken,
  validateUserId,
  validatePagination,
  errorHandler.wrapAsync(async (req, res) => {
    const { timeWindow } = req.query;
    const { page, limit } = req.validatedPagination;
    
    // Validate time window
    let validatedTimeWindow = null;
    if (timeWindow) {
      const numericTimeWindow = parseInt(timeWindow);
      if (isNaN(numericTimeWindow) || numericTimeWindow < 1 || numericTimeWindow > 365) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Time window must be between 1 and 365 days',
            field: 'timeWindow'
          }
        });
      }
      validatedTimeWindow = numericTimeWindow;
    }
    
    const skip = (page - 1) * limit;
    
    let query = { userId: req.validatedUserId };
    
    // Add time window filter if provided
    if (validatedTimeWindow) {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - validatedTimeWindow);
      query.createdAt = { $gte: cutoffDate };
    }
    
    const [history, total] = await Promise.all([
      SearchHistory.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .select('query normalizedQuery createdAt resultCount satisfaction searchFilters searchMetadata')
        .lean(),
      SearchHistory.countDocuments(query)
    ]);
    
    res.json({
      success: true,
      history,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  })
);

// Record search query and results for suggestions (Internal use by search endpoints)
router.post('/rag/search/record', 
  verifyToken,
  validateUserId,
  errorHandler.wrapAsync(async (req, res) => {
    const { 
      query,
      resultCount,
      searchFilters = {},
      searchMetadata = {}
    } = req.body;
    
    if (!query) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Query is required',
          field: 'query'
        }
      });
    }
    
    // Validate query
    const validatedQuery = InputValidator.validateSearchQuery(query);
    
    // Validate result count
    const validatedResultCount = Math.max(0, parseInt(resultCount) || 0);
    
    // Add request metadata
    const metadata = {
      ...searchMetadata,
      userAgent: req.get('User-Agent'),
      ipAddress: req.ip || req.connection.remoteAddress
    };
    
    const searchHistory = await suggestionEngine.recordSearch(
      req.validatedUserId,
      validatedQuery,
      { length: validatedResultCount }, // Mock results array for count
      searchFilters,
      metadata
    );
    
    res.json({
      success: true,
      searchId: searchHistory._id,
      message: 'Search recorded successfully'
    });
  })
);

// Record click on search result (Requirement 3.3)
router.post('/rag/search/click', 
  verifyToken,
  validateUserId,
  validateClickRequest,
  errorHandler.wrapAsync(async (req, res) => {
    await suggestionEngine.recordClick(
      req.validatedUserId,
      req.validatedQuery,
      req.validatedDocumentId,
      req.validatedPosition
    );
    
    res.json({
      success: true,
      message: 'Click recorded successfully'
    });
  })
);

// Update search satisfaction rating
router.post('/rag/search/feedback', 
  verifyToken,
  validateUserId,
  validateFeedbackRequest,
  errorHandler.wrapAsync(async (req, res) => {
    await suggestionEngine.updateSatisfaction(
      req.validatedUserId,
      req.validatedQuery,
      req.validatedRating
    );
    
    res.json({
      success: true,
      message: 'Feedback recorded successfully'
    });
  })
);

// Get search analytics
router.get('/rag/search/analytics', 
  verifyToken,
  validateUserId,
  errorHandler.wrapAsync(async (req, res) => {
    const { timeWindow = 30 } = req.query;
    
    // Validate time window
    const validatedTimeWindow = Math.min(Math.max(parseInt(timeWindow) || 30, 1), 365);
    
    const analytics = await suggestionEngine.getSearchAnalytics(
      req.validatedUserId,
      validatedTimeWindow
    );
    
    res.json({
      success: true,
      analytics,
      timeWindow: validatedTimeWindow,
      generatedAt: new Date()
    });
  })
);

// Clear suggestion cache (Admin/Debug endpoint)
router.post('/rag/search/clear-cache', 
  verifyToken,
  validateUserId,
  errorHandler.wrapAsync(async (req, res) => {
    suggestionEngine.clearCacheForUser(req.validatedUserId);
    await RAGService.cacheManager.invalidateUserCache(req.validatedUserId);
    res.json({ success: true, message: 'User cache cleared' });
  })
);

// System health endpoint
router.get('/rag/health', 
  verifyToken,
  errorHandler.wrapAsync(async (req, res) => {
    const health = errorHandler.getSystemHealth();
    
    res.json({
      success: true,
      ...health
    });
  })
);

module.exports = router;

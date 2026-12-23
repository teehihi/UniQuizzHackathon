require('dotenv').config();
const { GoogleGenerativeAI } = require('@google/generative-ai');
const { PromptBuilder, ContextManager } = require('./utils/promptBuilder');
const { QuestionValidator, FlashcardValidator } = require('./utils/qualityValidator');
const { HINA_PERSONA } = require('./config/aiPrompts');
const { ensureStandaloneQuiz } = require('./utils/standaloneQuiz');
const RAGService = require('./services/ragService');

// --- Cấu hình provider (Gemini cũ hoặc Meta Muse) ---
const { createAIProvider } = require('./services/aiProvider');
const aiProvider = createAIProvider({
    geminiFactory: key => new GoogleGenerativeAI(key)
});
const { config: aiConfig } = aiProvider;
const GEMINI_API_KEY = aiConfig.keys.gemini;
const AI_ENABLED = Boolean(aiConfig.keys[aiConfig.provider] || aiConfig.keys[aiConfig.fallback]);
const PREFERRED_MODEL = aiProvider.modelFor(aiConfig.provider, 'mentor');
if (!AI_ENABLED) console.warn('[AI] Chưa cấu hình API key; các endpoint AI sẽ báo lỗi.');
console.log(`[AI] Provider: ${aiConfig.provider}; model: ${PREFERRED_MODEL}; complex: ${aiProvider.modelFor(aiConfig.provider, 'quiz')}`);

// Context Manager instance
const contextManager = new ContextManager(4000);

// --- Helpers ---

const jsonGenerationConfig = { responseMimeType: "application/json" };

/**
 * Helper: Trích xuất JSON an toàn từ phản hồi của AI
 */
async function extractJsonFromResponse(response) {
    let textResp = await response.text();
    textResp = textResp.replace(/```json|```/g, '').trim();

    try {
        return JSON.parse(textResp);
    } catch (e) {
        // Thử tìm JSON lồng bên trong
        const match = textResp.match(/\{[\s\S]*\}$/);
        if (match && match[0]) {
            try {
                return JSON.parse(match[0]);
            } catch (e2) {
                console.error('Không thể parse JSON từ AI (lần 2).');
                throw new Error('AI trả về định dạng không parse được JSON (lần 2)');
            }
        }
        console.error('AI trả về không phải JSON.');
        throw new Error('AI trả về định dạng không parse được JSON');
    }
}

/**
 * helper: gọi list models (debug/log)
 */
async function listAvailableModels() {
    try {
    // Nếu AI chưa bật, trả về mảng rỗng (không lỗi) — dùng để debug nhẹ
    if (!AI_ENABLED) return [];
    if (aiConfig.provider === 'meta') {
      return [...new Set([aiConfig.models.meta, aiConfig.models.metaComplex])].map(name => ({ name }));
    }
    if (!GEMINI_API_KEY) return [];

    // Dùng REST API để lấy danh sách models
    const fetch = global.fetch || (await import('node-fetch')).default;
    const url = 'https://generativelanguage.googleapis.com/v1beta/models';
    const r = await fetch(url, { headers: { 'x-goog-api-key': GEMINI_API_KEY }, signal: AbortSignal.timeout(aiConfig.timeout) });

    if (!r.ok) {
      throw new Error(`API call failed with status ${r.status}`);
    }

    const data = await r.json();
    return data.models || [];
    } catch (err) {
        console.warn('Không thể lấy model list:', err.message);
        return [];
    }
}

// --- Hàm Chính ---

/**
 * Hàm 1: generate quiz với RAG + Prompt Engineering
 * @param {string} text - Văn bản nguồn.
 * @param {number} numQuestions - Số lượng câu hỏi cần tạo (mặc định 10).
 * @param {object} options - Tùy chọn: template, difficulty, customInstructions, userId, useRAG
 */
async function generateQuizFromText(text, numQuestions = 10, options = {}) {
    numQuestions = Math.max(1, Math.min(20, parseInt(numQuestions, 10) || 10));

    console.log(`[Quiz Generation] Tạo ${numQuestions} câu hỏi với ${options.useRAG ? 'RAG +' : ''} Prompt Engineering...`);

    let enhancedText = text;
    let ragSources = [];

    // 1. RAG Enhancement - Tìm kiếm context liên quan
    if (options.useRAG && options.userId) {
        try {
            console.log('[RAG] 🔍 Tìm kiếm context liên quan...');
            
            // Tạo search query từ text input
            const searchQuery = text.substring(0, 200); // Lấy 200 ký tự đầu làm query
            
            // Đặt timeout 3.5s tối đa cho RAG để tránh nghẽn CPU và treo server
            const timeoutPromise = new Promise((_, reject) => 
                setTimeout(() => reject(new Error('RAG search timeout (3500ms exceeded)')), 3500)
            );
            
            const ragPromise = RAGService.getRelevantContext(options.userId, searchQuery, {
                maxChunks: 3,
                maxContextLength: 2000,
                includePublic: true
            });

            const ragResult = await Promise.race([ragPromise, timeoutPromise]);
            
            if (ragResult.context) {
                enhancedText = `NGỮ CẢNH LIÊN QUAN:\n${ragResult.context}\n\nNỘI DUNG CHÍNH:\n${text}`;
                ragSources = ragResult.sources;
                
                console.log(`[RAG] ✅ Đã bổ sung context từ ${ragResult.totalChunks} chunks, ${ragSources.length} tài liệu`);
                
                // Cập nhật usage stats
                const documentIds = ragSources.map(s => s.documentId);
                await RAGService.recordDocumentUsage(documentIds, 'quizGenerated');
            } else {
                console.log('[RAG] ⚠️ Không tìm thấy context liên quan, sử dụng text gốc');
            }
        } catch (error) {
            console.error('[RAG] ❌ Lỗi RAG hoặc timeout, fallback về text gốc:', error.message);
        }
    }

    // 2. Build prompt với enhanced text
    const prompt = PromptBuilder.buildQuizPrompt(enhancedText, numQuestions, {
        template: options.template || 'universityExam',
        difficulty: options.difficulty || 3,
        includeFewShot: true,
        customInstructions: options.customInstructions
    });

    // 2. Optimize context nếu quá dài
    const optimizedPrompt = contextManager.optimize(prompt, '');

    let modelName = aiProvider.modelFor(aiConfig.provider, 'quiz');

    try {
        const generation = await aiProvider.generate('quiz', {
            contents: [{ role: "user", parts: [{ text: optimizedPrompt }] }],
            generationConfig: jsonGenerationConfig
        });
        modelName = generation.model;
        console.log(`[Quiz Generation] Sử dụng model: ${modelName}`);

        const jsonData = await extractJsonFromResponse(generation.response);

        if (!jsonData || !Array.isArray(jsonData.summary) || !Array.isArray(jsonData.questions)) {
            throw new Error('Định dạng AI trả về không hợp lệ');
        }

        // Repair source-dependent question wording in one bounded generation,
        // keeping the original answer/options untouched; fail rather than guessing.
        await ensureStandaloneQuiz(jsonData, enhancedText, async repairPrompt => {
            const repaired = await aiProvider.generate('quiz', repairPrompt);
            return extractJsonFromResponse(repaired.response);
        });

        // 3. Validate response quality
        const validation = QuestionValidator.validateQuiz(jsonData);
        
        console.log(`[Quiz Validation] Score: ${validation.summary.averageScore}/100`);
        console.log(`[Quiz Validation] Valid: ${validation.summary.validQuestions}/${validation.summary.totalQuestions}`);

        if (!validation.valid) {
            console.warn('[Quiz Validation] Issues found:', validation.overallIssues);
            
            // 4. Auto-fix common issues
            let fixedCount = 0;
            jsonData.questions = jsonData.questions.map((q, index) => {
                const { fixed, changes, wasFixed } = QuestionValidator.autoFix(q);
                if (wasFixed) {
                    fixedCount++;
                    console.log(`[Auto-Fix] Question ${index + 1}:`, changes);
                }
                return fixed;
            });

            if (fixedCount > 0) {
                console.log(`[Auto-Fix] ✅ Đã sửa ${fixedCount} câu hỏi`);
            }
        } else {
            console.log('[Quiz Validation] ✅ Tất cả câu hỏi hợp lệ');
        }

        // 5. Thêm RAG metadata vào response
        if (options.useRAG && ragSources.length > 0) {
            jsonData.ragMetadata = {
                sourcesUsed: ragSources.length,
                sources: ragSources.map(s => ({
                    title: s.title,
                    fileType: s.fileType
                }))
            };
        }

        return jsonData;
    } catch (error) {
        const errMsg = error?.message || String(error);
        console.error(`[Quiz Generation] ❌ Lỗi (model: ${modelName}):`, errMsg);

        if (/not found|404|invalid api key/i.test(errMsg)) {
            throw new Error(`Model "${modelName}" không khả dụng.`);
        }

        throw new Error('Không thể tạo quiz từ AI: ' + errMsg);
    }
}

async function generateWordsFromTopic(topic) {
  const prompt = `
Tạo 10 từ vựng tiếng Anh quan trọng về chủ đề "${topic}".
YÊU CẦU:
- Trả về MỘT đối tượng JSON duy nhất (không dùng markdown).
- Định nghĩa (definition) phải BẰNG TIẾNG VIỆT.
- Câu ví dụ (example) phải BẰNG TIẾNG ANH.
- Cấu trúc:
{ "words": [ { "word": "...", "definition": "...", "example": "..." } ] }
`.trim();

  let modelName = aiProvider.modelFor(aiConfig.provider, 'words');
  try {
    const generation = await aiProvider.generate('words', prompt);
    modelName = generation.model;
    const response = await generation.response;
    let textResp = await response.text();
    textResp = textResp.replace(/```json|```/g, '').trim();
    let jsonData;
    try { jsonData = JSON.parse(textResp); } catch (e) {
      const match = textResp.match(/\{[\s\S]*\}$/);
      if (!match) throw new Error('AI (Vocab) trả về định dạng không parse được JSON');
      jsonData = JSON.parse(match[0]);
    }
    if (!Array.isArray(jsonData.words)) {
      throw new Error('Định dạng AI (Vocab) trả về không hợp lệ');
    }
    return jsonData;

  } catch (error) {
    // ... (Copy-paste code xử lý lỗi y hệt hàm trên) ...
    const errMsg = error?.message || String(error);
    console.error('Lỗi khi gọi AI (Vocab):', errMsg);
    if (/not found|404|invalid/i.test(errMsg)) {
      console.error('CÓ LỖI MODEL:', `Model "${modelName}" không khả dụng.`);
      throw new Error(`Model "${modelName}" không khả dụng.`);
    }
    throw new Error('Không thể tạo bộ từ vựng từ AI: ' + errMsg);
  }
}

// Tạo 1 từ mới
async function generateSingleWordFromTopic(topic) {
  const prompt = `
Tạo 1 từ vựng tiếng Anh DUY NHẤT về chủ đề "${topic}".
YÊU CẦU:
- Tuyệt đối KHÔNG tạo danh sách.
- Tuyệt đối KHÔNG trả về nhiều từ.
- Chỉ trả về MỘT đối tượng JSON DUY NHẤT (không dùng markdown).
- Định nghĩa (definition) phải BẰNG TIẾNG VIỆT.
- Câu ví dụ (example) phải BẰNG TIẾNG ANH.
- Cấu trúc trả về:
{
  "word": "...",
  "definition": "...",
  "example": "..."
}
  `.trim();

  let modelName = aiProvider.modelFor(aiConfig.provider, 'word');
  try {
    const generation = await aiProvider.generate('word', prompt);
    modelName = generation.model;
    const response = generation.response;
    let textResp = await response.text();

    // Xóa markdown nếu có
    textResp = textResp.replace(/```json|```/g, "").trim();

    let jsonData;

    try {
      jsonData = JSON.parse(textResp);
    } catch (e) {
      // fallback tìm đoạn JSON đầu tiên
      const match = textResp.match(/\{[\s\S]*\}$/);
      if (!match) throw new Error("AI trả về sai format JSON");
      jsonData = JSON.parse(match[0]);
    }

    // Kiểm tra đúng cấu trúc (1 từ)
    if (!jsonData.word || !jsonData.definition || !jsonData.example) {
      throw new Error("AI trả về sai cấu trúc cho SINGLE WORD");
    }

    return jsonData; // chỉ 1 từ duy nhất

  } catch (error) {
    const errMsg = error?.message || String(error);
    console.error("Lỗi gọi AI (Single Word):", errMsg);

    if (/404|not found|invalid/i.test(errMsg)) {
      console.error("MODEL KHÔNG HỢP LỆ:", modelName);
      console.error(models.slice(0, 30).map(m => m.name).join("\n"));
      throw new Error(`Model "${modelName}" không khả dụng.`);
    }

    throw new Error("Không thể tạo từ vựng từ AI: " + errMsg);
  }
}
/**
 * Hàm 4: generate lecture từ file
 * @param {string} text - Nội dung file nguồn.
 */
async function generateLectureFromFile(text) {
    const prompt = `
${HINA_PERSONA}
Chuyển đổi nội dung sau thành bài giảng dễ hiểu để Hina đọc cho người học.

YÊU CẦU:
- Trả về MỘT đối tượng JSON duy nhất (không dùng markdown).
- Chia bài giảng thành các phần (sections) logic, có tiêu đề và nội dung đầy đủ.
- Bao quát các kiến thức, dữ kiện và ví dụ quan trọng của nguồn; đi thẳng vào nội dung, không lặp lại lời chào, câu chuyển tiếp dài hoặc tóm tắt dư thừa.
- Dùng ngôn ngữ tự nhiên, thân thiện; khi xưng hô, luôn dùng “mình” và “bạn”. Không giả danh giảng viên thật, không tự xưng “thầy” hoặc “cô”.
- Không tự thêm sự kiện, số liệu, nguồn dẫn hay ví dụ được gán cho tài liệu nếu không có căn cứ.
- Cấu trúc:
{
  "title": "Tiêu đề bài giảng",
  "sections": [
    {
      "title": "Tiêu đề phần",
      "content": "Nội dung phần này, viết như đang nói chuyện, tự nhiên"
    }
  ]
}

Nội dung:
---
${text}
---
`.trim();

    let modelName = aiProvider.modelFor(aiConfig.provider, 'lecture');

    try {
        const generation = await aiProvider.generate('lecture', {
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: jsonGenerationConfig
        });
        modelName = generation.model;

        const jsonData = await extractJsonFromResponse(generation.response);

        if (!jsonData.title || !Array.isArray(jsonData.sections)) {
            throw new Error('Định dạng AI (Lecture) trả về không hợp lệ');
        }
        return jsonData;
    } catch (error) {
        const errMsg = error?.message || String(error);
        console.error('Lỗi khi gọi AI (Lecture):', errMsg);
        if (/not found|404|invalid api key/i.test(errMsg)) {
            throw new Error(`Model "${modelName}" không khả dụng.`);
        }
        throw new Error('Không thể tạo bài giảng từ AI: ' + errMsg);
    }
}

/**
 * Hàm 5: generate mentor response với RAG + Prompt Engineering
 * @param {string} question - Câu hỏi của học sinh.
 * @param {string} lectureContext - Ngữ cảnh bài giảng (tùy chọn).
 * @param {object} options - Tùy chọn: customInstructions, userId, useRAG
 */
async function generateMentorResponse(question, lectureContext = '', options = {}) {
    console.log(`[Mentor Chat] Trả lời câu hỏi với ${options.useRAG ? 'RAG +' : ''} Prompt Engineering...`);

    let enhancedContext = lectureContext;
    let ragSources = [];

    // 1. RAG Enhancement - Tìm kiếm context liên quan
    if (options.useRAG && options.userId) {
        try {
            console.log('[RAG] 🔍 Tìm kiếm tài liệu liên quan cho câu hỏi...');
            
            const ragResult = await RAGService.getRelevantContext(options.userId, question, {
                maxChunks: 4,
                maxContextLength: 2500,
                includePublic: true
            });
            
            if (ragResult.context) {
                enhancedContext = lectureContext 
                    ? `${lectureContext}\n\nTÀI LIỆU THAM KHẢO:\n${ragResult.context}`
                    : ragResult.context;
                ragSources = ragResult.sources;
                
                console.log(`[RAG] ✅ Đã bổ sung context từ ${ragResult.totalChunks} chunks, ${ragSources.length} tài liệu`);
                
                // Cập nhật usage stats
                const documentIds = ragSources.map(s => s.documentId);
                await RAGService.recordDocumentUsage(documentIds, 'mentorQuestions');
            } else {
                console.log('[RAG] ⚠️ Không tìm thấy tài liệu liên quan');
            }
        } catch (error) {
            console.error('[RAG] ❌ Lỗi RAG, sử dụng context gốc:', error.message);
        }
    }

    // 2. Build prompt với enhanced context
    const prompt = PromptBuilder.buildMentorPrompt(question, enhancedContext, {
        customInstructions: options.customInstructions
    });

    // 2. Optimize context
    const optimizedPrompt = contextManager.optimize(prompt, '');

    let modelName = PREFERRED_MODEL;

    try {
        const generation = await aiProvider.generate('mentor', optimizedPrompt);
        modelName = generation.model;
        console.log(`[Mentor Chat] Sử dụng model: ${modelName}`);
        const aiResponse = await generation.response;
        const answer = aiResponse.text().trim();
        
        console.log(`[Mentor Chat] ✅ Đã tạo câu trả lời (${answer.length} ký tự)`);
        
        // 3. Thêm RAG metadata nếu có
        const response = { answer };
        if (options.useRAG && ragSources.length > 0) {
            response.ragMetadata = {
                sourcesUsed: ragSources.length,
                sources: ragSources.map(s => ({
                    title: s.title,
                    fileType: s.fileType
                }))
            };
        }
        
        return response;
    } catch (error) {
        const errMsg = error?.message || String(error);
        console.error('[Mentor Chat] ❌ Lỗi:', errMsg);
        if (/not found|404|invalid api key/i.test(errMsg)) {
            throw new Error(`Model "${modelName}" không khả dụng.`);
        }
        throw new Error('Không thể tạo phản hồi từ mentor: ' + errMsg);
    }
}

/**
 * Sinh flashcards từ văn bản với Prompt Engineering
 */
async function generateFlashcardsFromText(text, options = {}) {
  const count = Math.max(8, Math.min(50, parseInt(options.count || 20, 10) || 20));

  console.log(`[Flashcard Generation] Tạo ${count} flashcards với Prompt Engineering...`);

  try {
    // 1. Build prompt với Prompt Engineering
    const prompt = PromptBuilder.buildFlashcardPrompt(text, count, {
      includeFewShot: true,
      customInstructions: options.customInstructions
    });

    // 2. Optimize context
    const optimizedPrompt = contextManager.optimize(prompt, '');

    const result = await aiProvider.generate('flashcards', {
        contents: [{ role: "user", parts: [{ text: optimizedPrompt }] }],
        generationConfig: jsonGenerationConfig
    });
    console.log(`[Flashcard Generation] Sử dụng model: ${result.model}`);

    const response = await result.response;
    const data = await extractJsonFromResponse(response);

    if (!data || !Array.isArray(data.flashcards)) {
      throw new Error('Định dạng AI trả về không hợp lệ (thiếu flashcards)');
    }

    const flashcards = data.flashcards
      .filter(fc => fc && fc.front && fc.back)
      .map(fc => ({
        front: String(fc.front).trim(),
        back: String(fc.back).trim(),
        hint: fc.hint ? String(fc.hint).trim() : undefined,
        tags: Array.isArray(fc.tags) ? fc.tags.map(String) : undefined
      }));

    if (flashcards.length === 0) {
      console.warn("[Flashcard Generation] ⚠️ Không có flashcard nào được tạo");
      return { flashcards: [] };
    }

    // 3. Validate flashcards
    const validation = FlashcardValidator.validateSet(flashcards);
    console.log(`[Flashcard Validation] Score: ${validation.summary.averageScore}/100`);
    console.log(`[Flashcard Validation] Valid: ${validation.summary.valid}/${validation.summary.total}`);

    if (!validation.valid) {
      console.warn('[Flashcard Validation] Some flashcards have issues');
    } else {
      console.log('[Flashcard Validation] ✅ Tất cả flashcards hợp lệ');
    }

    return { flashcards };
  } catch (err) {
    console.error('[Flashcard Generation] ❌ Lỗi:', err.message);
    throw new Error('Không thể tạo flashcards từ AI: ' + err.message);
  }
}
// --- Exports ---
module.exports = {
    generateQuizFromText,
    generateWordsFromTopic,
    generateSingleWordFromTopic,
    generateLectureFromFile,
    generateMentorResponse,
    generateFlashcardsFromText,
    listAvailableModels
};

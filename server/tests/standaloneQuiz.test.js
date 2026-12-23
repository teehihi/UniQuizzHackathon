const test = require('node:test');
const assert = require('node:assert/strict');
const { SYSTEM_PROMPTS, HINA_PERSONA, FEW_SHOT_EXAMPLES } = require('../config/aiPrompts');
const { PromptBuilder } = require('../utils/promptBuilder');
const { requiresStandaloneRepair, ensureStandaloneQuiz } = require('../utils/standaloneQuiz');
const original = {
    question: 'Theo tài liệu, ba khó khăn chính của người học khi ôn tập là gì?',
    options: ['Thiếu thời gian, khó tìm tài liệu, khó ghi nhớ', 'Thiếu internet', 'Thiếu giảng viên', 'Thiếu thiết bị'],
    answer: 'Thiếu thời gian, khó tìm tài liệu, khó ghi nhớ',
    explanation: 'Theo tài liệu, ba khó khăn này khiến việc ôn tập chưa hiệu quả.'
};
const corrected = {
    ...original,
    question: 'Trong quá trình ôn tập kiến thức đại học, ba khó khăn nào làm giảm hiệu quả tự học?',
    explanation: 'Thời gian hạn chế, tài liệu khó tìm và kiến thức khó ghi nhớ đều làm giảm hiệu quả tự học.'
};

test('quiz system prompt requires independent question wording even with templates/custom instructions', () => {
    const prompt = PromptBuilder.buildQuizPrompt('Nội dung thử', 10, {template:'practical', customInstructions:'Tạo câu hỏi ngắn'});
    assert.match(prompt, /người làm quiz chỉ nhìn thấy câu hỏi và 4 đáp án/);
    assert.match(prompt, /không bịa dữ kiện/);
    assert.match(prompt, /kiểm tra standalone/i);
    assert.ok(FEW_SHOT_EXAMPLES.quiz.every(example => !requiresStandaloneRepair(example.output.question) && !requiresStandaloneRepair(example.output.explanation)));
});
test('Hina persona applies friendly first-person terms and truthful AI identity', () => {
    assert.equal(SYSTEM_PROMPTS.mentorChat.role, HINA_PERSONA);
    const prompt = PromptBuilder.buildMentorPrompt('Bạn là ai?');
    assert.match(prompt,/Hina, trợ giảng AI nữ/);
    assert.match(prompt,/mình.*bạn/);
    assert.match(prompt,/không tự xưng “thầy”/);
});
test('detect anonymous source framing, but not named sources and legitimate quotations', () => {
    assert.equal(requiresStandaloneRepair(original.question), true);
    assert.equal(requiresStandaloneRepair('Based on the document, what changed?'), true);
    assert.equal(requiresStandaloneRepair('Dựa vào hình bên dưới, hãy xác định tần số.'), true);
    assert.equal(requiresStandaloneRepair('Theo tài liệu RFC 9110, phương thức GET có mục đích gì?'), false);
    assert.equal(requiresStandaloneRepair('Trong đoạn trích “Theo tài liệu, lãi suất tăng”, tác giả mô tả hiện tượng nào?'), false);
    assert.equal(requiresStandaloneRepair(corrected.question), false);
});
test('one semantic repair preserves order, summary, options, answer, other questions and metadata', async () => {
    const quiz={summary:['Khó khăn khi ôn tập'],questions:[{...corrected},{...original}],ragMetadata:{sourcesUsed:1}};
    let calls=0;
    const result=await ensureStandaloneQuiz(quiz,'Nguồn đủ dữ kiện',async prompt=>{
        calls++;
        assert.match(prompt,/Giữ nguyên thứ tự/);
        assert.match(prompt,/Nguồn đủ dữ kiện/);
        return {summary:['x'],questions:[corrected]};
    });
    assert.equal(calls,1);
    assert.deepEqual(result.questions,[corrected,corrected]);
    assert.deepEqual(result.summary,['Khó khăn khi ôn tập']);
    assert.equal(result.ragMetadata.sourcesUsed,1);
});
test('standalone question does not cause a second API call', async () => {
    await ensureStandaloneQuiz({summary:[],questions:[corrected]},'Nguồn',async()=>{throw new Error('unexpected API call')});
});
test('reject repair that changes answer/options or leaves unseen source framing, rather than silently trimming', async () => {
    for(const invalid of [original,{...corrected,answer:'Thiếu internet'},{...corrected,options:corrected.options.slice().reverse()}]){
        const quiz={summary:[],questions:[original]};
        await assert.rejects(ensureStandaloneQuiz(quiz,'Nguồn',async()=>({questions:[invalid]})),/đủ ngữ cảnh/);
        assert.deepEqual(quiz.questions,[original]);
    }
});

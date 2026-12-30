'use strict';

const clean = value => typeof value === 'string' ? value.trim() : '';

function cleanQuestions(questions) {
  if (!Array.isArray(questions) || !questions.length) throw new Error('Bộ quiz phải có ít nhất 1 câu hỏi.');
  return questions.map((raw, i) => {
    const prefix = 'Câu hỏi số ' + (i + 1);
    const question = clean(raw?.question);
    const options = Array.isArray(raw?.options) ? raw.options.map(clean) : [];
    if (!question) throw new Error(prefix + ' chưa có nội dung.');
    if (options.length < 2 || options.some(item => !item)) {
      throw new Error(prefix + ' cần ít nhất 2 phương án và không được có phương án trống.');
    }
    if (new Set(options).size !== options.length) throw new Error(prefix + ' có lựa chọn trùng nhau.');
    let answer = clean(raw.answer);
    if (!options.includes(answer) && /^[A-Z]$/i.test(answer)) {
      answer = options[answer.toUpperCase().charCodeAt(0) - 65];
    }
    if (!answer || !options.includes(answer)) throw new Error(prefix + ' chưa có đáp án đúng hợp lệ.');
    return { question, options, answer };
  });
}

module.exports = { cleanQuestions };

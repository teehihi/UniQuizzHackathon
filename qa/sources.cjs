'use strict';
// Synthetic teaching material. No upload, API key, online document or live model is needed.
const JSZip = require('../server/node_modules/jszip');
const text = 'Quang hợp là quá trình cây xanh sử dụng năng lượng ánh sáng để chuyển hóa nước và khí cacbonic thành chất hữu cơ. Chất diệp lục trong lá giúp thu nhận ánh sáng.';
const types = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', txt: 'text/plain' };
const article = 'https://example.test/thuc-vat';
const video = 'https://www.youtube.com/watch?v=UQTEST12345';
const word = { word: 'green', definition: 'màu xanh lá', example: 'The leaf is green.' };
const question = { question: 'Trong quá trình quang hợp, chất nào giúp lá cây thu nhận ánh sáng?',
  options: ['Chất béo', 'Diệp lục', 'Tinh bột', 'Chất xơ'], answer: 'Diệp lục',
  explanation: 'Diệp lục giúp hấp thụ năng lượng của ánh sáng.' };

function pdf() {
  const stream = 'BT /F1 10 Tf 20 800 Td (Green plants use sunlight to make organic compounds during photosynthesis.) Tj ET\n';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 850] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + stream.length + ' >>\nstream\n' + stream + 'endstream'
  ];
  let out = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((entry, i) => {
    offsets.push(out.length);
    out += (i + 1) + ' 0 obj\n' + entry + '\nendobj\n';
  });
  const xref = out.length;
  out += 'xref\n0 6\n0000000000 65535 f \n' + offsets.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('');
  return Buffer.from(out + 'trailer\n<< /Root 1 0 R /Size 6 >>\nstartxref\n' + xref + '\n%%EOF\n');
}

async function file(ext) {
  if (ext === 'pdf') return pdf();
  if (ext === 'txt') return Buffer.from(text);
  const zip = new JSZip();
  const doc = ext === 'docx';
  const path = doc ? 'word/document.xml' : 'ppt/presentation.xml';
  const ns = 'http://schemas.openxmlformats.org/';
  zip.file('[Content_Types].xml', '<Types xmlns="' + ns + 'package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/' + path + '" ContentType="' + types[ext] + '.main+xml"/></Types>');
  zip.file('_rels/.rels', '<Relationships xmlns="' + ns + 'package/2006/relationships"><Relationship Id="rId1" Type="' + ns + 'officeDocument/2006/relationships/officeDocument" Target="' + path + '"/></Relationships>');
  if (doc) {
    zip.file(path, '<w:document xmlns:w="' + ns + 'wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>' + text + '</w:t></w:r></w:p></w:body></w:document>');
  } else {
    const namespaces = ' xmlns:p="' + ns + 'presentationml/2006/main" xmlns:a="' + ns + 'drawingml/2006/main" xmlns:r="' + ns + 'officeDocument/2006/relationships"';
    zip.file(path, '<p:presentation' + namespaces + '><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst></p:presentation>');
    zip.file('ppt/_rels/presentation.xml.rels', '<Relationships xmlns="' + ns + 'package/2006/relationships"><Relationship Id="rId1" Type="' + ns + 'officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/></Relationships>');
    zip.file('ppt/slides/slide1.xml', '<p:sld' + namespaces + '><p:cSld><a:p><a:r><a:t>' + text + '</a:t></a:r></a:p></p:cSld></p:sld>');
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

function offlineProviders() {
  process.env.AI_PROVIDER = 'meta';
  process.env.META_API_KEY = require('node:crypto').randomUUID();
  process.env.AI_REQUEST_TIMEOUT_MS = '1000';
  const axios = require('node:module').createRequire(require.resolve('../server/package.json'))('axios');
  axios.get = async url => {
    if (![article, video, 'https://youtu.be/UQTEST12345'].includes(String(url))) throw new Error('Unrecognized offline source');
    return { status: 200, headers: { 'content-type': 'text/html' },
      data: '<html><head><title>Quang hợp</title><meta property="og:description" content="' + text + '"></head><body><article>' + text + '</article></body></html>' };
  };
  global.fetch = async (url, opts) => {
    if (url !== 'https://api.meta.ai/v1/chat/completions') throw Error('Offline model only');
    const body = JSON.parse(opts.body);
    const task = body.response_format?.json_schema.name || 'mentor';
    const prompt = body.messages[0].content;
    if (prompt.includes('UQSLOW')) {
      return new Promise((_, reject) => opts.signal.addEventListener('abort', () => reject(opts.signal.reason), { once: true }));
    }
    if (prompt.includes('UQBUSY')) return new Response('fixture body must stay private', { status: 429 });
    const items = {
      uniquizz_quiz: { summary: ['Quang hợp'], questions: prompt.includes('UQEMPTY') ? [] : [
        prompt.includes('UQANSWER') ? { ...question, answer: 'Chưa xác định' } : question] },
      uniquizz_lecture: { title: 'Thực vật học', sections: [{ title: 'Quang hợp', content: text }] },
      uniquizz_words: { words: [word] }, uniquizz_word: word,
      uniquizz_flashcards: { flashcards: prompt.includes('UQEMPTY') ? [] : Array.from({ length: 8 }, (_, i) =>
        ({ front: 'Khái niệm quang hợp ' + i, back: text, hint: 'Lá cây', tags: ['Sinh học'] })) }
    };
    const content = prompt.includes('UQBADJSON') ? 'invalid fixture output' :
      task === 'mentor' ? 'Diệp lục giúp cây thu nhận ánh sáng.' : JSON.stringify(items[task]);
    return Response.json({ choices: [{ finish_reason: 'stop', message: { content } }] });
  };
}

module.exports = { file, text, article, video, types, question, offlineProviders };
if (require.main === module) {
  (async () => {
    const files = {};
    for (const ext of Object.keys(types)) files[ext] = (await file(ext)).toString('base64');
    process.stdout.write(JSON.stringify({ files, text, article, video, types, question }));
  })();
}

'use strict';

const multer = require('multer');
const JSZip = require('jszip');
const ContentExtractor = require('../utils/contentExtractor');
const { parseSourceUrl, youtubeHost } = require('../utils/publicWeb');

const types = {
  pdf: 'application/pdf', txt: 'text/plain',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
};
const parse = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 15, fieldSize: 400000 }
}).single('file');

class SourceError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.statusCode = status;
  }
}

async function checkOffice(bytes, ext) {
  const archive = await JSZip.loadAsync(bytes);
  const entries = Object.values(archive.files).filter(item => !item.dir);
  if (entries.length > 2500 ||
      !archive.file(ext === 'docx' ? 'word/document.xml' : 'ppt/presentation.xml')) {
    throw new SourceError('Tệp Office sai định dạng hoặc quá nhiều thành phần.');
  }
  // Count bytes during inflation. Declared ZIP sizes alone are not a safe bound.
  let total = 0;
  for (const item of entries) {
    await new Promise((resolve, reject) => {
      const stream = item.nodeStream('nodebuffer');
      stream.on('data', chunk => {
        total += chunk.length;
        if (total > 60 * 1024 * 1024) {
          stream.pause();
          reject(new SourceError('Tệp Office quá lớn sau giải nén.', 413));
        }
      });
      stream.once('end', resolve);
      stream.once('error', reject);
    });
  }
}

async function fromFile({ originalname: name, mimetype: mime, buffer, size }) {
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase();
  if (!Object.hasOwn(types, ext) || !size || (mime !== types[ext] && mime !== 'application/octet-stream')) {
    throw new SourceError('Vui lòng chọn tệp PDF, DOCX, PPTX hoặc TXT đúng định dạng.');
  }
  if (ext === 'pdf' && buffer.toString('ascii', 0, 5) !== '%PDF-') throw new SourceError('Tệp PDF không hợp lệ.');
  if (ext === 'docx' || ext === 'pptx') await checkOffice(buffer, ext);
  const input = ext === 'txt' ? new TextDecoder('utf-8', { fatal: true }).decode(buffer) : buffer;
  if (ext === 'txt' && input.includes('\0')) throw new SourceError('Vui lòng dùng văn bản UTF-8.');
  return { input, format: ext === 'txt' ? 'text' : ext, digestInput: buffer,
    metadata: { fileName: name, fileType: ext, size }, sourceInfo: { name, fileType: types[ext], size } };
}

async function source(req) {
  const { url, text } = req.body || {};
  if ([req.file, url, text].filter(v => v != null && v !== '').length !== 1) {
    throw new SourceError('Chọn đúng một nguồn nội dung gồm tệp, URL hoặc văn bản.');
  }
  if (req.file) return fromFile(req.file);
  if (url) {
    const target = parseSourceUrl(url);
    const format = youtubeHost(target.hostname) ? 'youtube' : 'url';
    const input = target.href;
    return { input, format, reuse: false, metadata: { fileType: format, sourceUrl: input },
      sourceInfo: { name: input, fileType: format, size: 0 } };
  }
  if (typeof text !== 'string') throw new SourceError('Văn bản không hợp lệ.');
  return { input: text, format: 'text', metadata: { fileType: 'txt' },
    sourceInfo: { name: 'Text input', fileType: 'text/plain', size: text.length } };
}

function acceptSource(req, res, next) {
  parse(req, res, async err => {
    if (err) {
      const large = ['LIMIT_FILE_SIZE', 'LIMIT_FIELD_VALUE'].includes(err.code);
      return res.status(large ? 413 : 400).json({
        message: large ? 'Nội dung quá lớn. Tệp tối đa 10 MB.' : 'Không nhận được tệp hợp lệ.'
      });
    }
    try {
      req.lesson = await source(req);
    } catch (error) {
      return res.status(error instanceof SourceError ? error.statusCode : 400).json({
        message: error instanceof SourceError ? error.message : 'Tệp hoặc liên kết không hợp lệ.'
      });
    }
    next();
  });
}

async function extract({ input, format }) {
  let result;
  try {
    result = await ContentExtractor.extractContent(input, format);
  } catch {
    const hint = format === 'youtube' ? 'Không đọc được tiêu đề và mô tả video. Hãy dán nội dung vào mục Văn bản.' :
      format === 'url' ? 'Không đọc được bài viết công khai. Hãy kiểm tra liên kết hoặc dán văn bản.' :
        'Không đọc được tài liệu. Kiểm tra định dạng và nội dung văn bản.';
    throw new SourceError(hint);
  }
  const validation = ContentExtractor.validateContent(result);
  if (!validation.valid) throw new SourceError(validation.error);
  return result;
}

module.exports = { acceptSource, extract, SourceError };

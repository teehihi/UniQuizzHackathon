const test = require('node:test');
const assert = require('node:assert/strict');
const JSZip = require('jszip');
const ContentExtractor = require('../utils/contentExtractor');

test('PPTX extracts slide text in declared relationship order without XML attributes', async () => {
  const zip = new JSZip();
  const ns = 'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  zip.file('ppt/presentation.xml', '<p:presentation '+ns+'><p:sldIdLst><p:sldId id="258" r:id="rId2"/><p:sldId id="257" r:id="rId1"/></p:sldIdLst></p:presentation>');
  zip.file('ppt/_rels/presentation.xml.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide2.xml"/></Relationships>');
  zip.file('ppt/slides/slide1.xml', '<p:sld '+ns+'><p:cSld><a:p><a:r><a:rPr sz="2200" lang="en-US"/><a:t>Second slide has important text.</a:t></a:r></a:p></p:cSld></p:sld>');
  zip.file('ppt/slides/slide2.xml', '<p:sld '+ns+'><p:cSld><a:p><a:r><a:rPr sz="1800" lang="vi-VN"/><a:t>First slide contains important text.</a:t></a:r></a:p></p:cSld></p:sld>');
  const result = await ContentExtractor.extractContent(await zip.generateAsync({type:'nodebuffer'}), 'pptx');
  assert.equal(result.text, 'First slide contains important text.\n\nSecond slide has important text.');
  assert.equal(result.metadata.slides, 2);
  assert.ok(!result.text.includes('2200'));
});
test('plain TXT extracted in explicit text format, preserving Vietnamese', async () => {
  const bytes = Buffer.from('Nội dung tiếng Việt\nHàng thứ hai');
  const result = await ContentExtractor.extractContent(bytes.toString('utf8'), 'text');
  assert.equal(result.text, 'Nội dung tiếng Việt\nHàng thứ hai');
});

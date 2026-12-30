const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseSourceUrl, publicAddress, readPage, lookup } = require('../utils/publicWeb');
const { extractYouTubeId, detectType } = require('../utils/contentExtractor');
const axios = require('axios');
const dns = require('node:dns');

test('public page reader limits URLs to public HTTP(S) origins', () => {
  assert.equal(parseSourceUrl('https://example.test/book').hostname, 'example.test');
  for (const url of ['file:///book', 'http://localhost', 'http://127.0.0.1', 'https://[::1]', 'https://name@example.test']) {
    assert.throws(() => parseSourceUrl(url));
  }
  assert.equal(publicAddress('192.168.1.5'), false);
  assert.equal(publicAddress('::ffff:127.0.0.1'), false);
  assert.equal(publicAddress('2001:db8::1'), false);
  assert.equal(publicAddress('2606:4700:4700::1111'), true);
});

test('every redirect is checked, bounded and uses a connection-time DNS policy', async t => {
  const calls = [];
  t.mock.method(axios, 'get', async (url, options) => {
    calls.push({ url, options });
    return { status: 302, headers: { location: calls.length === 1 ? '/two' : 'http://localhost' } };
  });
  await assert.rejects(readPage('https://example.test/one'));
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url, 'https://example.test/two');
  for (const { options } of calls) {
    assert.equal(options.maxRedirects, 0);
    assert.equal(options.lookup, lookup);
    assert.ok(options.maxContentLength > 0 && options.timeout > 0);
    assert.equal(options.proxy, false);
    assert.equal(options.signal, calls[0].options.signal);
  }
});

test('DNS records use the actual validated results and reject mixed destinations without any network', async t => {
  const records = [{ address: '2606:4700:4700::1111', family: 6 }];
  t.mock.method(dns, 'lookup', (host, opts, cb) => cb(null, records));
  const resolve = () => new Promise((ok, fail) => lookup('example.test', { all: true }, (e, r) => e ? fail(e) : ok(r)));
  assert.deepEqual(await resolve(), records);
  records.push({ address: '127.0.0.1', family: 4 });
  await assert.rejects(resolve());
});

test('YouTube source type follows hostname and video ID follows URL components', () => {
  const id = 'UQTEST12345';
  assert.equal(extractYouTubeId('https://m.youtube.com/watch?t=4&v=' + id), id);
  assert.equal(extractYouTubeId('https://youtube.com/shorts/' + id), id);
  assert.equal(extractYouTubeId('https://example.test/youtu.be/' + id), null);
  assert.equal(detectType('https://example.test/youtu.be/' + id), 'url');
});

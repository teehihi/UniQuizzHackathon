'use strict';

const axios = require('axios');
const dns = require('node:dns');
const ipaddr = require('ipaddr.js');

function publicAddress(host) {
  if (!ipaddr.isValid(host)) return false;
  const ip = ipaddr.process(host);
  if (ip.range() !== 'unicast') return false;
  // Accept only currently routable global-unicast IPv6, excluding special-use ranges above.
  return ip.kind() === 'ipv4' || ip.match(ipaddr.parse('2000::'), 3);
}

function parseSourceUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) throw new Error('URL không hợp lệ.');
  const url = new URL(value);
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password ||
      !host || /(^|\.)(localhost|local)$/i.test(host) ||
      (ipaddr.isValid(host) && !publicAddress(host))) {
    throw new Error('Chỉ hỗ trợ URL HTTP(S) công khai.');
  }
  return url;
}

// Resolve once in the HTTP connection itself. Never re-resolve a checked hostname.
function lookup(host, options, callback) {
  dns.lookup(host, { all: true, verbatim: true }, (err, records) => {
    if (err) return callback(err);
    if (!records?.length || !records.every(record => publicAddress(record.address))) {
      return callback(new Error('Địa chỉ không công khai.'));
    }
    const matches = records.filter(r => !options.family || options.family === r.family);
    if (!matches.length) return callback(new Error('Địa chỉ không khả dụng.'));
    if (options.all) return callback(null, matches);
    callback(null, matches[0].address, matches[0].family);
  });
}

async function readPage(value) {
  let url = parseSourceUrl(value);
  const signal = AbortSignal.timeout(10000);
  for (let redirects = 0; redirects <= 3; redirects++) {
    const response = await axios.get(url.href, {
      signal, timeout: 10000, maxContentLength: 5 * 1024 * 1024,
      responseType: 'text', proxy: false, lookup, maxRedirects: 0,
      validateStatus: code => code >= 200 && code < 400,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; UniQuizz/1.0)' }
    });
    if (response.status >= 300) {
      if (!response.headers.location) throw new Error('Chuyển hướng thiếu địa chỉ.');
      url = parseSourceUrl(new URL(response.headers.location, url).href);
      continue;
    }
    const type = response.headers['content-type'] || '';
    if (!/^(text\/(html|plain)|application\/xhtml\+xml)(;|$)/i.test(type)) {
      throw new Error('Liên kết không phải bài viết.');
    }
    return response.data;
  }
  throw new Error('Quá nhiều lần chuyển hướng.');
}

function youtubeHost(hostname) {
  return /^(?:(?:www|m|music)\.)?youtube\.com$|^(?:www\.)?youtu\.be$/i.test(hostname);
}

module.exports = { readPage, lookup, parseSourceUrl, publicAddress, youtubeHost };

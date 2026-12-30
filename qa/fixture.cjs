'use strict';
// Test preload only. Never read live credentials, contact a model or bind a public port.
if (process.env.NODE_ENV !== 'test' || process.env.MONGO_URI !== 'mongodb://127.0.0.1:27359/uq_local_qa') {
  throw new Error('Run from qa/local.py only');
}
const http = require('node:http');
const listen = http.Server.prototype.listen;
http.Server.prototype.listen = function (port, cb) {
  return listen.call(this, port, '127.0.0.1', cb);
};
const net = require('node:net');
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const config = Array.isArray(args[0]) ? args[0][0] : args[0];
  const host = typeof config === 'object' ? config.host : args[1];
  if (!['127.0.0.1', '::1', 'localhost'].includes(host)) throw new Error('Offline test only');
  return connect.apply(this, args);
};

require('./sources.cjs').offlineProviders();

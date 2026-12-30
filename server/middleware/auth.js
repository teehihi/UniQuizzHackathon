'use strict';
const jwt = require('jsonwebtoken');
const User = require('../models/User');

function issueToken(user) {
  return jwt.sign(
    { userId: user._id, email: user.email, version: user.sessionVersion || 0 },
    process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '60d' }
  );
}

// A legacy signed session remains valid until its normal expiry or the user's
// next password change. Never fall back to a built-in secret.
async function readSession(token) {
  if (!token || !process.env.JWT_SECRET) return null;
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    return null;
  }
  if (typeof payload.userId !== 'string' || !/^[a-f0-9]{24}$/i.test(payload.userId)) return null;
  const user = await User.findById(payload.userId).select('sessionVersion').lean();
  if (!user || (user.sessionVersion ?? 0) !== (payload.version ?? 0)) return null;
  return payload;
}

async function auth(req, res, next) {
  const token = req.get('Authorization')?.replace(/^Bearer\s+/i, '').trim();
  try {
    const session = await readSession(token);
    if (!session) return res.status(401).json({ message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn' });
    req.user = session;
    req.userId = session.userId;
    req.userEmail = session.email;
    next();
  } catch {
    res.status(503).json({ message: 'Chưa thể kiểm tra phiên đăng nhập. Vui lòng thử lại.' });
  }
}

module.exports = auth;
module.exports.readSession = readSession;
module.exports.issueToken = issueToken;

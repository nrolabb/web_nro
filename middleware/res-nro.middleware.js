const config = require('../config');
const { verifySession, clearSession } = require('./auth.middleware');

function requireResNroEnabled(req, res, next) {
  if (config.enableResNro) return next();
  if ((req.originalUrl || req.path || '').startsWith('/api/')) {
    return res.status(404).json({
      success: false,
      error: true,
      message: 'Tính năng Res NRO hiện đang tắt.'
    });
  }
  return res.status(404).send('Trang không tồn tại.');
}

function requireResNroLoginApi(req, res, next) {
  const identity = verifySession(req);
  if (!identity) {
    clearSession(res, req);
    return res.status(401).json({
      success: false,
      error: true,
      code: 'UNAUTHENTICATED',
      message: 'Vui lòng đăng nhập để sử dụng chức năng này.'
    });
  }
  global.sql.query('SELECT id, username, ban FROM account WHERE id = ? LIMIT 1', [identity.sub], (err, rows) => {
    if (err) {
      return res.status(503).json({
        success: false,
        error: true,
        message: 'Không thể xác thực tài khoản lúc này.'
      });
    }
    const account = rows[0];
    if (!account || account.username !== identity.username || Number(account.ban) !== 0) {
      clearSession(res, req);
      return res.status(401).json({
        success: false,
        error: true,
        code: 'UNAUTHENTICATED',
        message: 'Phiên đăng nhập không hợp lệ, vui lòng đăng nhập lại.'
      });
    }
    req.auth = { id: account.id, username: account.username };
    next();
  });
}

module.exports = {
  requireResNroEnabled,
  requireResNroLoginApi
};

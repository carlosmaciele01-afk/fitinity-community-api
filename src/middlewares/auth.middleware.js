const jwt = require('jsonwebtoken');
const db = require('../config/database');

async function authMiddleware(req, res, next) {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Token não informado.' });
    }

    const token = header.slice(7);
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const result = await db.query(
      'SELECT id, name, email, avatar_url, created_at FROM users WHERE id = $1',
      [payload.sub]
    );

    if (!result.rowCount) {
      return res.status(401).json({ success: false, message: 'Usuário do token não encontrado.' });
    }

    req.user = result.rows[0];
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError' || error.name === 'JsonWebTokenError') {
      return res.status(401).json({ success: false, message: 'Token inválido ou expirado.' });
    }
    next(error);
  }
}

module.exports = authMiddleware;

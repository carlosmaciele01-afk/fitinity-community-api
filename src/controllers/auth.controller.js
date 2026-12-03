const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../config/database');
const httpError = require('../utils/httpError');

async function register(req, res, next) {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) throw httpError(400, 'Nome, e-mail e senha são obrigatórios.');
    if (String(name).trim().length < 2) throw httpError(400, 'O nome deve ter pelo menos 2 caracteres.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email))) throw httpError(400, 'E-mail inválido.');
    if (String(password).length < 8) throw httpError(400, 'A senha deve ter pelo menos 8 caracteres.');

    const normalizedEmail = String(email).trim().toLowerCase();
    const exists = await db.query('SELECT id FROM users WHERE email = $1', [normalizedEmail]);
    if (exists.rowCount) throw httpError(409, 'Este e-mail já está cadastrado.');

    const passwordHash = await bcrypt.hash(password, 12);
    const result = await db.query(
      `INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, name, email, avatar_url, created_at`,
      [String(name).trim(), normalizedEmail, passwordHash]
    );
    res.status(201).json({ success: true, message: 'Usuário cadastrado com sucesso.', data: result.rows[0] });
  } catch (error) { next(error); }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    if (!email || !password) throw httpError(400, 'E-mail e senha são obrigatórios.');
    const result = await db.query('SELECT * FROM users WHERE email = $1', [String(email).trim().toLowerCase()]);
    if (!result.rowCount || !(await bcrypt.compare(password, result.rows[0].password_hash))) {
      throw httpError(401, 'E-mail ou senha incorretos.');
    }
    const user = result.rows[0];
    const token = jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '1d' });
    res.json({
      success: true,
      message: 'Login realizado com sucesso.',
      data: {
        token,
        user: { id: user.id, name: user.name, email: user.email, avatar_url: user.avatar_url }
      }
    });
  } catch (error) { next(error); }
}

module.exports = { register, login };

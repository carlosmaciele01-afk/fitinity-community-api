const db = require('../config/database');
const fs = require('fs');
const path = require('path');
const httpError = require('../utils/httpError');

async function me(req, res) {
  res.json({ success: true, data: req.user });
}

async function updateMe(req, res, next) {
  try {
    const { name, email } = req.body;
    if (name !== undefined && String(name).trim().length < 2) throw httpError(400, 'O nome deve ter pelo menos 2 caracteres.');
    if (email !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email))) throw httpError(400, 'E-mail inválido.');
    const newName = name === undefined ? req.user.name : String(name).trim();
    const newEmail = email === undefined ? req.user.email : String(email).trim().toLowerCase();
    const result = await db.query(
      `UPDATE users SET name = $1, email = $2
       WHERE id = $3 RETURNING id, name, email, avatar_url, created_at`,
      [newName, newEmail, req.user.id]
    );
    res.json({ success: true, message: 'Perfil atualizado.', data: result.rows[0] });
  } catch (error) { next(error); }
}

async function uploadAvatar(req, res, next) {
  try {
    if (!req.file) throw httpError(400, 'Selecione uma imagem no campo "image".');
    const old = await db.query('SELECT avatar_url FROM users WHERE id = $1', [req.user.id]);
    const avatarUrl = `/uploads/${req.file.filename}`;
    const result = await db.query(
      'UPDATE users SET avatar_url = $1 WHERE id = $2 RETURNING id, name, email, avatar_url',
      [avatarUrl, req.user.id]
    );
    removeLocalFile(old.rows[0]?.avatar_url);
    res.json({ success: true, message: 'Foto de perfil atualizada.', data: result.rows[0] });
  } catch (error) { next(error); }
}

async function deleteAvatar(req, res, next) {
  try {
    const result = await db.query(
      'UPDATE users SET avatar_url = NULL WHERE id = $1 RETURNING id, name, email, avatar_url',
      [req.user.id]
    );
    removeLocalFile(req.user.avatar_url);
    res.json({ success: true, message: 'Foto de perfil removida.', data: result.rows[0] });
  } catch (error) { next(error); }
}

function removeLocalFile(url) {
  if (!url || !url.startsWith('/uploads/')) return;
  const filename = path.basename(url);
  fs.unlink(path.resolve(__dirname, '../../uploads', filename), () => {});
}

module.exports = { me, updateMe, uploadAvatar, deleteAvatar };

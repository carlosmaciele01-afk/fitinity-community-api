const db = require('../config/database');
const httpError = require('../utils/httpError');
const fs = require('fs');
const path = require('path');

async function createPost(req, res, next) {
  try {
    const content = String(req.body.content || '').trim();
    if (!content) throw httpError(400, 'O texto da publicação é obrigatório.');
    const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;
    const result = await db.query(
      `INSERT INTO posts (user_id, content, image_url)
       VALUES ($1, $2, $3)
       RETURNING id, user_id, content, image_url, created_at, updated_at`,
      [req.user.id, content, imageUrl]
    );
    res.status(201).json({ success: true, message: 'Publicação criada.', data: result.rows[0] });
  } catch (error) { next(error); }
}

async function listPosts(req, res, next) {
  try {
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 20, 1), 100);
    const offset = Math.max(Number.parseInt(req.query.offset, 10) || 0, 0);
    const result = await db.query(
      `SELECT p.id, p.user_id, u.name AS author_name, u.avatar_url AS author_avatar,
              p.content, p.image_url, p.created_at, p.updated_at,
              (SELECT COUNT(*)::int FROM likes l WHERE l.post_id = p.id) AS likes_count,
              (SELECT COUNT(*)::int FROM comments c WHERE c.post_id = p.id) AS comments_count
       FROM posts p JOIN users u ON u.id = p.user_id
       ORDER BY p.created_at DESC LIMIT $1 OFFSET $2`,
      [limit, offset]
    );
    res.json({ success: true, data: result.rows, pagination: { limit, offset } });
  } catch (error) { next(error); }
}

async function getPost(req, res, next) {
  try {
    const result = await db.query(
      `SELECT p.id, p.user_id, u.name AS author_name, u.avatar_url AS author_avatar,
              p.content, p.image_url, p.created_at, p.updated_at,
              (SELECT COUNT(*)::int FROM likes l WHERE l.post_id = p.id) AS likes_count,
              (SELECT COUNT(*)::int FROM comments c WHERE c.post_id = p.id) AS comments_count
       FROM posts p JOIN users u ON u.id = p.user_id WHERE p.id = $1`,
      [req.params.id]
    );
    if (!result.rowCount) throw httpError(404, 'Publicação não encontrada.');
    res.json({ success: true, data: result.rows[0] });
  } catch (error) { next(error); }
}

async function updatePost(req, res, next) {
  try {
    const post = await db.query('SELECT * FROM posts WHERE id = $1', [req.params.id]);
    if (!post.rowCount) throw httpError(404, 'Publicação não encontrada.');
    if (post.rows[0].user_id !== req.user.id) throw httpError(403, 'Você só pode editar suas próprias publicações.');
    const content = req.body.content === undefined ? post.rows[0].content : String(req.body.content).trim();
    if (!content) throw httpError(400, 'O texto da publicação não pode ficar vazio.');
    const imageUrl = req.file ? `/uploads/${req.file.filename}` : post.rows[0].image_url;
    const result = await db.query(
      `UPDATE posts SET content = $1, image_url = $2, updated_at = NOW()
       WHERE id = $3 RETURNING *`,
      [content, imageUrl, req.params.id]
    );
    if (req.file) removeLocalFile(post.rows[0].image_url);
    res.json({ success: true, message: 'Publicação atualizada.', data: result.rows[0] });
  } catch (error) { next(error); }
}

async function deletePost(req, res, next) {
  try {
    const post = await db.query('SELECT * FROM posts WHERE id = $1', [req.params.id]);
    if (!post.rowCount) throw httpError(404, 'Publicação não encontrada.');
    if (post.rows[0].user_id !== req.user.id) throw httpError(403, 'Você só pode excluir suas próprias publicações.');
    await db.query('DELETE FROM posts WHERE id = $1', [req.params.id]);
    removeLocalFile(post.rows[0].image_url);
    res.json({ success: true, message: 'Publicação excluída.' });
  } catch (error) { next(error); }
}

async function likePost(req, res, next) {
  try {
    const post = await db.query('SELECT id FROM posts WHERE id = $1', [req.params.id]);
    if (!post.rowCount) throw httpError(404, 'Publicação não encontrada.');
    await db.query(
      'INSERT INTO likes (user_id, post_id) VALUES ($1, $2) ON CONFLICT (user_id, post_id) DO NOTHING',
      [req.user.id, req.params.id]
    );
    res.status(201).json({ success: true, message: 'Publicação curtida.' });
  } catch (error) { next(error); }
}

async function unlikePost(req, res, next) {
  try {
    await db.query('DELETE FROM likes WHERE user_id = $1 AND post_id = $2', [req.user.id, req.params.id]);
    res.json({ success: true, message: 'Curtida removida.' });
  } catch (error) { next(error); }
}

function removeLocalFile(url) {
  if (!url || !url.startsWith('/uploads/')) return;
  fs.unlink(path.resolve(__dirname, '../../uploads', path.basename(url)), () => {});
}

module.exports = { createPost, listPosts, getPost, updatePost, deletePost, likePost, unlikePost };

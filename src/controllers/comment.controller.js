const db = require('../config/database');
const httpError = require('../utils/httpError');

async function createComment(req, res, next) {
  try {
    const content = String(req.body.content || '').trim();
    if (!content) throw httpError(400, 'O comentário não pode ficar vazio.');
    const post = await db.query('SELECT id FROM posts WHERE id = $1', [req.params.id]);
    if (!post.rowCount) throw httpError(404, 'Publicação não encontrada.');
    const result = await db.query(
      `INSERT INTO comments (user_id, post_id, content)
       VALUES ($1, $2, $3)
       RETURNING id, user_id, post_id, content, created_at, updated_at`,
      [req.user.id, req.params.id, content]
    );
    res.status(201).json({ success: true, message: 'Comentário adicionado.', data: result.rows[0] });
  } catch (error) { next(error); }
}

async function listComments(req, res, next) {
  try {
    const result = await db.query(
      `SELECT c.id, c.user_id, u.name AS author_name, u.avatar_url AS author_avatar,
              c.post_id, c.content, c.created_at, c.updated_at
       FROM comments c JOIN users u ON u.id = c.user_id
       WHERE c.post_id = $1 ORDER BY c.created_at ASC`,
      [req.params.id]
    );
    res.json({ success: true, data: result.rows });
  } catch (error) { next(error); }
}

async function updateComment(req, res, next) {
  try {
    const comment = await db.query('SELECT * FROM comments WHERE id = $1', [req.params.commentId]);
    if (!comment.rowCount) throw httpError(404, 'Comentário não encontrado.');
    if (comment.rows[0].user_id !== req.user.id) throw httpError(403, 'Você só pode editar seus próprios comentários.');
    const content = String(req.body.content || '').trim();
    if (!content) throw httpError(400, 'O comentário não pode ficar vazio.');
    const result = await db.query(
      `UPDATE comments SET content = $1, updated_at = NOW()
       WHERE id = $2 RETURNING *`,
      [content, req.params.commentId]
    );
    res.json({ success: true, message: 'Comentário atualizado.', data: result.rows[0] });
  } catch (error) { next(error); }
}

async function deleteComment(req, res, next) {
  try {
    const comment = await db.query('SELECT * FROM comments WHERE id = $1', [req.params.commentId]);
    if (!comment.rowCount) throw httpError(404, 'Comentário não encontrado.');
    if (comment.rows[0].user_id !== req.user.id) throw httpError(403, 'Você só pode excluir seus próprios comentários.');
    await db.query('DELETE FROM comments WHERE id = $1', [req.params.commentId]);
    res.json({ success: true, message: 'Comentário excluído.' });
  } catch (error) { next(error); }
}

module.exports = { createComment, listComments, updateComment, deleteComment };

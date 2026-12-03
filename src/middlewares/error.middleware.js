function errorMiddleware(error, _req, res, _next) {
  console.error(error);
  if (error.code === '23505') {
    return res.status(409).json({ success: false, message: 'Esse registro já existe.' });
  }
  if (error.code === '23503') {
    return res.status(400).json({ success: false, message: 'Referência inválida.' });
  }
  if (error.name === 'MulterError') {
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    const message = error.code === 'LIMIT_FILE_SIZE'
      ? 'Arquivo maior que o limite permitido.'
      : 'Erro ao enviar arquivo.';
    return res.status(status).json({ success: false, message });
  }
  const status = error.status || 500;
  res.status(status).json({
    success: false,
    message: status === 500 ? 'Erro interno do servidor.' : error.message
  });
}

module.exports = errorMiddleware;

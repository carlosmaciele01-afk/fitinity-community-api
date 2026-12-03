require('dotenv').config();

if (!process.env.DATABASE_URL || !process.env.JWT_SECRET) {
  console.error('Configure DATABASE_URL e JWT_SECRET no arquivo .env.');
  process.exit(1);
}

const app = require('./app');
const db = require('./config/database');
const port = Number(process.env.PORT) || 3000;

async function start() {
  try {
    await db.query('SELECT 1');
    app.listen(port, () => console.log(`Fitinity API rodando em http://localhost:${port}`));
  } catch (error) {
    console.error('Não foi possível conectar ao banco de dados:', error.message);
    process.exit(1);
  }
}

start();

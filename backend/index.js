require('dotenv').config();
const app = require('./src/app');

const PORT = Number(process.env.PORT) || 5000;

const server = app.listen(PORT, () => {
  console.log(`Server Backend Happy Jaya POS berjalan di http://localhost:${PORT}`);
});

module.exports = server;

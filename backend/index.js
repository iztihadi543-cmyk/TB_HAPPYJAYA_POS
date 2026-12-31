const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

// Muat konfigurasi .env secara fleksibel (AppData saat Electron packaged, fallback backend/.env saat dev)
const envFilePath = process.env.ENV_FILE_PATH
  ? path.resolve(process.env.ENV_FILE_PATH)
  : path.resolve(__dirname, '.env');

if (fs.existsSync(envFilePath)) {
  dotenv.config({ path: envFilePath });
} else {
  dotenv.config();
}

const app = require('./src/app');
const prisma = require('./src/lib/prisma');

const PORT = Number(process.env.PORT) || 5000;
const HOST = process.env.HOST || undefined;

const onListening = () => {
  const displayHost = HOST || 'localhost';
  console.log(`Server Backend Happy Jaya POS berjalan di http://${displayHost}:${PORT}`);
};

const server = HOST ? app.listen(PORT, HOST, onListening) : app.listen(PORT, onListening);

let isShuttingDown = false;

async function gracefulShutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`Menerima sinyal ${signal}, menutup server backend Happy Jaya POS...`);

  const forceTimer = setTimeout(() => {
    process.exit(0);
  }, 4000);
  if (typeof forceTimer.unref === 'function') {
    forceTimer.unref();
  }

  await new Promise((resolve) => {
    server.close(() => resolve());
  });

  try {
    await prisma.$disconnect();
  } catch (err) {
    console.error('Gagal memutus koneksi Prisma:', err);
  }

  clearTimeout(forceTimer);
  process.exit(0);
}

process.on('SIGINT', () => {
  void gracefulShutdown('SIGINT');
});
process.on('SIGTERM', () => {
  void gracefulShutdown('SIGTERM');
});
process.on('disconnect', () => {
  void gracefulShutdown('disconnect');
});

// Dukungan shutdown bersih dari Electron utilityProcess.fork()
if (process.parentPort && typeof process.parentPort.on === 'function') {
  process.parentPort.on('message', (event) => {
    const data = event && typeof event === 'object' && 'data' in event ? event.data : event;
    if (data === 'shutdown') {
      void gracefulShutdown('parentPort:shutdown');
    }
  });
}

module.exports = server;

const http = require('http');
const config = require('./config/app');
const { ensureDatabase } = require('./lib/db');
const { writeLog } = require('./lib/logger');
const { handleRequest } = require('./app');

ensureDatabase();

const server = http.createServer(handleRequest);

server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
        const next = Number(config.port) + 1;
        console.log(`⚠️  Port ${config.port} busy – trying ${next}...`);
        config.port = next;
        server.listen(next);
    } else {
        writeLog('error', 'server_error', { error: err.message });
        console.error('Server error:', err);
    }
});

server.listen(config.port, () => {
    writeLog('info', 'server_started', { port: config.port });
    console.log(`✅ Honec backend running → http://localhost:${config.port}`);
});

process.on('SIGINT', () => {
    writeLog('info', 'server_stopped');
    console.log('\n🛑 Shutting down...');
    server.close(() => process.exit(0));
});

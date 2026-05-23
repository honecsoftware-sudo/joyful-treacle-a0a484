const fs = require('fs');
const path = require('path');
const config = require('./config/app');
const { routeApi } = require('./routes/api');
const { sendJson } = require('./lib/http');
const { writeLog } = require('./lib/logger');

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css':  'text/css; charset=utf-8',
    '.js':   'application/javascript; charset=utf-8',
    '.svg':  'image/svg+xml',
    '.png':  'image/png',
    '.jpg':  'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.ico':  'image/x-icon',
    '.json': 'application/json; charset=utf-8',
    '.webp': 'image/webp',
};

function serveStatic(req, res, pathname) {
    const requested = pathname === '/' ? '/index.html' : decodeURIComponent(pathname);
    const filePath = path.normalize(path.join(config.rootDir, requested));

    // Path traversal guard
    if (!filePath.startsWith(config.rootDir)) {
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        return res.end('Forbidden');
    }

    fs.readFile(filePath, (err, data) => {
        if (err) {
            res.writeHead(404, { 'Content-Type': 'text/plain' });
            return res.end('Not found');
        }
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        res.end(data);
    });
}

async function handleRequest(req, res) {
    const started = Date.now();
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    try {
        if (pathname.startsWith('/api/')) {
            await routeApi(req, res, pathname);
        } else {
            serveStatic(req, res, pathname);
        }
    } catch (err) {
        writeLog('error', 'request_failed', { method: req.method, pathname, error: err.message });
        sendJson(res, err.message === 'Invalid JSON body.' ? 400 : 500, { error: err.message || 'Server error.' });
    } finally {
        if (pathname.startsWith('/api/')) {
            writeLog('info', 'api_request', { method: req.method, pathname, ms: Date.now() - started });
        }
    }
}

module.exports = { handleRequest };

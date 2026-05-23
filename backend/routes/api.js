const crypto = require('crypto');
const fs = require('fs');
const config = require('../config/app');
const { sendJson, readBody } = require('../lib/http');
const { readDb, writeDb } = require('../lib/db');
const { signToken, verifyToken, hashPassword, verifyPassword, extractToken } = require('../lib/auth');
const { writeLog } = require('../lib/logger');

// ─── helpers ──────────────────────────────────────────────────────────────────

function getUser(req) {
    const token = extractToken(req);
    if (!token) return null;
    const payload = verifyToken(token);
    if (!payload) return null;
    const db = readDb();
    return db.users.find(u => u.id === payload.userId) || null;
}

function requireAdmin(req, res) {
    const user = getUser(req);
    if (!user) { sendJson(res, 401, { error: 'Not authenticated.' }); return null; }
    if (user.role !== 'admin') { sendJson(res, 403, { error: 'Admin only.' }); return null; }
    return user;
}

function safeUser(u) {
    return { id: u.id, name: u.name, email: u.email, role: u.role, createdAt: u.createdAt };
}

// ─── router ───────────────────────────────────────────────────────────────────

async function routeApi(req, res, pathname) {
    const method = req.method.toUpperCase();

    // CORS preflight
    if (method === 'OPTIONS') {
        res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type,Authorization', 'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS' });
        return res.end();
    }

    // GET /api/health
    if (pathname === '/api/health' && method === 'GET') {
        return sendJson(res, 200, { ok: true, ts: new Date().toISOString() });
    }

    // POST /api/register
    if (pathname === '/api/register' && method === 'POST') {
        const body = await readBody(req);
        const { name, email, password } = body;

        if (!name || !email || !password) return sendJson(res, 400, { error: 'name, email, and password are required.' });
        if (password.length < 6) return sendJson(res, 400, { error: 'Password must be at least 6 characters.' });

        const db = readDb();
        if (db.users.find(u => u.email.toLowerCase() === email.toLowerCase())) {
            return sendJson(res, 409, { error: 'Email already registered.' });
        }

        const isFirst = db.users.length === 0;
        const user = {
            id: crypto.randomUUID(),
            name: name.trim(),
            email: email.toLowerCase().trim(),
            passwordHash: hashPassword(password),
            role: isFirst ? 'admin' : 'user',
            createdAt: new Date().toISOString(),
        };

        db.users.push(user);
        writeDb(db);

        const token = signToken({ userId: user.id });
        writeLog('info', 'user_registered', { userId: user.id, email: user.email, role: user.role });
        return sendJson(res, 201, { token, user: safeUser(user) });
    }

    // POST /api/login
    if (pathname === '/api/login' && method === 'POST') {
        const body = await readBody(req);
        const { email, password } = body;

        if (!email || !password) return sendJson(res, 400, { error: 'email and password are required.' });

        const db = readDb();
        const user = db.users.find(u => u.email === email.toLowerCase().trim());
        if (!user || !verifyPassword(password, user.passwordHash)) {
            return sendJson(res, 401, { error: 'Invalid email or password.' });
        }

        const token = signToken({ userId: user.id });
        writeLog('info', 'user_logged_in', { userId: user.id, email: user.email, role: user.role });
        return sendJson(res, 200, { token, user: safeUser(user) });
    }

    // GET /api/me
    if (pathname === '/api/me' && method === 'GET') {
        const user = getUser(req);
        if (!user) return sendJson(res, 401, { error: 'Not authenticated.' });
        return sendJson(res, 200, { user: safeUser(user) });
    }

    // POST /api/logout
    if (pathname === '/api/logout' && method === 'POST') {
        return sendJson(res, 200, { ok: true });
    }

    // POST /api/messages  (public – contact form)
    if (pathname === '/api/messages' && method === 'POST') {
        const body = await readBody(req);
        const { name, email, subject, message } = body;
        if (!name || !email || !message) return sendJson(res, 400, { error: 'name, email, and message are required.' });

        const db = readDb();
        const msg = {
            id: crypto.randomUUID(),
            name: name.trim(),
            email: email.toLowerCase().trim(),
            subject: (subject || '').trim(),
            message: message.trim(),
            status: 'new',
            createdAt: new Date().toISOString(),
        };
        db.messages.push(msg);
        writeDb(db);
        writeLog('info', 'message_created', { messageId: msg.id, email: msg.email });
        return sendJson(res, 201, { ok: true, messageId: msg.id });
    }

    // GET /api/messages  (admin only)
    if (pathname === '/api/messages' && method === 'GET') {
        const admin = requireAdmin(req, res);
        if (!admin) return;
        const db = readDb();
        const messages = [...db.messages].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        writeLog('info', 'messages_viewed', { userId: admin.id, count: messages.length });
        return sendJson(res, 200, { messages });
    }

    // PATCH /api/messages/:id/status  (admin only)
    const statusMatch = pathname.match(/^\/api\/messages\/([^/]+)\/status$/);
    if (statusMatch && method === 'PATCH') {
        const admin = requireAdmin(req, res);
        if (!admin) return;
        const body = await readBody(req);
        const { status } = body;
        if (!['new', 'read', 'archived'].includes(status)) return sendJson(res, 400, { error: 'status must be new, read, or archived.' });

        const db = readDb();
        const msg = db.messages.find(m => m.id === statusMatch[1]);
        if (!msg) return sendJson(res, 404, { error: 'Message not found.' });
        msg.status = status;
        writeDb(db);
        writeLog('info', 'message_status_updated', { userId: admin.id, messageId: msg.id, status });
        return sendJson(res, 200, { ok: true, message: msg });
    }

    // DELETE /api/messages/:id  (admin only)
    const deleteMatch = pathname.match(/^\/api\/messages\/([^/]+)$/);
    if (deleteMatch && method === 'DELETE') {
        const admin = requireAdmin(req, res);
        if (!admin) return;
        const db = readDb();
        const idx = db.messages.findIndex(m => m.id === deleteMatch[1]);
        if (idx === -1) return sendJson(res, 404, { error: 'Message not found.' });
        db.messages.splice(idx, 1);
        writeDb(db);
        writeLog('info', 'message_deleted', { userId: admin.id, messageId: deleteMatch[1] });
        return sendJson(res, 200, { ok: true });
    }

    // GET /api/users  (admin only)
    if (pathname === '/api/users' && method === 'GET') {
        const admin = requireAdmin(req, res);
        if (!admin) return;
        const db = readDb();
        return sendJson(res, 200, { users: db.users.map(safeUser) });
    }

    // DELETE /api/users/:id  (admin only, cannot delete self)
    const userDeleteMatch = pathname.match(/^\/api\/users\/([^/]+)$/);
    if (userDeleteMatch && method === 'DELETE') {
        const admin = requireAdmin(req, res);
        if (!admin) return;
        if (userDeleteMatch[1] === admin.id) return sendJson(res, 400, { error: 'Cannot delete your own account.' });
        const db = readDb();
        const idx = db.users.findIndex(u => u.id === userDeleteMatch[1]);
        if (idx === -1) return sendJson(res, 404, { error: 'User not found.' });
        db.users.splice(idx, 1);
        writeDb(db);
        writeLog('info', 'user_deleted', { adminId: admin.id, targetId: userDeleteMatch[1] });
        return sendJson(res, 200, { ok: true });
    }

    // POST /api/newsletter
    if (pathname === '/api/newsletter' && method === 'POST') {
        const body = await readBody(req);
        const { email } = body;
        if (!email) return sendJson(res, 400, { error: 'email is required.' });
        const db = readDb();
        if (!db.newsletter.find(e => e.email === email.toLowerCase())) {
            db.newsletter.push({ email: email.toLowerCase().trim(), subscribedAt: new Date().toISOString() });
            writeDb(db);
        }
        writeLog('info', 'newsletter_subscribed', { email });
        return sendJson(res, 200, { ok: true });
    }

    // GET /api/logs  (admin only)
    if (pathname === '/api/logs' && method === 'GET') {
        const admin = requireAdmin(req, res);
        if (!admin) return;
        try {
            const raw = fs.readFileSync(config.logFile, 'utf8').trim();
            const logs = raw ? raw.split('\n').map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean).reverse() : [];
            return sendJson(res, 200, { logs });
        } catch {
            return sendJson(res, 200, { logs: [] });
        }
    }

    // 404 fallback
    sendJson(res, 404, { error: 'API route not found.' });
}

module.exports = { routeApi };

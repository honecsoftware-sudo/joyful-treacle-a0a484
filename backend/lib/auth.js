const crypto = require('crypto');
const fs = require('fs');
const config = require('../config/app');

let _secret = null;

function getSecret() {
    if (_secret) return _secret;
    try {
        _secret = fs.readFileSync(config.secretFile, 'utf8').trim();
    } catch {
        _secret = crypto.randomBytes(48).toString('hex');
        fs.writeFileSync(config.secretFile, _secret);
    }
    return _secret;
}

// Simple signed token: base64(payload).HMAC
function signToken(payload) {
    const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = crypto.createHmac('sha256', getSecret()).update(data).digest('hex');
    return `${data}.${sig}`;
}

function verifyToken(token) {
    try {
        const [data, sig] = token.split('.');
        const expected = crypto.createHmac('sha256', getSecret()).update(data).digest('hex');
        if (sig !== expected) return null;
        return JSON.parse(Buffer.from(data, 'base64url').toString());
    } catch {
        return null;
    }
}

function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
    const [salt, hash] = stored.split(':');
    const attempt = crypto.scryptSync(password, salt, 64).toString('hex');
    return attempt === hash;
}

function extractToken(req) {
    const auth = req.headers['authorization'] || '';
    if (auth.startsWith('Bearer ')) return auth.slice(7);
    return null;
}

module.exports = { signToken, verifyToken, hashPassword, verifyPassword, extractToken };

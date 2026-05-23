const fs = require('fs');
const config = require('../config/app');

const SCHEMA_VERSION = 2;

function readDb() {
    try {
        return JSON.parse(fs.readFileSync(config.dbFile, 'utf8'));
    } catch {
        return freshDb();
    }
}

function writeDb(db) {
    fs.writeFileSync(config.dbFile, JSON.stringify(db, null, 2));
}

function freshDb() {
    return {
        users: [],
        messages: [],
        newsletter: [],
        meta: { schemaVersion: SCHEMA_VERSION, createdAt: new Date().toISOString() },
    };
}

function ensureDatabase() {
    try {
        const db = readDb();
        if (!db.meta || db.meta.schemaVersion !== SCHEMA_VERSION) {
            const migrated = { ...freshDb(), users: db.users || [], messages: db.messages || [], newsletter: db.newsletter || [] };
            writeDb(migrated);
        }
    } catch {
        writeDb(freshDb());
    }
}

module.exports = { readDb, writeDb, ensureDatabase };

const fs = require('fs');
const config = require('../config/app');

function writeLog(level, message, extra = {}) {
    const entry = JSON.stringify({ at: new Date().toISOString(), level, message, ...extra });
    try {
        fs.appendFileSync(config.logFile, entry + '\n');
    } catch {
        // never crash the server over a log write
    }
}

module.exports = { writeLog };

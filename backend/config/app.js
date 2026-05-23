const path = require('path');

module.exports = {
    port: 3000,
    rootDir: path.resolve(__dirname, '../../'),
    dataDir: path.resolve(__dirname, '../../data'),
    dbFile: path.resolve(__dirname, '../../data/db.json'),
    logFile: path.resolve(__dirname, '../../data/app.log'),
    secretFile: path.resolve(__dirname, '../../data/auth-secret.txt'),
};

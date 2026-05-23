// backend/scripts/smoke-test.js
// Run while server is up: node backend/scripts/smoke-test.js

const BASE = 'http://localhost:3000';
const uid  = Date.now();

async function req(method, path, body, token) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const r = await fetch(`${BASE}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const json = await r.json().catch(() => ({}));
    return { status: r.status, json };
}

async function run() {
    let pass = 0; let fail = 0;

    function check(label, cond) {
        if (cond) { console.log(`  ✅ ${label}`); pass++; }
        else       { console.log(`  ❌ ${label}`); fail++; }
    }

    console.log('\n── Health ──');
    const health = await req('GET', '/api/health');
    check('GET /api/health → 200', health.status === 200);

    console.log('\n── Register admin (first user) ──');
    const reg1 = await req('POST', '/api/register', { name: 'Admin', email: `admin-${uid}@honec.test`, password: 'pass1234' });
    check('register → 201', reg1.status === 201);
    check('role is admin (first account)', reg1.json.user?.role === 'admin');
    const adminToken = reg1.json.token;

    console.log('\n── Register second user ──');
    const reg2 = await req('POST', '/api/register', { name: 'User', email: `user-${uid}@honec.test`, password: 'pass1234' });
    check('register → 201', reg2.status === 201);
    check('role is user (second account)', reg2.json.user?.role === 'user');
    const userToken = reg2.json.token;

    console.log('\n── Login ──');
    const login = await req('POST', '/api/login', { email: `admin-${uid}@honec.test`, password: 'pass1234' });
    check('login → 200', login.status === 200);

    console.log('\n── /api/me ──');
    const me = await req('GET', '/api/me', null, adminToken);
    check('/api/me → 200', me.status === 200);
    check('returns user object', !!me.json.user);

    console.log('\n── Contact message ──');
    const msg = await req('POST', '/api/messages', { name: 'Test', email: 'test@honec.test', subject: 'Hello', message: 'Test message' });
    check('POST message → 201', msg.status === 201);
    const msgId = msg.json.messageId;

    console.log('\n── Admin: view messages ──');
    const msgs = await req('GET', '/api/messages', null, adminToken);
    check('GET messages → 200', msgs.status === 200);
    check('messages array present', Array.isArray(msgs.json.messages));

    console.log('\n── Admin: mark message read ──');
    const patch = await req('PATCH', `/api/messages/${msgId}/status`, { status: 'read' }, adminToken);
    check('PATCH status → 200', patch.status === 200);

    console.log('\n── Non-admin cannot view messages ──');
    const noAccess = await req('GET', '/api/messages', null, userToken);
    check('non-admin → 403', noAccess.status === 403);

    console.log('\n── Admin: view users ──');
    const users = await req('GET', '/api/users', null, adminToken);
    check('GET /api/users → 200', users.status === 200);
    check('users array present', Array.isArray(users.json.users));

    console.log('\n── Newsletter ──');
    const nl = await req('POST', '/api/newsletter', { email: `nl-${uid}@honec.test` });
    check('newsletter → 200', nl.status === 200);

    console.log('\n── Logs (admin only) ──');
    const logs = await req('GET', '/api/logs', null, adminToken);
    check('GET /api/logs → 200', logs.status === 200);
    check('logs array present', Array.isArray(logs.json.logs));

    console.log(`\n${'─'.repeat(40)}`);
    console.log(`Results: ${pass} passed, ${fail} failed`);
    if (fail === 0) console.log('✅ SMOKE TEST PASSED\n');
    else { console.log('❌ SMOKE TEST FAILED\n'); process.exit(1); }
}

run().catch(err => { console.error(err); process.exit(1); });

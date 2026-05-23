const API_BASE = '';

function showStatus(element, message, isError = false) {
    if (!element) return;
    element.textContent = message;
    element.style.color = isError ? '#7d370d' : '#2d7a4f';
}

function getSavedUser() {
    try { return JSON.parse(localStorage.getItem('honecUser') || 'null'); } catch { return null; }
}

async function apiRequest(path, options = {}) {
    const token = localStorage.getItem('honecToken');
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Something went wrong.');
    return data;
}

function escapeHtml(value) {
    return String(value)
        .replaceAll('&', '&amp;').replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;');
}

const burger = document.querySelector('.burger');
const nav    = document.querySelector('.site-nav');
if (burger && nav) {
    burger.addEventListener('click', () => {
        const isOpen = nav.classList.toggle('active');
        burger.classList.toggle('active', isOpen);
        burger.setAttribute('aria-expanded', String(isOpen));
    });
}

const userBadge = document.querySelector('#userBadge');
if (userBadge) {
    const user = getSavedUser();
    userBadge.textContent = user ? `${user.name} (${user.role})` : 'Not logged in';
}

const newsletterForm = document.querySelector('#newsletterForm');
if (newsletterForm) {
    newsletterForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = newsletterForm.querySelector('input[type="email"]').value.trim();
        try {
            await apiRequest('/api/newsletter', { method: 'POST', body: JSON.stringify({ email }) });
            alert('Thank you for subscribing!');
            newsletterForm.reset();
        } catch (err) { alert(err.message); }
    });
}

const contactForm = document.querySelector('#contactForm');
if (contactForm) {
    contactForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const status = contactForm.querySelector('.form-status');
        try {
            await apiRequest('/api/messages', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(contactForm))) });
            showStatus(status, 'Thank you. Your message was saved.');
            contactForm.reset();
        } catch (err) { showStatus(status, err.message, true); }
    });
}

const registerForm = document.querySelector('#registerForm');
if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const status = registerForm.querySelector('.form-status');
        try {
            const data = await apiRequest('/api/register', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(registerForm))) });
            saveLogin(data);
            showStatus(status, `Registered as ${data.user.role}.`);
            registerForm.reset();
        } catch (err) { showStatus(status, err.message, true); }
    });
}

const loginForm = document.querySelector('#loginForm');
if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const status = loginForm.querySelector('.form-status');
        try {
            const data = await apiRequest('/api/login', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(loginForm))) });
            saveLogin(data);
            showStatus(status, `Logged in as ${data.user.role}.`);
            loginForm.reset();
        } catch (err) { showStatus(status, err.message, true); }
    });
}

function saveLogin(data) {
    localStorage.setItem('honecToken', data.token);
    localStorage.setItem('honecUser', JSON.stringify(data.user));
    const badge = document.querySelector('#userBadge');
    if (badge) badge.textContent = `${data.user.name} (${data.user.role})`;
}

const logoutButton = document.querySelector('#logoutButton');
if (logoutButton) {
    logoutButton.addEventListener('click', async () => {
        try { await apiRequest('/api/logout', { method: 'POST', body: '{}' }); } catch {}
        localStorage.removeItem('honecToken');
        localStorage.removeItem('honecUser');
        window.location.href = 'auth.html';
    });
}

const messagesList = document.querySelector('#messagesList');
if (messagesList) loadDashboard();

async function loadDashboard() {
    const status  = document.querySelector('.messages-status');
    const logsList  = document.querySelector('#logsList');
    const usersList = document.querySelector('#usersList');

    try {
        const me = await apiRequest('/api/me');
        localStorage.setItem('honecUser', JSON.stringify(me.user));
        const badge = document.querySelector('#userBadge');
        if (badge) badge.textContent = `${me.user.name} (${me.user.role})`;

        if (me.user.role !== 'admin') {
            showStatus(status, 'Only admin users can view this dashboard.', true);
            return;
        }

        showStatus(status, '');
        await Promise.all([loadMessages(), loadLogs(), loadUsers()]);
    } catch (err) {
        showStatus(status, `${err.message} — please login first.`, true);
    }
}

async function loadMessages() {
    if (!messagesList) return;
    const data = await apiRequest('/api/messages');

    if (!data.messages.length) { messagesList.innerHTML = '<p>No messages yet.</p>'; return; }

    messagesList.innerHTML = data.messages.map(item => `
        <article class="message-card" data-id="${escapeHtml(item.id)}">
            <div class="message-card-header">
                <h3>${escapeHtml(item.subject || 'New message')}</h3>
                <time>${new Date(item.createdAt).toLocaleString()}</time>
            </div>
            <p><strong>Status:</strong> <span class="status-pill status-${escapeHtml(item.status)}">${escapeHtml(item.status || 'new')}</span></p>
            <p><strong>Name:</strong> ${escapeHtml(item.name)}</p>
            <p><strong>Email:</strong> ${escapeHtml(item.email)}</p>
            <p>${escapeHtml(item.message)}</p>
            <div class="card-actions">
                <button type="button" class="small-action" data-mark-read="${escapeHtml(item.id)}">Mark read</button>
                <button type="button" class="small-action danger" data-delete-msg="${escapeHtml(item.id)}">Delete</button>
            </div>
        </article>
    `).join('');

    messagesList.querySelectorAll('[data-mark-read]').forEach(btn => {
        btn.addEventListener('click', async () => {
            try {
                await apiRequest(`/api/messages/${btn.dataset.markRead}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'read' }) });
                await loadMessages(); await loadLogs();
            } catch (err) { alert(err.message); }
        });
    });

    messagesList.querySelectorAll('[data-delete-msg]').forEach(btn => {
        btn.addEventListener('click', async () => {
            if (!confirm('Delete this message?')) return;
            try {
                await apiRequest(`/api/messages/${btn.dataset.deleteMsg}`, { method: 'DELETE' });
                await loadMessages(); await loadLogs();
            } catch (err) { alert(err.message); }
        });
    });
}

async function loadLogs() {
    const logsList = document.querySelector('#logsList');
    if (!logsList) return;
    const data = await apiRequest('/api/logs');
    if (!data.logs.length) { logsList.innerHTML = '<p>No logs yet.</p>'; return; }
    logsList.innerHTML = data.logs.map(log => `
        <article class="log-card ${escapeHtml(log.level || 'info')}">
            <strong>${escapeHtml(log.level || 'info')}</strong>
            <span>${escapeHtml(log.at || '')}</span>
            <p>${escapeHtml(log.message || '')}</p>
        </article>
    `).join('');
}

async function loadUsers() {
    const usersList = document.querySelector('#usersList');
    if (!usersList) return;
    const data = await apiRequest('/api/users');
    if (!data.users.length) { usersList.innerHTML = '<p>No users yet.</p>'; return; }
    const me = getSavedUser();
    usersList.innerHTML = data.users.map(u => `
        <article class="message-card">
            <div class="message-card-header">
                <h3>${escapeHtml(u.name)}</h3>
                <span class="status-pill status-${escapeHtml(u.role)}">${escapeHtml(u.role)}</span>
            </div>
            <p><strong>Email:</strong> ${escapeHtml(u.email)}</p>
            <p><strong>Joined:</strong> ${new Date(u.createdAt).toLocaleString()}</p>
            <div class="card-actions">
                ${u.id !== me?.id
                    ? `<button type="button" class="small-action danger" data-delete-user="${escapeHtml(u.id)}">Delete user</button>`
                    : `<span class="eyebrow">You</span>`}
            </div>
        </article>
    `).join('');

    usersList.querySelectorAll('[data-delete-user]').forEach(btn => {
        btn.addEventListener('click', async () => {
            if (!confirm('Delete this user? This cannot be undone.')) return;
            try {
                await apiRequest(`/api/users/${btn.dataset.deleteUser}`, { method: 'DELETE' });
                await loadUsers(); await loadLogs();
            } catch (err) { alert(err.message); }
        });
    });
}

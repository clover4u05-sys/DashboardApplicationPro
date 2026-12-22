
const express = require('express');
const session = require('express-session');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const PUBLIC_DIR = path.join(__dirname, 'public');
const USERS_FILE = path.join(DATA_DIR, 'users.json');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(PUBLIC_DIR, { recursive: true });

app.set('trust proxy', 1);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.use(session({
  name: 'portal.sid',
  secret: process.env.SESSION_SECRET || 'change-this-secret-before-production',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 1000 * 60 * 60 * 12
  }
}));

// --------------------------------------------------
// DASHBOARD CONFIGURATION
// --------------------------------------------------

const DASHBOARDS = {
  md: 'MD_Office_Dashboard (pro).html',
  crm: 'Customer_Relation_Dashboard (pro).html',
  hr: 'HRD_Dashboard (pro).html',
  finance: 'account_finance_operations_dashboard (pro).html',
  administration: 'Administration_Dashboard (pro).html',
  mdMeeting: 'MD_Office_Meeting (pro).html',
  payment: 'Payment_Dashboard (pro).html'
};

// Legacy filenames: redirect old links to actual dashboard files.
const LEGACY_DASHBOARD_ALIASES = {
  'MDOfficeDashboard.html': DASHBOARDS.md,
  'CustomerRelationDashboard.html': DASHBOARDS.crm,
  'HrdDashboard.html': DASHBOARDS.hr
};

const DATA_KEY_ALIASES = {
  md: 'md',
  md_dashboard: 'md',
  mdoffice: 'md',
  md_office: 'md',
  'md-office': 'md',

  crm: 'crm',
  crm_dashboard: 'crm',
  customer_relation: 'crm',
  customerrelation: 'crm',
  'customer-relation': 'crm',

  hr: 'hr',
  hr_dashboard: 'hr',
  hrd: 'hr',

  finance: 'finance',
  finance_dashboard: 'finance',
  account_finance: 'finance',
  account_finance_operations: 'finance',

  administration: 'administration',
  administration_dashboard: 'administration',
  admin: 'administration',
  admin_dashboard: 'administration',

  md_meeting: 'mdMeeting',
  mdmeeting: 'mdMeeting',
  meeting: 'mdMeeting',

  payment: 'payment',
  payment_dashboard: 'payment'
};

// --------------------------------------------------
// GENERAL HELPERS
// --------------------------------------------------

function sendError(res, status, message) {
  return res.status(status).json({
    ok: false,
    success: false,
    error: message
  });
}

function writeJsonFile(filePath, value) {
  const temporaryPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;

  fs.writeFileSync(
    temporaryPath,
    JSON.stringify(value, null, 2),
    'utf8'
  );

  fs.renameSync(temporaryPath, filePath);
}

function normalizeRole(rawRole) {
  const role = String(rawRole || '').trim().toLowerCase();

  if (['management', 'admin', 'md'].includes(role)) {
    return 'Management';
  }

  if (['hod', 'manager', 'head'].includes(role)) {
    return 'HOD';
  }

  return 'Staff';
}

function normalizeDepartment(value) {
  return String(value || '').trim();
}

function normalizeDepartmentKey(value) {
  return normalizeDepartment(value)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function isManagement(user) {
  return Boolean(user && normalizeRole(user.role) === 'Management');
}



function normalizeDashboardKey(rawKey) {
  const k = String(rawKey || '').trim().toLowerCase();

  // MD Office
  if (
    k === 'md' ||
    k === 'md_dashboard' ||
    k === 'mdoffice' ||
    k === 'md_office' ||
    k === 'md-office'
  ) return 'md';

  // Customer Relation
  if (
    k === 'crm' ||
    k === 'crm_dashboard' ||
    k === 'customer_relation' ||
    k === 'customerrelation' ||
    k === 'customer-relation'
  ) return 'crm';

  // HRD
  if (
    k === 'hr' ||
    k === 'hr_dashboard' ||
    k === 'hrd'
  ) return 'hr';

  // Finance
  if (
    k === 'finance' ||
    k === 'finance_dashboard' ||
    k === 'account_finance' ||
    k === 'account_finance_operations'
  ) return 'finance';

  // Administration
  if (
    k === 'administration' ||
    k === 'admin' ||
    k === 'administration_dashboard' ||
    k === 'admin_dashboard'
  ) return 'administration';

  // MD Office Meeting
  if (
    k === 'md_meeting' ||
    k === 'mdmeeting' ||
    k === 'meeting'
  ) return 'mdMeeting';

  // Payment
  if (
    k === 'payment' ||
    k === 'payment_dashboard'
  ) return 'payment';

  return null;
}


// --------------------------------------------------
// DEPARTMENT HELPERS
// --------------------------------------------------

function getDepartmentType(department) {
  let dept = normalizeDepartmentKey(department);

  // Remove common department suffixes.
  // Example: HR Department -> hr
  // Example: Finance Dept -> finance
  dept = dept.replace(/department$/, '');
  dept = dept.replace(/dept$/, '');

  // Customer Relation / CRM Department
  if (
    [
      'crm',
      'customerrelation',
      'customerrelations',
      'customerrelationship',
      'customerrelationships'
    ].includes(dept) ||
    dept.includes('property')
  ) {
    return 'crm';
  }

  // MD Office Department
  if (
    ['md', 'mdoffice'].includes(dept)
  ) {
    return 'md';
  }

  // Human Resources Department
  if (
    [
      'hr',
      'hrd',
      'humanresource',
      'humanresources',
      'humanresourcedevelopment'
    ].includes(dept)
  ) {
    return 'hr';
  }

  // Administration Department
  if (
    ['administration', 'admin'].includes(dept)
  ) {
    return 'administration';
  }

  // Finance Department
  if (
    [
      'finance',
      'accountfinance',
      'accountfinanceoperations',
      'accounting',
      'accounts',
      'account',
      'accountingfinance'
    ].includes(dept)
  ) {
    return 'finance';
  }

  // Payment Department
  if (
    ['payment', 'payments'].includes(dept)
  ) {
    return 'payment';
  }

  // MD Office Meeting Department
  if (
    ['mdmeeting', 'mdofficemeeting'].includes(dept)
  ) {
    return 'mdMeeting';
  }

  // Management / All Departments
  if (
    ['all', 'management'].includes(dept)
  ) {
    return 'all';
  }

  return 'other';
}

// --------------------------------------------------
// DEPARTMENT DATA ACCESS
// --------------------------------------------------

function canAccessDataKey(role, department, key) {
  if (normalizeRole(role) === 'Management') {
    return true;
  }

  const deptType = getDepartmentType(department);

  // HOD and Staff can access only their own department data.
  return deptType !== 'other' &&
    deptType !== 'all' &&
    deptType === key;
}

// --------------------------------------------------
// PASSWORD SECURITY
// --------------------------------------------------

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(
    String(password),
    salt,
    64
  ).toString('hex');

  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash, separateSalt = '') {
  if (!storedHash) return false;

  try {
    const stored = String(storedHash);

    if (stored.includes(':')) {
      const parts = stored.split(':');

      if (parts.length !== 2 || !parts[0] || !parts[1]) {
        return false;
      }

      const salt = parts[0];
      const originalHex = parts[1];

      if (!/^[a-f0-9]+$/i.test(originalHex)) {
        return false;
      }

      const originalBuffer = Buffer.from(originalHex, 'hex');

      const derivedBuffer = crypto.scryptSync(
        String(password),
        salt,
        64
      );

      if (originalBuffer.length !== derivedBuffer.length) {
        return false;
      }

      return crypto.timingSafeEqual(
        derivedBuffer,
        originalBuffer
      );
    }

    if (separateSalt) {
      const originalBuffer = Buffer.from(stored, 'hex');

      if (originalBuffer.length === 0) {
        return false;
      }

      const derivedBuffer = crypto.scryptSync(
        String(password),
        String(separateSalt),
        originalBuffer.length
      );

      if (originalBuffer.length !== derivedBuffer.length) {
        return false;
      }

      return crypto.timingSafeEqual(
        derivedBuffer,
        originalBuffer
      );
    }

    return false;
  } catch (error) {
    console.error('Password verification error:', error.message);
    return false;
  }
}

// --------------------------------------------------
// USER DATABASE
// --------------------------------------------------

function loadUsers() {
  const defaultUser = String(process.env.ADMIN_USER || 'admin').trim();
  const defaultPass = String(process.env.ADMIN_PASS || 'Admin@12345');

  if (!fs.existsSync(USERS_FILE)) {
    const initialData = {
      users: [{
        username: defaultUser,
        name: 'Executive Management',
        role: 'Management',
        department: 'ALL',
        enabled: true,
        passwordHash: hashPassword(defaultPass),
        updatedAt: new Date().toISOString()
      }]
    };

    writeJsonFile(USERS_FILE, initialData);

    console.log('Initial Management account created.');

    return initialData;
  }

  let parsed;

  try {
    parsed = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
  } catch (error) {
    console.error('users.json could not be read:', error.message);
    throw new Error('users.json is invalid. Please restore a valid backup.');
  }

  const users = Array.isArray(parsed)
    ? parsed
    : parsed && Array.isArray(parsed.users)
      ? parsed.users
      : null;

  if (!users) {
    throw new Error('users.json has an unsupported format.');
  }

  return { users };
}

function saveUsers(data) {
  if (!data || !Array.isArray(data.users)) {
    throw new Error('Invalid users data.');
  }

  writeJsonFile(USERS_FILE, data);
}

function publicUser(user) {
  const role = normalizeRole(user.role);

  const department = role === 'Management'
    ? 'ALL'
    : normalizeDepartment(user.department || 'HR');

  return {
    username: user.username,
    name: user.name || user.username,
    role,
    department,
    enabled: user.enabled !== false && user.active !== false,
    updatedAt: user.updatedAt || null
  };
}

// --------------------------------------------------
// PERMISSIONS
// --------------------------------------------------

function resolveDashboardForUser(role, department) {
  const cleanRole = normalizeRole(role);

  // Management starts at MD Office.
  // Management can access all seven dashboards.
 if (cleanRole === 'Management') {
  return '/index.html';
}

  const deptType = getDepartmentType(department);

  const departmentDashboard = {
    md: DASHBOARDS.md,
    crm: DASHBOARDS.crm,
    hr: DASHBOARDS.hr,
    finance: DASHBOARDS.finance,
    administration: DASHBOARDS.administration,
    payment: DASHBOARDS.payment,
    mdMeeting: DASHBOARDS.mdMeeting
  };

  const dashboard = departmentDashboard[deptType];

  // Never send an unknown department to another department's dashboard.
  if (!dashboard) {
    return null;
  }

  return `/${dashboard}`;
}

function isDashboardAllowedForUser(role, department, fileName) {
  const cleanRole = normalizeRole(role);

  // Management can access all seven dashboards.
  if (cleanRole === 'Management') {
    return true;
  }

  const allowedDashboard = resolveDashboardForUser(
    cleanRole,
    department
  );

  if (!allowedDashboard) {
    return false;
  }

  const target = path.basename(String(fileName || '')).toLowerCase();
  const allowed = path.basename(allowedDashboard).toLowerCase();

  return target === allowed;
}

function getPermissionsForRole(role, department) {
  const cleanRole = normalizeRole(role);

  const dept = cleanRole === 'Management'
    ? 'ALL'
    : normalizeDepartment(department || 'HR');

  return {
    role: cleanRole,
    department: dept,
    canViewAllDepartments: cleanRole === 'Management',
    canManageData: cleanRole === 'Management' || cleanRole === 'HOD',
    canAssignTasks: cleanRole === 'Management' || cleanRole === 'HOD',
    canManageUsers: cleanRole === 'Management',
    defaultDashboard: resolveDashboardForUser(cleanRole, dept)
  };
}

// --------------------------------------------------
// AUTHENTICATION MIDDLEWARE
// --------------------------------------------------

function requireAuthApi(req, res, next) {
  if (req.session && req.session.user) {
    return next();
  }

  return sendError(res, 401, 'Unauthorized. Please log in again.');
}

function requireAuthPage(req, res, next) {
  if (req.session && req.session.user) {
    return next();
  }

  return res.redirect('/login.html');
}

function requireManagement(req, res, next) {
  if (!isManagement(req.session.user)) {
    return sendError(res, 403, 'Management permission is required.');
  }

  return next();
}

// --------------------------------------------------
// LIVE UPDATE SYSTEM (SSE)
// --------------------------------------------------

const sseClients = new Set();

function broadcastUpdate(payload) {
  const message = `data: ${JSON.stringify(payload)}\n\n`;

  for (const client of sseClients) {
    try {
      client.write(message);
    } catch (error) {
      sseClients.delete(client);
    }
  }
}

// --------------------------------------------------
// HEALTH CHECK
// --------------------------------------------------

app.get('/api/health', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');

  return res.json({
    ok: true,
    success: true,
    status: 'running',
    timestamp: new Date().toISOString()
  });
});

// --------------------------------------------------
// LOGIN PAGE
// --------------------------------------------------

app.get('/login.html', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');

  if (req.session && req.session.user) {
    const permissions = getPermissionsForRole(
      req.session.user.role,
      req.session.user.department
    );

    if (!permissions.defaultDashboard) {
      return res.status(403).send(
        'Your account department has no dashboard assigned. Please contact Management.'
      );
    }

    return res.redirect(permissions.defaultDashboard);
  }

  return res.sendFile(path.join(PUBLIC_DIR, 'login.html'));
});

// --------------------------------------------------
// LOGIN API
// --------------------------------------------------

app.post('/api/login', (req, res) => {
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');

  if (!username || !password) {
    return sendError(res, 400, 'Username နှင့် Password ထည့်ပါ။');
  }

  let db;

  try {
    db = loadUsers();
  } catch (error) {
    return sendError(res, 500, error.message);
  }

  const found = db.users.find(user =>
    String(user.username || '').toLowerCase() === username.toLowerCase()
  );

  if (!found) {
    return sendError(res, 401, 'Username သို့မဟုတ် Password မှားယွင်းနေပါသည်။');
  }

  if (found.enabled === false || found.active === false) {
    return sendError(res, 403, 'ဤ Account Access ကို ပိတ်ထားပါသည် (OFF)။');
  }

  if (!verifyPassword(password, found.passwordHash, found.salt || '')) {
    return sendError(res, 401, 'Username သို့မဟုတ် Password မှားယွင်းနေပါသည်။');
  }

  const role = normalizeRole(found.role);

  const department = role === 'Management'
    ? 'ALL'
    : normalizeDepartment(found.department || 'HR');

  const permissions = getPermissionsForRole(role, department);

  if (!permissions.defaultDashboard) {
    return sendError(
      res,
      403,
      `ဤ Department (${department}) အတွက် Dashboard သတ်မှတ်ထားခြင်း မရှိသေးပါ။ Management ကို ဆက်သွယ်ပါ။`
    );
  }

  req.session.user = {
    username: found.username,
    name: found.name || found.username,
    role,
    department,
    permissions
  };

  req.session.save(error => {
    if (error) {
      return sendError(res, 500, 'Login session could not be saved.');
    }

    return res.json({
      ok: true,
      success: true,
      user: req.session.user,
      redirectTo: permissions.defaultDashboard
    });
  });
});

// --------------------------------------------------
// LOGOUT API
// --------------------------------------------------

app.post('/api/logout', (req, res) => {
  req.session.destroy(error => {
    res.clearCookie('portal.sid');

    if (error) {
      return sendError(res, 500, 'Logout failed.');
    }

    return res.json({
      ok: true,
      success: true
    });
  });
});

// --------------------------------------------------
// CURRENT USER API
// --------------------------------------------------

app.get('/api/me', requireAuthApi, (req, res) => {
  let db;

  try {
    db = loadUsers();
  } catch (error) {
    return sendError(res, 500, error.message);
  }

  const sessionUser = req.session.user;

  const freshUser = db.users.find(user =>
    String(user.username || '').toLowerCase() ===
    String(sessionUser.username || '').toLowerCase()
  );

  if (!freshUser || freshUser.enabled === false || freshUser.active === false) {
    return req.session.destroy(() => {
      res.clearCookie('portal.sid');
      res.setHeader('Cache-Control', 'no-store');

      return sendError(res, 401, 'Account unavailable. Please log in again.');
    });
  }

  const role = normalizeRole(freshUser.role);

  const department = role === 'Management'
    ? 'ALL'
    : normalizeDepartment(freshUser.department || 'HR');

  const permissions = getPermissionsForRole(role, department);

  req.session.user = {
    username: freshUser.username,
    name: freshUser.name || freshUser.username,
    role,
    department,
    permissions
  };

  res.setHeader('Cache-Control', 'no-store');

  req.session.save(error => {
    if (error) {
      return sendError(res, 500, 'Session update failed.');
    }

    return res.json({
      ok: true,
      success: true,
      user: req.session.user
    });
  });
});

// --------------------------------------------------
// USER LIST API
// --------------------------------------------------

app.get('/api/users', requireAuthApi, requireManagement, (req, res) => {
  let db;

  try {
    db = loadUsers();
  } catch (error) {
    return sendError(res, 500, error.message);
  }

  return res.json({
    ok: true,
    success: true,
    users: db.users.map(publicUser)
  });
});

// --------------------------------------------------
// CREATE USER API
// --------------------------------------------------

app.post('/api/users', requireAuthApi, requireManagement, (req, res) => {
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');
  const name = String(req.body.name || username).trim();

  const role = normalizeRole(req.body.role || 'Staff');

  const department = role === 'Management'
    ? 'ALL'
    : normalizeDepartment(req.body.department || 'HR');

  if (!username || !password) {
    return sendError(res, 400, 'Username and password are required.');
  }

  if (username.length < 2 || username.length > 50) {
    return sendError(res, 400, 'Username must be between 2 and 50 characters.');
  }

  if (password.length < 3) {
    return sendError(res, 400, 'Password ကို အနည်းဆုံး ၃ လုံး ထည့်ပါ။');
  }

  let db;

  try {
    db = loadUsers();
  } catch (error) {
    return sendError(res, 500, error.message);
  }

  const exists = db.users.some(user =>
    String(user.username || '').toLowerCase() === username.toLowerCase()
  );

  if (exists) {
    return sendError(res, 409, 'Username already exists.');
  }

  const newUser = {
    username,
    name,
    role,
    department,
    enabled: req.body.enabled === false ? false : true,
    passwordHash: hashPassword(password),
    updatedAt: new Date().toISOString()
  };

  db.users.push(newUser);

  try {
    saveUsers(db);
  } catch (error) {
    return sendError(res, 500, 'Could not save the new account.');
  }

  broadcastUpdate({
    type: 'settings-updated',
    username,
    updatedAt: newUser.updatedAt,
    updatedBy: req.session.user.username
  });

  return res.status(201).json({
    ok: true,
    success: true,
    message: `${username} Account ကို ဖန်တီးပြီးပါပြီ။`,
    user: publicUser(newUser)
  });
});

// --------------------------------------------------
// CREATE / UPDATE USER PASSWORD AND SETTINGS API
// --------------------------------------------------

app.post('/api/users/password', requireAuthApi, requireManagement, (req, res) => {
  const targetUsername = String(req.body.username || '').trim();
  const newPassword = String(req.body.newPassword || '');

  if (!targetUsername) {
    return sendError(res, 400, 'Username ထည့်ပါ။');
  }

  const nextRole = req.body.role !== undefined
    ? normalizeRole(req.body.role)
    : null;

  const nextDepartment = nextRole === 'Management'
    ? 'ALL'
    : req.body.department !== undefined
      ? normalizeDepartment(req.body.department)
      : null;

  const nextName = req.body.name !== undefined
    ? String(req.body.name || targetUsername).trim()
    : null;

  const nextEnabled = req.body.enabled !== undefined
    ? req.body.enabled !== false
    : req.body.active !== undefined
      ? req.body.active !== false
      : null;

  if (newPassword && newPassword.length < 3) {
    return sendError(res, 400, 'Password ကို အနည်းဆုံး ၃ လုံး ထည့်ပါ။');
  }

  let db;

  try {
    db = loadUsers();
  } catch (error) {
    return sendError(res, 500, error.message);
  }

  const index = db.users.findIndex(user =>
    String(user.username || '').toLowerCase() === targetUsername.toLowerCase()
  );

  if (index >= 0) {
    const user = db.users[index];

    if (newPassword) {
      user.passwordHash = hashPassword(newPassword);
      delete user.salt;
    }

    if (nextName !== null) user.name = nextName;
    if (nextRole !== null) user.role = nextRole;

    if (nextDepartment !== null) {
      user.department = nextDepartment;
    } else if (nextRole === 'Management') {
      user.department = 'ALL';
    }

    if (nextEnabled !== null) {
      user.enabled = nextEnabled;
    }

    user.updatedAt = new Date().toISOString();
  } else {
    if (!newPassword) {
      return sendError(res, 400, 'Account အသစ်အတွက် Password ထည့်ပါ။');
    }

    db.users.push({
      username: targetUsername,
      name: nextName || targetUsername,
      role: nextRole || 'Staff',
      department: nextDepartment || 'HR',
      enabled: nextEnabled === null ? true : nextEnabled,
      passwordHash: hashPassword(newPassword),
      updatedAt: new Date().toISOString()
    });
  }

  try {
    saveUsers(db);
  } catch (error) {
    return sendError(res, 500, 'Account ကို သိမ်းဆည်း၍ မရပါ။');
  }

  broadcastUpdate({
    type: 'settings-updated',
    username: targetUsername,
    updatedAt: new Date().toISOString(),
    updatedBy: req.session.user.username
  });

  return res.json({
    ok: true,
    success: true,
    message: `${targetUsername} Account ကို သိမ်းဆည်းပြီးပါပြီ။`
  });
});

// --------------------------------------------------
// DELETE USER API
// --------------------------------------------------

app.delete('/api/users/:username', requireAuthApi, requireManagement, (req, res) => {
  const target = String(req.params.username || '').trim();

  if (!target) {
    return sendError(res, 400, 'Username မမှန်ပါ။');
  }

  if (
    target.toLowerCase() ===
    String(req.session.user.username || '').toLowerCase()
  ) {
    return sendError(res, 400, 'လက်ရှိ Login ဝင်ထားသော Account ကို ဖျက်၍မရပါ။');
  }

  let db;

  try {
    db = loadUsers();
  } catch (error) {
    return sendError(res, 500, error.message);
  }

  const filtered = db.users.filter(user =>
    String(user.username || '').toLowerCase() !== target.toLowerCase()
  );

  if (filtered.length === db.users.length) {
    return sendError(res, 404, 'Account မတွေ့ပါ။');
  }

  if (filtered.length === 0) {
    return sendError(res, 400, 'အနည်းဆုံး Account တစ်ခု ကျန်ရှိနေရပါမည်။');
  }

  db.users = filtered;

  try {
    saveUsers(db);
  } catch (error) {
    return sendError(res, 500, 'Account ကို ဖျက်၍မရပါ။');
  }

  broadcastUpdate({
    type: 'settings-updated',
    username: target,
    deleted: true,
    updatedAt: new Date().toISOString(),
    updatedBy: req.session.user.username
  });

  return res.json({
    ok: true,
    success: true,
    message: `${target} ကို ဖျက်ပြီးပါပြီ။`
  });
});

// --------------------------------------------------
// LIVE UPDATE STREAM
// --------------------------------------------------

app.get('/api/stream', requireAuthApi, (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  res.write(`data: ${JSON.stringify({
    type: 'connected',
    ts: Date.now()
  })}\n\n`);

  sseClients.add(res);

  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch (error) {
      clearInterval(keepAlive);
      sseClients.delete(res);
    }
  }, 20000);

  req.on('close', () => {
    clearInterval(keepAlive);
    sseClients.delete(res);
  });
});

// --------------------------------------------------
// DATA FILE HELPERS
// --------------------------------------------------

function dataFile(rawKey) {
  const key = normalizeDashboardKey(rawKey);

  if (!key) {
    return null;
  }

  return path.join(DATA_DIR, `${key}-data.json`);
}

function readDashboardData(rawKey) {
  const key = normalizeDashboardKey(rawKey);

  if (!key) {
    return null;
  }

  const filePath = dataFile(key);

  if (!fs.existsSync(filePath)) {
    return {
      key,
      updatedAt: null,
      updatedBy: null,
      data: null
    };
  }

  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));

  return {
    key,
    updatedAt: parsed.updatedAt || null,
    updatedBy: parsed.updatedBy || null,
    data: Object.prototype.hasOwnProperty.call(parsed, 'data')
      ? parsed.data
      : parsed
  };
}

// --------------------------------------------------
// GET DASHBOARD DATA API
// --------------------------------------------------

app.get('/api/data/:key', requireAuthApi, (req, res) => {
  const key = normalizeDashboardKey(req.params.key);

  if (!key) {
    return sendError(res, 404, 'Unknown dashboard key.');
  }

  const user = req.session.user;

  if (!canAccessDataKey(user.role, user.department, key)) {
    return sendError(res, 403, 'ဤ Department Data ကို ဝင်ကြည့်ခွင့်မရှိပါ။');
  }

  try {
    const result = readDashboardData(key);

    return res.json({
      ok: true,
      success: true,
      key: result.key,
      updatedAt: result.updatedAt,
      updatedBy: result.updatedBy,
      data: result.data
    });
  } catch (error) {
    console.error('Read dashboard data error:', error.message);
    return sendError(res, 500, 'Failed to read stored data.');
  }
});

// --------------------------------------------------
// SAVE DASHBOARD DATA API
// --------------------------------------------------

app.post('/api/data/:key', requireAuthApi, (req, res) => {
  const requestedKey = String(req.params.key || '').trim().toLowerCase();
  const key = normalizeDashboardKey(requestedKey);

  if (!key) {
    return sendError(res, 404, 'Unknown dashboard key.');
  }

  const user = req.session.user;
  const permissions = getPermissionsForRole(user.role, user.department);

  if (!permissions.canManageData) {
    return sendError(
      res,
      403,
      'Staff အနေဖြင့် Data သိမ်းဆည်း/ပြင်ဆင်ခြင်းနှင့် Task Assign ခွင့် မရှိပါ။'
    );
  }

  if (!canAccessDataKey(user.role, user.department, key)) {
    return sendError(
      res,
      403,
      'မိမိ Department Data ကိုသာ ပြင်ဆင်ခွင့်ရှိပါသည်။'
    );
  }

  const filePath = dataFile(key);

  const data = req.body &&
    Object.prototype.hasOwnProperty.call(req.body, 'data')
      ? req.body.data
      : req.body;

  const payload = {
    updatedAt: new Date().toISOString(),
    updatedBy: user.username,
    role: permissions.role,
    department: permissions.department,
    data
  };

  try {
    writeJsonFile(filePath, payload);
  } catch (error) {
    console.error('Save dashboard data error:', error.message);
    return sendError(res, 500, 'Failed to save dashboard data.');
  }

  broadcastUpdate({
    type: 'data-updated',
    key,
    requestedKey,
    updatedAt: payload.updatedAt,
    updatedBy: payload.updatedBy
  });

  return res.json({
    ok: true,
    success: true,
    key,
    updatedAt: payload.updatedAt,
    updatedBy: payload.updatedBy,
    data: payload.data
  });
});

// --------------------------------------------------
// HOME PAGE
// --------------------------------------------------

app.get('/', requireAuthPage, (req, res) => {
  const permissions = getPermissionsForRole(
    req.session.user.role,
    req.session.user.department
  );

  if (!permissions.defaultDashboard) {
    return res.status(403).send(
      'Your account department has no dashboard assigned. Please contact Management.'
    );
  }

  return res.redirect(permissions.defaultDashboard);
});

// --------------------------------------------------
// LEGACY DASHBOARD URL REDIRECTS
// --------------------------------------------------

for (const [oldName, newName] of Object.entries(LEGACY_DASHBOARD_ALIASES)) {
  app.get(`/${oldName}`, (req, res) => {
    return res.redirect(
      302,
      `/${encodeURIComponent(newName).replace(/%20/g, '%20')}`
    );
  });
}

// --------------------------------------------------
// DASHBOARD HTML ACCESS CONTROL
// --------------------------------------------------

app.get(/\/[^/]+\.html$/i, requireAuthPage, (req, res, next) => {
  let safeName;

  try {
    safeName = decodeURIComponent(path.basename(req.path));
  } catch (error) {
    return sendError(res, 400, 'Invalid file name.');
  }

  const fullPath = path.join(PUBLIC_DIR, safeName);

  if (!fs.existsSync(fullPath)) {
    return next();
  }

  const user = req.session.user;

  if (!isDashboardAllowedForUser(user.role, user.department, safeName)) {
    const fallbackDashboard = resolveDashboardForUser(
      user.role,
      user.department
    );

    // Unknown department: deny access instead of redirecting to another department.
    if (!fallbackDashboard) {
      return res.status(403).send(
        'Access denied. Your account department has no assigned dashboard. Please contact Management.'
      );
    }

    const fallbackFile = path.basename(fallbackDashboard);

    // Redirect only when the fallback is a different dashboard.
    if (safeName.toLowerCase() !== fallbackFile.toLowerCase()) {
      return res.redirect(fallbackDashboard);
    }

    return res.status(403).send(
      'Access denied. Your account does not have permission to access this dashboard.'
    );
  }

  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  return res.sendFile(fullPath);
});

// --------------------------------------------------
// STATIC FILES
// --------------------------------------------------

app.use(
  express.static(PUBLIC_DIR, {
    index: false,
    setHeaders: (res, filePath) => {
      if (filePath.toLowerCase().endsWith('.html')) {
        res.setHeader(
          'Cache-Control',
          'no-cache, no-store, must-revalidate'
        );
      } else {
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      }
    }
  })
);

// --------------------------------------------------
// 404 HANDLER
// --------------------------------------------------

app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return sendError(res, 404, 'API endpoint not found.');
  }

  return res.status(404).send('Page not found.');
});

// --------------------------------------------------
// GLOBAL ERROR HANDLER
// --------------------------------------------------

app.use((error, req, res, next) => {
  console.error('Server error:', error);

  if (res.headersSent) {
    return next(error);
  }

  return sendError(res, 500, 'Internal server error.');
});

// --------------------------------------------------
// START SERVER
// --------------------------------------------------

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Data directory: ${DATA_DIR}`);

  if (process.env.NODE_ENV === 'production') {
    console.log('Production mode enabled.');
  }
});

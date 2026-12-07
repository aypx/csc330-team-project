
require('dotenv').config();

const express = require('express');
const path = require('path');
const crypto = require('crypto');
const session = require('express-session');
const {Pool} = require('pg');

const {
  parseMoney,
  validateIncome,
  validateSignup,
  validEntryId,
  totalIncome: sumIncome
} = require('./lib/budget-validation');

const app = express();
const PORT = process.env.PORT || 3000;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

const expenseCategories = [
  'Housing',
  'Bills & Utilities',
  'Groceries',
  'Transportation',
  'Dining',
  'Entertainment',
  'Shopping',
  'Health',
  'Other'
];

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({extended: false}));

app.use(session({
  secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
  resave: false,
  saveUninitialized: false,
  cookie: {httpOnly: true, sameSite: 'lax'}
}));

app.use((req, res, next) => {
  if (req.session.userId) {
    res.locals.currentUser = {
      id: req.session.userId,
      name: req.session.userName,
      email: req.session.userEmail
    };
  } else {
    res.locals.currentUser = null;
  }

  next();
});

function requireLogin(req, res, next) {
  if (!req.session.userId) {
    res.redirect('/signin');
    return;
  }

  req.userId = req.session.userId;
  next();
}

function passwordMatches(password, user) {
  const hash = crypto.scryptSync(password, user.password_salt, 64);
  return crypto.timingSafeEqual(hash, Buffer.from(user.password_hash, 'hex'));
}

function startSession(req, user, res, next) {
  req.session.regenerate(error => {
    if (error) return next(error);

    req.session.userId = user.id;
    req.session.userName = user.name;
    req.session.userEmail = user.email;

    res.redirect('/profile');
  });
}

function getCurrentMonth() {
  const today = new Date();

  const year = today.getFullYear();
  let month = today.getMonth() + 1;

  if (month < 10) {
    month = '0' + month;
  }

  return year + '-' + month;
}

function getCurrentDate() {
  const today = new Date();

  const year = today.getFullYear();
  let month = today.getMonth() + 1;
  let day = today.getDate();

  if (month < 10) {
    month = '0' + month;
  }

  if (day < 10) {
    day = '0' + day;
  }

  return year + '-' + month + '-' + day;
}

function isValidDate(dateValue) {
  if (typeof dateValue !== 'string' || dateValue.length !== 10) {
    return false;
  }

  const parts = dateValue.split('-');

  if (parts.length !== 3) {
    return false;
  }

  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);

  const date = new Date(year, month - 1, day);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return false;
  }

  return true;
}

async function showDashboard(res, userId, error, selectedMonth) {
  if (!selectedMonth) {
    selectedMonth = getCurrentMonth();
  }

  const monthParts = selectedMonth.split('-');
  const year = Number(monthParts[0]);
  const month = Number(monthParts[1]);

  if (
    monthParts.length !== 2 ||
    year < 1 ||
    month < 1 ||
    month > 12
  ) {
    selectedMonth = getCurrentMonth();
  }

  const startDate = selectedMonth + '-01';

  const [incomeResult, userResult, expenseResult, categoryResult] = await Promise.all([
    pool.query(
      `SELECT id, description, amount
       FROM income_entries
       WHERE user_id = $1
       AND created_at >= $2::date
       AND created_at < ($2::date + INTERVAL '1 month')
       ORDER BY created_at DESC`,
      [userId, startDate]
    ),

    pool.query(
      'SELECT expected_income FROM users WHERE id = $1',
      [userId]
    ),

    pool.query(
      `SELECT id, description, amount, category
       FROM expenses
       WHERE user_id = $1
       AND created_at >= $2::date
       AND created_at < ($2::date + INTERVAL '1 month')
       ORDER BY created_at DESC`,
      [userId, startDate]
    ),

    pool.query(
      `SELECT category, SUM(amount) AS total
       FROM expenses
       WHERE user_id = $1
       AND created_at >= $2::date
       AND created_at < ($2::date + INTERVAL '1 month')
       GROUP BY category
       ORDER BY total DESC`,
      [userId, startDate]
    )
  ]);

  const incomeEntries = incomeResult.rows.map(entry => ({
    ...entry,
    amount: Number(entry.amount)
  }));

  const expenseEntries = expenseResult.rows.map(entry => ({
    ...entry,
    amount: Number(entry.amount)
  }));

  const categoryTotals = categoryResult.rows.map(function (row) {
    return {
      category: row.category,
      total: Number(row.total)
    };
  });

  const totalIncome = sumIncome(incomeEntries);
  const totalExpenses = sumIncome(expenseEntries);

  res.render('home', {
    incomeEntries,
    expenseEntries,
    categoryTotals,
    totalIncome,
    totalExpenses,
    expectedIncome: Number(userResult.rows[0].expected_income),
    selectedMonth,
    error
  });
}

// Dashboard
app.get('/', requireLogin, async (req, res) => {
  await showDashboard(res, req.userId, null, req.query.month);
});

// Signup
app.get('/signup', (req, res) => {
  res.render('signup', {error: null, name: '', email: ''});
});

app.post('/signup', async (req, res, next) => {
  const {name, email, password, valid} = validateSignup(req.body);

  if (!valid) {
    res.status(400).render('signup', {
      error: 'Enter your name, a valid email, and a password of 8 to 128 characters.',
      name,
      email
    });
    return;
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = crypto.scryptSync(password, salt, 64).toString('hex');

  const result = await pool.query(
    `INSERT INTO users (name, email, password_hash, password_salt)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (email) DO NOTHING
     RETURNING id, name, email`,
    [name, email, passwordHash, salt]
  );

  if (!result.rows.length) {
    res.status(409).render('signup', {
      error: 'An account with that email already exists.',
      name,
      email
    });
    return;
  }

  startSession(req, result.rows[0], res, next);
});

// Signin
app.get('/signin', (req, res) => {
  res.render('signin', {error: null, email: ''});
});

app.post('/signin', async (req, res, next) => {
  let email = '';
  let password = '';

  if (typeof req.body.email === 'string') {
    email = req.body.email.trim().toLowerCase();
  }

  if (typeof req.body.password === 'string') {
    password = req.body.password;
  }

  const result = await pool.query(
    'SELECT id, name, email, password_hash, password_salt FROM users WHERE email = $1',
    [email]
  );

  const user = result.rows[0];

  if (!user || !password || !passwordMatches(password, user)) {
    res.status(401).render('signin', {
      error: 'Email or password is incorrect.',
      email
    });
    return;
  }

  startSession(req, user, res, next);
});

// Profile
app.get('/profile', requireLogin, async (req, res) => {
  const result = await pool.query(
    'SELECT id, name, email FROM users WHERE id = $1',
    [req.userId]
  );

  if (!result.rows.length) {
    res.redirect('/signin');
    return;
  }

  res.render('profile', {user: result.rows[0]});
});

// Add income
app.post('/income', requireLogin, async (req, res) => {
  const income = validateIncome(req.body);
  const date = req.body.date;

  if (!income || !isValidDate(date)) {
    res.status(400);
    await showDashboard(res, req.userId, 'Enter a valid description, amount, and date.');
    return;
  }

  const {description, amount} = income;

  await pool.query(
    `INSERT INTO income_entries (user_id, description, amount, created_at)
     VALUES ($1, $2, $3, $4)`,
    [req.userId, description, amount, date]
  );

  res.redirect('/');
});

// Delete income
app.post('/income/:id/delete', requireLogin, async (req, res) => {
  if (!validEntryId(req.params.id)) {
    res.status(400).send('Invalid income entry ID.');
    return;
  }

  const result = await pool.query(
    'DELETE FROM income_entries WHERE id = $1 AND user_id = $2 RETURNING id',
    [req.params.id, req.userId]
  );

  if (!result.rows.length) {
    res.status(404).send('Income entry not found.');
    return;
  }

  res.redirect('/');
});

// Add expense
app.post('/expenses', requireLogin, async (req, res) => {
  const expense = validateIncome(req.body);
  const category = req.body.category;

  if (!expense || !expenseCategories.includes(category)) {
    res.status(400);
    await showDashboard(res, req.userId, 'Enter a valid description, amount, and category.');
    return;
  }

  const {description, amount} = expense;

  await pool.query(
    `INSERT INTO expenses (user_id, description, amount, category)
     VALUES ($1, $2, $3, $4)`,
    [req.userId, description, amount, category]
  );

  res.redirect('/');
});

// Delete expense
app.post('/expenses/:id/delete', requireLogin, async (req, res) => {
  if (!validEntryId(req.params.id)) {
    res.status(400).send('Invalid expense ID.');
    return;
  }

  const result = await pool.query(
    'DELETE FROM expenses WHERE id = $1 AND user_id = $2 RETURNING id',
    [req.params.id, req.userId]
  );

  if (!result.rows.length) {
    res.status(404).send('Expense not found.');
    return;
  }

  res.redirect('/');
});

// Income prediction
app.post('/prediction', requireLogin, async (req, res) => {
  const amount = parseMoney(req.body?.expectedIncome, {allowZero: true});

  if (amount === null) {
    res.status(400);
    await showDashboard(res, req.userId, 'Enter a valid expected income amount.');
    return;
  }

  await pool.query(
    'UPDATE users SET expected_income = $1 WHERE id = $2',
    [amount, req.userId]
  );

  res.redirect('/');
});

// Signout
app.post('/signout', requireLogin, (req, res, next) => {
  req.session.destroy(error => {
    if (error) return next(error);
    res.redirect('/signin');
  });
});

// 404
app.use((req, res) => {
  res.status(404).render('404');
});

// Error handling
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  console.error('Request failed:', error.message);

  const status = error.status >= 400 && error.status < 500
    ? error.status
    : 500;

  res.status(status).send(
    status === 500
      ? 'Something went wrong. Please try again.'
      : 'Invalid request.'
  );
});

// Create database tables and start server
async function start() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name VARCHAR(80) NOT NULL,
      email VARCHAR(254) UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      expected_income NUMERIC(12, 2) NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS income_entries (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      description VARCHAR(100) NOT NULL,
      amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      description VARCHAR(100) NOT NULL,
      amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
      category VARCHAR(40) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  app.listen(PORT, () => {
    console.log(`Budget app is running at http://localhost:${PORT}`);
  });
}

start().catch(error => {
  console.error('Could not start the budget app:', error.message);
  process.exitCode = 1;
});

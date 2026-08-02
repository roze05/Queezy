const express = require('express');
const session = require('express-session');
const bcrypt = require('bcrypt');
const speakeasy = require('speakeasy');
const qrcode = require('qrcode');
const path = require('path');
const db = require('./db');

const app = express();
const PORT = 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  secret: 'secure-super-secret-key', // In prod, use environment variable
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, httpOnly: true } // Set secure: true if using HTTPS
}));

// Register Endpoint
app.post('/api/register', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Username and password required' });

  try {
    const saltRounds = 10;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    db.run('INSERT INTO users (username, password_hash) VALUES (?, ?)', [username, passwordHash], function (err) {
      if (err) {
        if (err.message.includes('UNIQUE')) {
          return res.status(400).json({ error: 'Username already exists' });
        }
        return res.status(500).json({ error: 'Database error' });
      }
      res.json({ message: 'User registered successfully' });
    });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Login Endpoint
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Username and password required' });

  db.get('SELECT * FROM users WHERE username = ?', [username], async (err, user) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) return res.status(401).json({ error: 'Invalid credentials' });

    if (user.twofa_enabled) {
      // Temporarily store user ID to verify 2FA in next step
      req.session.tempUserId = user.id;
      return res.json({ requires2FA: true });
    }

    req.session.userId = user.id;
    req.session.username = user.username;
    res.json({ message: 'Login successful' });
  });
});

// 2FA Setup
app.post('/api/2fa/setup', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Unauthorized' });

  const secret = speakeasy.generateSecret({ name: `SecureLoginApp (${req.session.username})` });
  
  db.run('UPDATE users SET twofa_secret = ? WHERE id = ?', [secret.base32, req.session.userId], (err) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    
    qrcode.toDataURL(secret.otpauth_url, (err, data_url) => {
      if (err) return res.status(500).json({ error: 'QR Code generation error' });
      res.json({ secret: secret.base32, qrCode: data_url });
    });
  });
});

// 2FA Enable/Verify Initial Setup
app.post('/api/2fa/enable', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Unauthorized' });
  const { token } = req.body;

  db.get('SELECT twofa_secret FROM users WHERE id = ?', [req.session.userId], (err, user) => {
    if (err || !user) return res.status(500).json({ error: 'Error retrieving user' });

    const verified = speakeasy.totp.verify({
      secret: user.twofa_secret,
      encoding: 'base32',
      token: token
    });

    if (verified) {
      db.run('UPDATE users SET twofa_enabled = 1 WHERE id = ?', [req.session.userId]);
      res.json({ message: '2FA enabled successfully' });
    } else {
      res.status(400).json({ error: 'Invalid token' });
    }
  });
});

// 2FA Login Verify
app.post('/api/2fa/verify-login', (req, res) => {
  if (!req.session.tempUserId) return res.status(401).json({ error: 'Session expired, login again' });
  const { token } = req.body;

  db.get('SELECT * FROM users WHERE id = ?', [req.session.tempUserId], (err, user) => {
    if (err || !user) return res.status(500).json({ error: 'Error retrieving user' });

    const verified = speakeasy.totp.verify({
      secret: user.twofa_secret,
      encoding: 'base32',
      token: token
    });

    if (verified) {
      req.session.userId = user.id;
      req.session.username = user.username;
      delete req.session.tempUserId;
      res.json({ message: 'Login successful' });
    } else {
      res.status(400).json({ error: 'Invalid token' });
    }
  });
});

// Session Check
app.get('/api/session', (req, res) => {
  if (req.session.userId) {
    res.json({ loggedIn: true, username: req.session.username });
  } else {
    res.json({ loggedIn: false });
  }
});

// Logout
app.post('/api/logout', (req, res) => {
  req.session.destroy();
  res.json({ message: 'Logged out' });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { sign, requireAuth } = require('../middleware/auth');
const { menuFor } = require('../menu');

const router = express.Router();

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(String(email).trim().toLowerCase());
  // Same message for unknown email and wrong password, so nobody can guess which emails exist.
  if (!user || !bcrypt.compareSync(String(password), user.password_hash)) {
    return res.status(401).json({ error: 'Incorrect email or password.' });
  }

  res.json({
    token: sign(user),
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
    redirect: '/dashboard.html',
  });
});

// Who am I, and which screens may I open?
router.get('/me', requireAuth(), (req, res) => {
  res.json({
    user: { id: req.user.id, name: req.user.name, role: req.user.role },
    menu: menuFor(req.user.role),
  });
});

module.exports = router;

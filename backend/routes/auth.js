const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { SECRET } = require('../middleware/auth');

const router = express.Router();

// POST /api/auth/signup
router.post('/signup', async (req, res) => {
  const { fullName, email, password, role, location, phone } = req.body;

  if (!fullName || !email || !password || !role) {
    return res.status(400).json({ error: 'Full name, email, password, and role are required.' });
  }
  if (!['farmer', 'vendor'].includes(role)) {
    return res.status(400).json({ error: 'Role must be either "farmer" or "vendor".' });
  }

  const existing = db.get('users').find({ email: email.toLowerCase() }).value();
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = {
    id: uuidv4(),
    fullName,
    email: email.toLowerCase(),
    passwordHash,
    role,
    location: location || '',
    phone: phone || '',
    rating: 5.0,
    createdAt: new Date().toISOString()
  };

  db.get('users').push(user).write();

  const token = jwt.sign({ id: user.id, role: user.role, fullName: user.fullName }, SECRET, { expiresIn: '7d' });
  const { passwordHash: _, ...safeUser } = user;
  res.status(201).json({ token, user: safeUser });
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const user = db.get('users').find({ email: email.toLowerCase() }).value();
  if (!user) {
    return res.status(401).json({ error: 'No account found with that email.' });
  }

  const match = await bcrypt.compare(password, user.passwordHash);
  if (!match) {
    return res.status(401).json({ error: 'Incorrect password.' });
  }

  const token = jwt.sign({ id: user.id, role: user.role, fullName: user.fullName }, SECRET, { expiresIn: '7d' });
  const { passwordHash: _, ...safeUser } = user;
  res.json({ token, user: safeUser });
});

module.exports = router;

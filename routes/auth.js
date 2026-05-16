const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const { isGuest, isAuthenticated } = require('../middleware/auth');

// GET /auth/login
router.get('/login', isGuest, (req, res) => {
  res.render('auth/login', { title: 'Login - HomeChat', errors: [], formData: {} });
});

// POST /auth/login
router.post('/login', isGuest, [
  body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
  body('password').notEmpty().withMessage('Password is required')
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.render('auth/login', { title: 'Login - HomeChat', errors: errors.array(), formData: req.body });
  }
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user || !(await user.comparePassword(password))) {
      return res.render('auth/login', { title: 'Login - HomeChat', errors: [{ msg: 'Invalid email or password' }], formData: req.body });
    }
    req.session.userId = user._id.toString();
    await User.findByIdAndUpdate(user._id, { status: 'online' });
    const returnTo = req.session.returnTo || '/chat';
    delete req.session.returnTo;
    res.redirect(returnTo);
  } catch (err) {
    console.error(err);
    res.render('auth/login', { title: 'Login - HomeChat', errors: [{ msg: 'Server error. Try again.' }], formData: req.body });
  }
});

// GET /auth/register
router.get('/register', isGuest, (req, res) => {
  res.render('auth/register', { title: 'Register - HomeChat', errors: [], formData: {} });
});

// POST /auth/register
router.post('/register', isGuest, [
  body('username').trim().isLength({ min: 3, max: 20 }).withMessage('Username must be 3-20 characters').matches(/^[a-zA-Z0-9_]+$/).withMessage('Username can only contain letters, numbers, underscores'),
  body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('confirmPassword').custom((val, { req }) => val === req.body.password).withMessage('Passwords do not match')
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.render('auth/register', { title: 'Register - HomeChat', errors: errors.array(), formData: req.body });
  }
  try {
    const { username, email, password } = req.body;
    const existingUser = await User.findOne({ $or: [{ email }, { username }] });
    if (existingUser) {
      const msg = existingUser.email === email ? 'Email already registered' : 'Username already taken';
      return res.render('auth/register', { title: 'Register - HomeChat', errors: [{ msg }], formData: req.body });
    }
    const user = await User.create({ username, email, password, status: 'online' });
    req.session.userId = user._id.toString();
    res.redirect('/chat');
  } catch (err) {
    console.error(err);
    res.render('auth/register', { title: 'Register - HomeChat', errors: [{ msg: 'Server error. Try again.' }], formData: req.body });
  }
});

// POST /auth/logout
router.post('/logout', isAuthenticated, async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.session.userId, { status: 'offline', lastSeen: new Date() });
    req.session.destroy(() => {
      res.clearCookie('connect.sid');
      res.redirect('/auth/login');
    });
  } catch (err) {
    res.redirect('/chat');
  }
});

module.exports = router;

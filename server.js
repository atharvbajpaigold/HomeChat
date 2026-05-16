require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const morgan = require('morgan');
const methodOverride = require('method-override');
const path = require('path');

const connectDB = require('./config/db');
const setLocals = require('./middleware/locals');
const authRoutes = require('./routes/auth');
const chatRoutes = require('./routes/chat');
const socketHandler = require('./socket/index');
const { getAvatarColor, formatTime, formatTimeShort, formatDate } = require('./config/helpers');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
  pingTimeout: 60000
});

// Connect DB
connectDB();

// Session store
const sessionMiddleware = session({
  secret: process.env.SESSION_SECRET || 'homechat_secret_dev',
  resave: false,
  saveUninitialized: false,
  store: MongoStore.create({
    mongoUrl: process.env.MONGODB_URI,
    touchAfter: 24 * 3600
  }),
  cookie: {
    maxAge: 7 * 24 * 60 * 60 * 1000,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax'
  }
});

// Share session with socket.io
io.engine.use(sessionMiddleware);

// View engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Middleware
app.use(morgan('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(methodOverride('_method'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(sessionMiddleware);
app.use(setLocals);
app.locals.getAvatarColor = getAvatarColor;
app.locals.formatTime = formatTime;
app.locals.formatTimeShort = formatTimeShort;
app.locals.formatDate = formatDate;

// Routes
app.get('/', (req, res) => res.redirect(req.session?.userId ? '/chat' : '/auth/login'));
app.use('/auth', authRoutes);
app.use('/chat', chatRoutes);

// 404
app.use((req, res) => {
  res.status(404).render('404', { title: '404 - HomeChat' });
});

// Error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).render('500', { title: 'Error - HomeChat' });
});

// Socket.io
socketHandler(io);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`HomeChat running on http://localhost:${PORT}`));

module.exports = app;

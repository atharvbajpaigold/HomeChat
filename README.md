# 🏠 HomeChat [By Atharv]

A full-featured real-time chat application built with Node.js, Express, EJS, Socket.io, and MongoDB.

## ✨ Features

- **Auth** — Register/Login with session-based authentication
- **Direct Messages** — 1:1 private chats
- **Group Chats** — WhatsApp-style group rooms with admin controls
- **Real-time Messaging** — WebSockets via Socket.io
- **Typing Indicators** — See when others are typing
- **Read Receipts** — Know when messages are read
- **Message Reactions** — React with emoji
- **Edit & Delete** — Edit or delete your own messages
- **Reply to Message** — Quote-reply like WhatsApp
- **Online Presence** — Live online/offline status
- **Invite Members** — Admins can invite users to groups
- **User Profiles** — Bio and avatar
- **Unread Counts** — Badge counts per room
- **Mobile Responsive** — Works on all screen sizes

## 🚀 Quick Start (Local)

### 1. Prerequisites
- Node.js 18+
- MongoDB Atlas account (free at [mongodb.com/atlas](https://mongodb.com/atlas))

### 2. Install dependencies
```bash
npm install
```

### 3. Configure environment
```bash
cp .env.example .env
```
Edit `.env` with your values:
```
PORT=3000
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/homechat
SESSION_SECRET=some_long_random_secret_string_here
NODE_ENV=development
```

### 4. Run
```bash
# Development (auto-restart)
npm run dev

# Production
npm start
```

Open [http://localhost:3000](http://localhost:3000)

---

## ☁️ Deploy to Vercel

### Step 1 — Get MongoDB Atlas URI
1. Go to [mongodb.com/atlas](https://mongodb.com/atlas) → Create free cluster
2. Database Access → Add user with password
3. Network Access → Allow `0.0.0.0/0`
4. Connect → Drivers → Copy connection string
5. Replace `<password>` with your password

### Step 2 — Push to GitHub
```bash
git init
git add .
git commit -m "Initial commit - HomeChat"
git remote add origin https://github.com/YOUR_USERNAME/homechat.git
git push -u origin main
```

### Step 3 — Deploy on Vercel
1. Go to [vercel.com](https://vercel.com) → Import your GitHub repo
2. Add Environment Variables:
   - `MONGODB_URI` → your Atlas connection string
   - `SESSION_SECRET` → a random 32+ character string
   - `NODE_ENV` → `production`
3. Click **Deploy**

> ⚠️ **Note:** Vercel is serverless, so WebSockets work via long-polling fallback. For production with full WebSocket support, deploy to **Railway** or **Render** instead (both have free tiers).

### Step 3 (Alternative) — Deploy to Railway (Recommended for WebSockets)
1. Go to [railway.app](https://railway.app) → New Project → Deploy from GitHub
2. Add env vars (same as above)
3. Railway auto-detects Node.js and runs `npm start`

---

## 📁 Project Structure

```
homechat/
├── config/
│   ├── db.js          # MongoDB connection
│   └── helpers.js     # EJS template helpers
├── middleware/
│   ├── auth.js        # Auth guard middleware
│   └── locals.js      # Template locals
├── models/
│   ├── User.js        # User schema
│   ├── Room.js        # Room/Group schema
│   └── Message.js     # Message schema
├── routes/
│   ├── auth.js        # Login/Register/Logout
│   └── chat.js        # Chat, rooms, DMs, profile
├── socket/
│   └── index.js       # All Socket.io event handlers
├── views/
│   ├── auth/          # Login & Register pages
│   ├── chat/          # Main chat UI & profile
│   └── partials/      # Shared head partial
├── public/
│   ├── css/main.css   # All styles
│   └── js/chat.js     # Client WebSocket + UI logic
├── server.js          # App entry point
├── vercel.json        # Vercel deployment config
└── .env.example       # Environment template
```

## 🔧 Environment Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `PORT` | Server port | `3000` |
| `MONGODB_URI` | MongoDB connection string | `mongodb+srv://...` |
| `SESSION_SECRET` | Secret for session signing | `abc123longstring...` |
| `NODE_ENV` | Environment | `development` / `production` |

## 🛡️ Security Features
- Passwords hashed with bcrypt (cost factor 12)
- Session-based auth with MongoDB store
- CSRF-safe (SameSite cookies)
- Input validation with express-validator
- XSS protection via EJS auto-escaping
- HTTP-only, Secure cookies in production

---

Made with ❤️ by **Atharv**

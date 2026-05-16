const express = require('express');
const router = express.Router();
const { isAuthenticated } = require('../middleware/auth');
const Room = require('../models/Room');
const Message = require('../models/Message');
const User = require('../models/User');

// GET /chat - main chat page
router.get('/', isAuthenticated, async (req, res) => {
  try {
    const userId = req.session.userId;
    const rooms = await Room.find({ 'members.user': userId })
      .populate('members.user', 'username avatar status')
      .populate('lastMessage')
      .sort({ lastActivity: -1 });
    res.render('chat/index', { title: 'HomeChat', rooms, activeRoom: null, messages: [] });
  } catch (err) {
    console.error(err);
    res.redirect('/auth/login');
  }
});

// GET /chat/room/:roomId
router.get('/room/:roomId', isAuthenticated, async (req, res) => {
  try {
    const userId = req.session.userId;
    const room = await Room.findOne({ _id: req.params.roomId, 'members.user': userId })
      .populate('members.user', 'username avatar status lastSeen')
      .populate('createdBy', 'username');
    if (!room) return res.redirect('/chat');

    const rooms = await Room.find({ 'members.user': userId })
      .populate('members.user', 'username avatar status')
      .populate('lastMessage')
      .sort({ lastActivity: -1 });

    const messages = await Message.find({ room: room._id, deleted: false })
      .populate('sender', 'username avatar')
      .populate('replyTo')
      .sort({ createdAt: -1 })
      .limit(50);

    // Mark messages as read
    await Message.updateMany(
      { room: room._id, 'readBy.user': { $ne: userId } },
      { $push: { readBy: { user: userId, readAt: new Date() } } }
    );
    // Reset unread count
    await Room.updateOne(
      { _id: room._id, 'members.user': userId },
      { $set: { 'members.$.unreadCount': 0 } }
    );

    res.render('chat/index', {
      title: `${room.name} - HomeChat`,
      rooms,
      activeRoom: room,
      messages: messages.reverse()
    });
  } catch (err) {
    console.error(err);
    res.redirect('/chat');
  }
});

// POST /chat/room/create
router.post('/room/create', isAuthenticated, async (req, res) => {
  try {
    const { name, description, memberIds, type } = req.body;
    const userId = req.session.userId;
    const members = [{ user: userId, role: 'admin' }];
    if (memberIds) {
      const ids = Array.isArray(memberIds) ? memberIds : [memberIds];
      ids.forEach(id => {
        if (id !== userId) members.push({ user: id, role: 'member' });
      });
    }
    const room = await Room.create({
      name: name.trim(),
      description: description?.trim() || '',
      type: type || 'group',
      members,
      createdBy: userId
    });
    res.redirect(`/chat/room/${room._id}`);
  } catch (err) {
    console.error(err);
    res.redirect('/chat');
  }
});

// POST /chat/room/:roomId/invite
router.post('/room/:roomId/invite', isAuthenticated, async (req, res) => {
  try {
    const { username } = req.body;
    const userId = req.session.userId;
    const room = await Room.findOne({ _id: req.params.roomId, 'members': { $elemMatch: { user: userId, role: 'admin' } } });
    if (!room) return res.status(403).json({ error: 'Not authorized' });
    const invitee = await User.findOne({ username });
    if (!invitee) return res.status(404).json({ error: 'User not found' });
    const alreadyMember = room.members.some(m => m.user.toString() === invitee._id.toString());
    if (alreadyMember) return res.status(400).json({ error: 'User already a member' });
    room.members.push({ user: invitee._id, role: 'member' });
    await room.save();
    res.json({ success: true, user: { _id: invitee._id, username: invitee.username } });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /chat/room/:roomId/leave
router.post('/room/:roomId/leave', isAuthenticated, async (req, res) => {
  try {
    const userId = req.session.userId;
    await Room.findByIdAndUpdate(req.params.roomId, {
      $pull: { members: { user: userId } }
    });
    res.redirect('/chat');
  } catch (err) {
    res.redirect('/chat');
  }
});

// GET /chat/users/search
router.get('/users/search', isAuthenticated, async (req, res) => {
  try {
    const { q } = req.query;
    if (!q || q.length < 2) return res.json([]);
    const users = await User.find({
      username: { $regex: q, $options: 'i' },
      _id: { $ne: req.session.userId }
    }).select('username avatar status').limit(10);
    res.json(users);
  } catch (err) {
    res.status(500).json([]);
  }
});

// POST /chat/dm/:userId - create or find DM
router.post('/dm/:userId', isAuthenticated, async (req, res) => {
  try {
    const myId = req.session.userId;
    const otherId = req.params.userId;
    const otherUser = await User.findById(otherId);
    if (!otherUser) return res.redirect('/chat');
    let room = await Room.findOne({
      type: 'direct',
      'members.user': { $all: [myId, otherId] },
      $expr: { $eq: [{ $size: '$members' }, 2] }
    });
    if (!room) {
      room = await Room.create({
        name: `${res.locals.currentUser.username} & ${otherUser.username}`,
        type: 'direct',
        members: [
          { user: myId, role: 'admin' },
          { user: otherId, role: 'admin' }
        ],
        createdBy: myId
      });
    }
    res.redirect(`/chat/room/${room._id}`);
  } catch (err) {
    res.redirect('/chat');
  }
});

// GET /chat/profile
router.get('/profile', isAuthenticated, async (req, res) => {
  try {
    const user = await User.findById(req.session.userId).select('-password');
    res.render('chat/profile', { title: 'Profile - HomeChat', user });
  } catch (err) {
    res.redirect('/chat');
  }
});

// POST /chat/profile/update
router.post('/profile/update', isAuthenticated, async (req, res) => {
  try {
    const { bio } = req.body;
    await User.findByIdAndUpdate(req.session.userId, { bio: bio?.trim() || '' });
    res.redirect('/chat/profile');
  } catch (err) {
    res.redirect('/chat/profile');
  }
});

module.exports = router;

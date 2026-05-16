const Message = require('../models/Message');
const Room = require('../models/Room');
const User = require('../models/User');

const onlineUsers = new Map(); // userId -> { socketId, username, avatar }

module.exports = (io) => {
  // Auth middleware for socket
  io.use(async (socket, next) => {
    const session = socket.request.session;
    if (!session || !session.userId) {
      return next(new Error('Authentication required'));
    }
    socket.userId = session.userId;
    next();
  });

  io.on('connection', async (socket) => {
    const userId = socket.userId;
    console.log(`User connected: ${userId} (${socket.id})`);

    try {
      const user = await User.findByIdAndUpdate(
        userId,
        { status: 'online', socketId: socket.id, lastSeen: new Date() },
        { new: true }
      ).select('username avatar');

      if (user) {
        onlineUsers.set(userId, { socketId: socket.id, username: user.username, avatar: user.avatar });
        // Join all user's rooms
        const rooms = await Room.find({ 'members.user': userId });
        rooms.forEach(room => socket.join(room._id.toString()));
        // Broadcast online status
        io.emit('user:status', { userId, status: 'online', username: user.username });
      }
    } catch (err) {
      console.error('Connection setup error:', err);
    }

    // --- Send Message ---
    socket.on('message:send', async (data) => {
      try {
        const { roomId, content, type = 'text', replyTo = null } = data;
        if (!content?.trim() && type === 'text') return;

        // Verify user is in room
        const room = await Room.findOne({ _id: roomId, 'members.user': userId });
        if (!room) return socket.emit('error', { msg: 'Not authorized' });

        const message = await Message.create({
          room: roomId,
          sender: userId,
          content: content.trim(),
          type,
          replyTo: replyTo || null
        });

        const populated = await Message.findById(message._id)
          .populate('sender', 'username avatar')
          .populate('replyTo');

        // Update room last activity & unread counts
        const memberIds = room.members.map(m => m.user.toString());
        await Room.updateOne(
          { _id: roomId },
          {
            lastMessage: message._id,
            lastActivity: new Date(),
            $inc: { 'members.$[notSender].unreadCount': 1 }
          },
          { arrayFilters: [{ 'notSender.user': { $ne: userId } }] }
        );

        io.to(roomId).emit('message:new', {
          message: populated,
          roomId
        });

        // Notify offline members
        memberIds.forEach(mid => {
          if (mid !== userId && !onlineUsers.has(mid)) {
            // Could send push notification here
          }
        });
      } catch (err) {
        console.error('message:send error:', err);
        socket.emit('error', { msg: 'Failed to send message' });
      }
    });

    // --- Typing ---
    socket.on('typing:start', async (data) => {
      const { roomId } = data;
      const user = onlineUsers.get(userId);
      if (user) socket.to(roomId).emit('typing:start', { userId, username: user.username, roomId });
    });

    socket.on('typing:stop', (data) => {
      const { roomId } = data;
      socket.to(roomId).emit('typing:stop', { userId, roomId });
    });

    // --- Message Reactions ---
    socket.on('message:react', async (data) => {
      try {
        const { messageId, emoji } = data;
        const message = await Message.findById(messageId);
        if (!message) return;

        const reactionIdx = message.reactions.findIndex(r => r.emoji === emoji);
        if (reactionIdx === -1) {
          message.reactions.push({ emoji, users: [userId] });
        } else {
          const userIdx = message.reactions[reactionIdx].users.indexOf(userId);
          if (userIdx === -1) {
            message.reactions[reactionIdx].users.push(userId);
          } else {
            message.reactions[reactionIdx].users.splice(userIdx, 1);
            if (message.reactions[reactionIdx].users.length === 0) {
              message.reactions.splice(reactionIdx, 1);
            }
          }
        }
        await message.save();
        io.to(message.room.toString()).emit('message:reacted', {
          messageId,
          reactions: message.reactions
        });
      } catch (err) {
        console.error('react error:', err);
      }
    });

    // --- Edit Message ---
    socket.on('message:edit', async (data) => {
      try {
        const { messageId, content } = data;
        const message = await Message.findOne({ _id: messageId, sender: userId });
        if (!message) return;
        message.content = content.trim();
        message.edited = true;
        await message.save();
        io.to(message.room.toString()).emit('message:edited', { messageId, content: message.content });
      } catch (err) {
        console.error('edit error:', err);
      }
    });

    // --- Delete Message ---
    socket.on('message:delete', async (data) => {
      try {
        const { messageId } = data;
        const message = await Message.findOne({ _id: messageId, sender: userId });
        if (!message) return;
        message.deleted = true;
        message.content = 'This message was deleted';
        await message.save();
        io.to(message.room.toString()).emit('message:deleted', { messageId });
      } catch (err) {
        console.error('delete error:', err);
      }
    });

    // --- Read receipts ---
    socket.on('room:read', async (data) => {
      try {
        const { roomId } = data;
        await Message.updateMany(
          { room: roomId, 'readBy.user': { $ne: userId } },
          { $push: { readBy: { user: userId } } }
        );
        await Room.updateOne(
          { _id: roomId, 'members.user': userId },
          { $set: { 'members.$.unreadCount': 0 } }
        );
        socket.to(roomId).emit('room:read', { userId, roomId });
      } catch (err) {
        console.error('read error:', err);
      }
    });

    // --- Join Room ---
    socket.on('room:join', (roomId) => {
      socket.join(roomId);
    });

    // --- Disconnect ---
    socket.on('disconnect', async () => {
      console.log(`User disconnected: ${userId}`);
      onlineUsers.delete(userId);
      try {
        await User.findByIdAndUpdate(userId, { status: 'offline', lastSeen: new Date(), socketId: '' });
        io.emit('user:status', { userId, status: 'offline' });
      } catch (err) {
        console.error('Disconnect error:', err);
      }
    });
  });
};

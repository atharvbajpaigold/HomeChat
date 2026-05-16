/* ====== HomeChat Client JS ====== */
(function () {
  'use strict';

  const ROOM_ID = window.ROOM_ID;
  const ME = window.CURRENT_USER_ID;
  const MY_NAME = window.CURRENT_USERNAME;

  // ====== Socket ======
  const socket = io({ transports: ['websocket', 'polling'] });
  socket.on('connect', () => {
    console.log('Socket connected:', socket.id);
    if (ROOM_ID) socket.emit('room:join', ROOM_ID);
  });
  socket.on('connect_error', (err) => console.error('Socket error:', err.message));

  // ====== DOM refs ======
  const msgInput = document.getElementById('msgInput');
  const sendBtn = document.getElementById('sendBtn');
  const messagesArea = document.getElementById('messagesArea');
  const typingIndicator = document.getElementById('typingIndicator');
  const typingText = document.getElementById('typingText');
  const replyBar = document.getElementById('replyBar');
  const replyPreviewText = document.getElementById('replyPreviewText');
  const cancelReply = document.getElementById('cancelReply');
  const editBar = document.getElementById('editBar');
  const cancelEdit = document.getElementById('cancelEdit');
  const emojiToggle = document.getElementById('emojiToggle');
  const emojiPicker = document.getElementById('emojiPicker');
  const newChatBtn = document.getElementById('newChatBtn');
  const welcomeNewChat = document.getElementById('welcomeNewChat');
  const newChatModal = document.getElementById('newChatModal');
  const groupInfoBtn = document.getElementById('groupInfoBtn');
  const groupInfoModal = document.getElementById('groupInfoModal');
  const emojiReactionPicker = document.getElementById('emojiReactionPicker');
  const mobileBack = document.getElementById('mobileBack');
  const sidebar = document.getElementById('sidebar');
  const roomList = document.getElementById('roomList');

  let replyToId = null;
  let editMsgId = null;
  let typingTimer = null;
  let isTyping = false;
  const typingUsers = new Map();
  const selectedGroupMembers = [];

  // ====== Scroll to bottom ======
  function scrollToBottom(smooth = true) {
    if (!messagesArea) return;
    messagesArea.scrollTo({ top: messagesArea.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  }
  scrollToBottom(false);

  // ====== Auto-resize textarea ======
  if (msgInput) {
    msgInput.addEventListener('input', function () {
      this.style.height = 'auto';
      this.style.height = Math.min(this.scrollHeight, 120) + 'px';
    });
  }

  // ====== Send message ======
  function sendMessage() {
    if (!msgInput || !ROOM_ID) return;
    const content = msgInput.value.trim();
    if (!content) return;

    if (editMsgId) {
      socket.emit('message:edit', { messageId: editMsgId, content });
      cancelEditMode();
    } else {
      socket.emit('message:send', { roomId: ROOM_ID, content, type: 'text', replyTo: replyToId });
      if (replyToId) cancelReplyMode();
    }
    msgInput.value = '';
    msgInput.style.height = 'auto';
    stopTyping();
  }

  if (sendBtn) sendBtn.addEventListener('click', sendMessage);
  if (msgInput) {
    msgInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
    });
  }

  // ====== Typing ======
  function startTyping() {
    if (!ROOM_ID || isTyping) return;
    isTyping = true;
    socket.emit('typing:start', { roomId: ROOM_ID });
  }
  function stopTyping() {
    if (!ROOM_ID || !isTyping) return;
    isTyping = false;
    socket.emit('typing:stop', { roomId: ROOM_ID });
  }
  if (msgInput) {
    msgInput.addEventListener('input', () => {
      startTyping();
      clearTimeout(typingTimer);
      typingTimer = setTimeout(stopTyping, 2000);
    });
  }

  // ====== Incoming message ======
  socket.on('message:new', ({ message, roomId }) => {
    if (roomId !== ROOM_ID) {
      // Update unread in sidebar
      updateRoomPreview(roomId, message);
      return;
    }
    appendMessage(message);
    scrollToBottom();
    socket.emit('room:read', { roomId: ROOM_ID });
    // Remove typing for this user
    if (message.sender && message.sender._id) {
      typingUsers.delete(message.sender._id);
      updateTypingDisplay();
    }
  });

  function appendMessage(msg) {
    if (!messagesArea) return;
    const isMe = msg.sender && msg.sender._id === ME;
    const isGroup = document.querySelector('.avatar.group-avatar.sm') !== null;

    const wrapper = document.createElement('div');
    wrapper.className = `message-wrapper ${isMe ? 'me' : 'them'}`;
    wrapper.dataset.msgId = msg._id;

    let avatarHtml = '';
    if (!isMe && isGroup && msg.sender) {
      avatarHtml = `<div class="avatar xs" style="background:${getAvatarColor(msg.sender.username)}">${msg.sender.username[0].toUpperCase()}</div>`;
    }

    let senderHtml = (!isMe && isGroup && msg.sender) ? `<span class="msg-sender-name">${escHtml(msg.sender.username)}</span>` : '';
    let replyHtml = msg.replyTo ? `<div class="reply-preview"><span>Replying to: ${escHtml(msg.replyTo.content?.substring(0, 50) || '')}...</span></div>` : '';

    wrapper.innerHTML = `
      ${avatarHtml}
      <div class="message-bubble">
        ${senderHtml}
        ${replyHtml}
        <p class="msg-content">${escHtml(msg.content)}</p>
        <div class="msg-meta">
          <span class="msg-time">${formatTimeShort(msg.createdAt)}</span>
          ${isMe ? '<span class="msg-ticks">✓✓</span>' : ''}
        </div>
      </div>
      <div class="msg-actions">
        <button class="msg-action-btn emoji-react-btn" data-msg-id="${msg._id}">😊</button>
        <button class="msg-action-btn reply-btn" data-msg-id="${msg._id}" data-content="${escAttr(msg.content?.substring(0, 80))}">↩</button>
        ${isMe ? `
          <button class="msg-action-btn edit-btn" data-msg-id="${msg._id}" data-content="${escAttr(msg.content)}">✏</button>
          <button class="msg-action-btn delete-btn" data-msg-id="${msg._id}">🗑</button>
        ` : ''}
      </div>
    `;
    messagesArea.appendChild(wrapper);
    attachMsgActions(wrapper);
  }

  // ====== Typing display ======
  socket.on('typing:start', ({ userId, username, roomId }) => {
    if (roomId !== ROOM_ID || userId === ME) return;
    typingUsers.set(userId, username);
    updateTypingDisplay();
  });
  socket.on('typing:stop', ({ userId, roomId }) => {
    if (roomId !== ROOM_ID) return;
    typingUsers.delete(userId);
    updateTypingDisplay();
  });
  function updateTypingDisplay() {
    if (!typingIndicator) return;
    if (typingUsers.size === 0) { typingIndicator.style.display = 'none'; return; }
    const names = Array.from(typingUsers.values());
    typingText.textContent = names.length === 1 ? `${names[0]} is typing` : `${names.slice(0, 2).join(', ')} are typing`;
    typingIndicator.style.display = 'flex';
  }

  // ====== User status ======
  socket.on('user:status', ({ userId, status }) => {
    document.querySelectorAll(`.status-dot`).forEach(dot => {
      if (dot.closest('.room-item')?.dataset?.userId === userId) {
        dot.className = `status-dot status-${status}`;
      }
    });
    const headerStatus = document.getElementById('headerStatus');
    if (headerStatus && document.querySelector(`[data-user-id="${userId}"]`)) {
      headerStatus.textContent = status === 'online' ? '● Online' : 'Last seen recently';
    }
  });

  // ====== Edit message ======
  socket.on('message:edited', ({ messageId, content }) => {
    const wrapper = document.querySelector(`[data-msg-id="${messageId}"]`);
    if (!wrapper) return;
    const p = wrapper.querySelector('.msg-content');
    if (p) p.textContent = content;
    const meta = wrapper.querySelector('.msg-meta');
    if (meta && !meta.querySelector('.msg-edited')) {
      meta.insertAdjacentHTML('beforeend', '<span class="msg-edited">edited</span>');
    }
  });

  // ====== Delete message ======
  socket.on('message:deleted', ({ messageId }) => {
    const wrapper = document.querySelector(`[data-msg-id="${messageId}"]`);
    if (!wrapper) return;
    const bubble = wrapper.querySelector('.message-bubble');
    if (bubble) { bubble.classList.add('deleted'); bubble.querySelector('.msg-content').textContent = '🚫 This message was deleted'; }
    const actions = wrapper.querySelector('.msg-actions');
    if (actions) actions.remove();
  });

  // ====== Reactions ======
  socket.on('message:reacted', ({ messageId, reactions }) => {
    const wrapper = document.querySelector(`[data-msg-id="${messageId}"]`);
    if (!wrapper) return;
    let reactionsDiv = wrapper.querySelector('.msg-reactions');
    if (!reactionsDiv) {
      reactionsDiv = document.createElement('div');
      reactionsDiv.className = 'msg-reactions';
      wrapper.querySelector('.message-bubble').appendChild(reactionsDiv);
    }
    reactionsDiv.innerHTML = reactions.map(r =>
      `<span class="reaction" data-msg-id="${messageId}" data-emoji="${r.emoji}">${r.emoji} ${r.users.length}</span>`
    ).join('');
    reactionsDiv.querySelectorAll('.reaction').forEach(r => {
      r.addEventListener('click', () => socket.emit('message:react', { messageId: r.dataset.msgId, emoji: r.dataset.emoji }));
    });
  });

  // ====== Message action attachment ======
  function attachMsgActions(wrapper) {
    const replyBtn = wrapper.querySelector('.reply-btn');
    const editBtn = wrapper.querySelector('.edit-btn');
    const deleteBtn = wrapper.querySelector('.delete-btn');
    const emojiReactBtn = wrapper.querySelector('.emoji-react-btn');
    if (replyBtn) replyBtn.addEventListener('click', () => setReplyMode(replyBtn.dataset.msgId, replyBtn.dataset.content));
    if (editBtn) editBtn.addEventListener('click', () => setEditMode(editBtn.dataset.msgId, editBtn.dataset.content));
    if (deleteBtn) deleteBtn.addEventListener('click', () => { if (confirm('Delete this message?')) socket.emit('message:delete', { messageId: deleteBtn.dataset.msgId }); });
    if (emojiReactBtn) emojiReactBtn.addEventListener('click', (e) => showEmojiReactionPicker(e, emojiReactBtn.dataset.msgId));
  }

  // Attach actions to existing messages
  document.querySelectorAll('.message-wrapper').forEach(attachMsgActions);
  document.querySelectorAll('.reaction').forEach(r => {
    r.addEventListener('click', () => socket.emit('message:react', { messageId: r.dataset.msgId, emoji: r.dataset.emoji }));
  });

  // ====== Reply mode ======
  function setReplyMode(msgId, content) {
    replyToId = msgId;
    if (replyPreviewText) replyPreviewText.textContent = content;
    if (replyBar) replyBar.style.display = 'flex';
    if (msgInput) msgInput.focus();
  }
  function cancelReplyMode() {
    replyToId = null;
    if (replyBar) replyBar.style.display = 'none';
  }
  if (cancelReply) cancelReply.addEventListener('click', cancelReplyMode);

  // ====== Edit mode ======
  function setEditMode(msgId, content) {
    editMsgId = msgId;
    if (msgInput) { msgInput.value = content; msgInput.focus(); }
    if (editBar) editBar.style.display = 'flex';
  }
  function cancelEditMode() {
    editMsgId = null;
    if (msgInput) msgInput.value = '';
    if (editBar) editBar.style.display = 'none';
  }
  if (cancelEdit) cancelEdit.addEventListener('click', cancelEditMode);

  // ====== Emoji picker ======
  if (emojiToggle) emojiToggle.addEventListener('click', (e) => { e.stopPropagation(); emojiPicker.style.display = emojiPicker.style.display === 'none' ? 'flex' : 'none'; });
  if (emojiPicker) {
    emojiPicker.querySelectorAll('.emoji-opt').forEach(opt => {
      opt.addEventListener('click', () => { if (msgInput) { msgInput.value += opt.dataset.emoji; msgInput.focus(); } emojiPicker.style.display = 'none'; });
    });
  }

  // ====== Emoji reaction picker ======
  let reactingMsgId = null;
  function showEmojiReactionPicker(e, msgId) {
    e.stopPropagation();
    reactingMsgId = msgId;
    const rect = e.target.getBoundingClientRect();
    emojiReactionPicker.style.top = (rect.top - 60) + 'px';
    emojiReactionPicker.style.left = rect.left + 'px';
    emojiReactionPicker.style.display = 'flex';
  }
  if (emojiReactionPicker) {
    emojiReactionPicker.querySelectorAll('.reaction-opt').forEach(opt => {
      opt.addEventListener('click', () => {
        if (reactingMsgId) socket.emit('message:react', { messageId: reactingMsgId, emoji: opt.dataset.emoji });
        emojiReactionPicker.style.display = 'none';
        reactingMsgId = null;
      });
    });
  }

  // ====== Close pickers on outside click ======
  document.addEventListener('click', (e) => {
    if (emojiPicker && !e.target.closest('#emojiToggle') && !e.target.closest('#emojiPicker')) emojiPicker.style.display = 'none';
    if (emojiReactionPicker && !e.target.closest('.emoji-react-btn') && !e.target.closest('#emojiReactionPicker')) emojiReactionPicker.style.display = 'none';
  });

  // ====== Modals ======
  function openModal(modal) { if (modal) modal.style.display = 'flex'; }
  function closeModal(modal) { if (modal) modal.style.display = 'none'; }
  if (newChatBtn) newChatBtn.addEventListener('click', () => openModal(newChatModal));
  if (welcomeNewChat) welcomeNewChat.addEventListener('click', () => openModal(newChatModal));
  if (groupInfoBtn) groupInfoBtn.addEventListener('click', () => openModal(groupInfoModal));
  document.querySelectorAll('.close-modal').forEach(btn => { btn.addEventListener('click', () => { closeModal(newChatModal); closeModal(groupInfoModal); }); });
  document.querySelectorAll('.modal-overlay').forEach(overlay => { overlay.addEventListener('click', (e) => { if (e.target === overlay) { closeModal(newChatModal); closeModal(groupInfoModal); } }); });

  // ====== Modal tabs ======
  document.querySelectorAll('[data-modal-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-modal-tab]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('dmTab').style.display = btn.dataset.modalTab === 'dm' ? 'block' : 'none';
      document.getElementById('groupTab').style.display = btn.dataset.modalTab === 'group' ? 'block' : 'none';
    });
  });

  // ====== Sidebar room tabs ======
  document.querySelectorAll('.room-tabs .tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.room-tabs .tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const tab = btn.dataset.tab;
      document.querySelectorAll('.room-item').forEach(item => {
        if (tab === 'all') item.style.display = '';
        else item.style.display = item.dataset.roomType === tab ? '' : 'none';
      });
    });
  });

  // ====== DM Search ======
  const dmSearch = document.getElementById('dmSearch');
  const dmResults = document.getElementById('dmResults');
  let dmSearchTimer;
  if (dmSearch) {
    dmSearch.addEventListener('input', () => {
      clearTimeout(dmSearchTimer);
      const q = dmSearch.value.trim();
      if (q.length < 2) { if (dmResults) dmResults.innerHTML = ''; return; }
      dmSearchTimer = setTimeout(async () => {
        const data = await fetchJSON(`/chat/users/search?q=${encodeURIComponent(q)}`);
        if (dmResults) {
          dmResults.innerHTML = data.map(u => `
            <div class="user-result-item" data-user-id="${u._id}">
              <div class="avatar xs" style="background:${getAvatarColor(u.username)}">${u.username[0].toUpperCase()}</div>
              <span>${escHtml(u.username)}</span>
              <span class="status-dot status-${u.status}" style="position:static;border:none"></span>
            </div>
          `).join('');
          dmResults.querySelectorAll('.user-result-item').forEach(item => {
            item.addEventListener('click', () => {
              const form = document.createElement('form');
              form.method = 'POST'; form.action = `/chat/dm/${item.dataset.userId}`;
              document.body.appendChild(form); form.submit();
            });
          });
        }
      }, 300);
    });
  }

  // ====== Global User Search (sidebar) ======
  const userSearch = document.getElementById('userSearch');
  const searchResults = document.getElementById('searchResults');
  let searchTimer;
  if (userSearch) {
    userSearch.addEventListener('input', () => {
      clearTimeout(searchTimer);
      const q = userSearch.value.trim();
      if (q.length < 1) { searchResults.innerHTML = ''; roomList.style.display = ''; return; }
      roomList.style.display = 'none';
      searchTimer = setTimeout(async () => {
        // Filter existing rooms
        const rooms = document.querySelectorAll('.room-item');
        searchResults.innerHTML = '';
        let found = 0;
        rooms.forEach(room => {
          const name = room.querySelector('.room-name')?.textContent || '';
          if (name.toLowerCase().includes(q.toLowerCase())) {
            found++;
            const clone = room.cloneNode(true);
            searchResults.appendChild(clone);
          }
        });
        if (found === 0) searchResults.innerHTML = '<p style="padding:12px;color:var(--text-muted);font-size:13px">No results</p>';
      }, 200);
    });
    userSearch.addEventListener('blur', () => { setTimeout(() => { searchResults.innerHTML = ''; roomList.style.display = ''; userSearch.value = ''; }, 200); });
  }

  // ====== Group member search ======
  const groupMemberSearch = document.getElementById('groupMemberSearch');
  const groupMemberResults = document.getElementById('groupMemberResults');
  const selectedMembersDiv = document.getElementById('selectedMembers');
  const memberInputs = document.getElementById('memberInputs');
  let groupSearchTimer;
  if (groupMemberSearch) {
    groupMemberSearch.addEventListener('input', () => {
      clearTimeout(groupSearchTimer);
      const q = groupMemberSearch.value.trim();
      if (q.length < 2) { groupMemberResults.innerHTML = ''; return; }
      groupSearchTimer = setTimeout(async () => {
        const data = await fetchJSON(`/chat/users/search?q=${encodeURIComponent(q)}`);
        groupMemberResults.innerHTML = data.map(u => `
          <div class="user-result-item" data-user-id="${u._id}" data-username="${escAttr(u.username)}">
            <div class="avatar xs" style="background:${getAvatarColor(u.username)}">${u.username[0].toUpperCase()}</div>
            <span>${escHtml(u.username)}</span>
          </div>
        `).join('');
        groupMemberResults.querySelectorAll('.user-result-item').forEach(item => {
          item.addEventListener('click', () => addGroupMember(item.dataset.userId, item.dataset.username));
        });
      }, 300);
    });
  }

  function addGroupMember(id, username) {
    if (selectedGroupMembers.find(m => m.id === id)) return;
    selectedGroupMembers.push({ id, username });
    renderSelectedMembers();
    if (groupMemberSearch) { groupMemberSearch.value = ''; }
    if (groupMemberResults) groupMemberResults.innerHTML = '';
  }

  function renderSelectedMembers() {
    if (!selectedMembersDiv || !memberInputs) return;
    selectedMembersDiv.innerHTML = selectedGroupMembers.map(m => `
      <span class="selected-tag">${escHtml(m.username)} <button type="button" data-id="${m.id}">✕</button></span>
    `).join('');
    memberInputs.innerHTML = selectedGroupMembers.map(m => `<input type="hidden" name="memberIds" value="${m.id}">`).join('');
    selectedMembersDiv.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = selectedGroupMembers.findIndex(m => m.id === btn.dataset.id);
        if (idx !== -1) selectedGroupMembers.splice(idx, 1);
        renderSelectedMembers();
      });
    });
  }

  // ====== Invite member ======
  const inviteBtn = document.getElementById('inviteBtn');
  const inviteInput = document.getElementById('inviteInput');
  const inviteResult = document.getElementById('inviteResult');
  if (inviteBtn) {
    inviteBtn.addEventListener('click', async () => {
      const username = inviteInput?.value.trim();
      if (!username) return;
      const roomId = inviteBtn.dataset.roomId;
      try {
        const res = await fetch(`/chat/room/${roomId}/invite`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username })
        });
        const data = await res.json();
        if (data.success) {
          inviteResult.innerHTML = `<span style="color:var(--success)">✓ ${escHtml(username)} added!</span>`;
          inviteInput.value = '';
        } else {
          inviteResult.innerHTML = `<span style="color:var(--danger)">✗ ${escHtml(data.error)}</span>`;
        }
      } catch { inviteResult.innerHTML = '<span style="color:var(--danger)">Network error</span>'; }
    });
  }

  // ====== Room preview update ======
  function updateRoomPreview(roomId, msg) {
    const roomItem = document.querySelector(`.room-item[data-room-id="${roomId}"]`);
    if (!roomItem) return;
    const preview = roomItem.querySelector('.room-preview');
    if (preview) preview.textContent = msg.content?.substring(0, 40) || '';
    const badge = roomItem.querySelector('.unread-badge');
    if (badge) { badge.textContent = parseInt(badge.textContent || 0) + 1; }
    else { const row = roomItem.querySelector('.room-preview-row'); if (row) row.insertAdjacentHTML('beforeend', '<span class="unread-badge">1</span>'); }
    // Move to top
    const parent = roomItem.parentNode;
    parent.insertBefore(roomItem, parent.firstChild);
  }

  // ====== Mobile sidebar ======
  if (mobileBack) {
    mobileBack.addEventListener('click', () => { window.location.href = '/chat'; });
  }

  // ====== Helpers ======
  const AVATAR_COLORS = ['#6C63FF','#FF6584','#43C6AC','#F7971E','#12c2e9','#f64f59','#c471ed','#3a7bd5','#00b09b','#fc5c7d'];
  function getAvatarColor(username) {
    if (!username) return AVATAR_COLORS[0];
    let hash = 0;
    for (let i = 0; i < username.length; i++) hash = username.charCodeAt(i) + ((hash << 5) - hash);
    return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
  }
  function formatTimeShort(date) {
    return new Date(date).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  }
  function escHtml(str) {
    if (!str) return '';
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  }
  function escAttr(str) { return escHtml(str || '').replace(/\n/g,' '); }
  async function fetchJSON(url) {
    try { const r = await fetch(url); return await r.json(); } catch { return []; }
  }

  // ====== Read receipt on focus ======
  if (ROOM_ID) {
    window.addEventListener('focus', () => socket.emit('room:read', { roomId: ROOM_ID }));
    socket.emit('room:read', { roomId: ROOM_ID });
  }
})();

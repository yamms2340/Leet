import { io } from 'socket.io-client';

const STORAGE_KEY = 'leetSyncSessions';
const socket = io('http://localhost:3000', {
  transports: ['websocket']
});

let sessionsByTab = {};
const pendingCreateRequests = new Map();
const pendingErrors = [];

function generateRequestId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function getQuestionUrl(question) {
  const slug = question?.slug?.trim();
  if (!slug) return null;
  return `https://leetcode.com/problems/${slug}/`;
}

async function loadSessions() {
  const data = await chrome.storage.local.get([STORAGE_KEY]);
  sessionsByTab = data[STORAGE_KEY] || {};
}

async function persistSessions() {
  await chrome.storage.local.set({ [STORAGE_KEY]: sessionsByTab });
}

function getSession(tabId) {
  return sessionsByTab[String(tabId)] || null;
}

async function updateSession(tabId, patch) {
  const key = String(tabId);
  sessionsByTab[key] = {
    roomCode: null,
    role: null,
    matchStartTime: null,
    status: 'idle',
    roomState: null,
    error: '',
    ...sessionsByTab[key],
    ...patch
  };
  await persistSessions();
  return sessionsByTab[key];
}

async function clearSession(tabId) {
  delete sessionsByTab[String(tabId)];
  await persistSessions();
}

async function getTabsForRoom(roomCode) {
  return Object.entries(sessionsByTab)
    .filter(([, session]) => session?.roomCode === roomCode)
    .map(([tabId]) => Number(tabId))
    .filter((tabId) => Number.isFinite(tabId));
}

async function redirectToQuestion(tabId, question) {
  const url = getQuestionUrl(question);
  if (!url || !tabId) return;

  try {
    await chrome.tabs.update(tabId, { url, active: true });
  } catch {
    await chrome.tabs.create({ url });
  }
}

async function broadcastToRoomTabs(roomCode, message) {
  const tabIds = await getTabsForRoom(roomCode);
  await Promise.all(
    tabIds.map((tabId) => chrome.tabs.sendMessage(tabId, message).catch(() => {}))
  );
}

async function setErrorForTab(tabId, message) {
  if (!tabId) return;
  await updateSession(tabId, { error: message || '' });
}

async function applyRoomUpdate(room) {
  const updates = Object.entries(sessionsByTab).map(async ([tabId, session]) => {
    if (session?.roomCode !== room.roomCode) return;
    await updateSession(tabId, { roomState: room });
  });
  await Promise.all(updates);
}

async function rejoinTrackedRooms() {
  const seen = new Set();
  for (const session of Object.values(sessionsByTab)) {
    if (!session?.roomCode || !session?.role) continue;
    const key = `${session.roomCode}:${session.role}`;
    if (seen.has(key)) continue;
    seen.add(key);
    socket.emit('rejoinRoom', { roomCode: session.roomCode, role: session.role });
  }
}

async function initialize() {
  await loadSessions();
  await rejoinTrackedRooms();
}

initialize().catch((error) => {
  console.error('[LeetSync] Failed to initialize sessions', error);
});

socket.on('connect', () => {
  rejoinTrackedRooms().catch((error) => {
    console.error('[LeetSync] Failed to rejoin rooms after reconnect', error);
  });
});

socket.on('roomCreated', async (data) => {
  const tabId = pendingCreateRequests.get(data.requestId);
  if (!tabId) return;

  pendingCreateRequests.delete(data.requestId);
  await updateSession(tabId, {
    roomCode: data.roomCode,
    role: 'host',
    status: 'waiting',
    error: ''
  });
});

socket.on('raceStarted', async (data) => {
  const tabIds = await getTabsForRoom(data.roomCode);
  const redirectQuestion = data.targetQuestion || data.questions?.[0] || null;

  await Promise.all(
    tabIds.map(async (tabId) => {
      await updateSession(tabId, {
        matchStartTime: data.matchStartTime,
        status: 'racing',
        error: ''
      });
      if (redirectQuestion && !data.isRejoin) {
        await redirectToQuestion(tabId, redirectQuestion);
      }
    })
  );

  await broadcastToRoomTabs(data.roomCode, { type: 'RACE_STARTED', ...data });
});

socket.on('roomStateUpdate', async (room) => {
  await applyRoomUpdate(room);
});

socket.on('opponentStatus', async (data) => {
  if (!data.roomCode) return;
  await broadcastToRoomTabs(data.roomCode, { type: 'OPPONENT_STATUS', ...data });
});

socket.on('matchEnded', async (data) => {
  if (!data.roomCode) return;
  const tabIds = await getTabsForRoom(data.roomCode);
  await Promise.all(tabIds.map((tabId) => updateSession(tabId, { status: 'finished' })));
  await broadcastToRoomTabs(data.roomCode, { type: 'MATCH_ENDED', ...data });
});

socket.on('error', (message) => {
  const pending = pendingErrors.shift();
  if (!pending?.tabId) return;
  setErrorForTab(pending.tabId, message || 'Something went wrong').catch(() => {});
});

chrome.tabs.onRemoved.addListener((tabId) => {
  clearSession(tabId).catch(() => {});
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  const tabId = request.tabId || sender.tab?.id;

  if (request.type === 'GET_TAB_SESSION') {
    sendResponse({ session: tabId ? getSession(tabId) : null });
    return true;
  }

  if (request.type === 'CREATE_ROOM') {
    if (!tabId) {
      sendResponse({ success: false, error: 'Open the popup on a LeetCode tab.' });
      return true;
    }

    const requestId = generateRequestId();
    pendingCreateRequests.set(requestId, tabId);
    updateSession(tabId, { error: '', status: 'idle' }).catch(() => {});
    pendingErrors.push({ tabId, type: 'create' });
    socket.emit('createRoom', { settings: request.settings, requestId });
    sendResponse({ success: true });
    return true;
  }

  if (request.type === 'JOIN_ROOM') {
    if (!tabId) {
      sendResponse({ success: false, error: 'Open the popup on a LeetCode tab.' });
      return true;
    }

    pendingErrors.push({ tabId, type: 'join' });
    updateSession(tabId, {
      roomCode: request.roomCode,
      role: 'guest',
      status: 'waiting',
      error: ''
    }).catch(() => {});
    socket.emit('joinRoom', { roomCode: request.roomCode });
    sendResponse({ success: true });
    return true;
  }

  if (request.type === 'SUBMIT_STATUS') {
    const session = tabId ? getSession(tabId) : null;
    if (!session?.roomCode || !session?.role) {
      sendResponse?.({ success: false });
      return true;
    }

    socket.emit('submitStatus', {
      roomCode: session.roomCode,
      role: session.role,
      status: request.status
    });

    if ((request.status === 'Accepted' || request.status === 'SUCCESS') && session.matchStartTime) {
      const finalTime = Date.now() - session.matchStartTime;
      socket.emit('matchFinished', {
        roomCode: session.roomCode,
        role: session.role,
        finalTime
      });
    }

    sendResponse?.({ success: true });
    return true;
  }

  if (request.type === 'SEND_CHAT_MESSAGE') {
    const session = tabId ? getSession(tabId) : null;
    if (!session?.roomCode || !session?.role) {
      sendResponse?.({ success: false, error: 'Join a room before chatting.' });
      return true;
    }

    socket.emit('sendChatMessage', {
      roomCode: session.roomCode,
      role: session.role,
      text: request.text
    });

    sendResponse?.({ success: true });
    return true;
  }

  if (request.type === 'LEAVE_ROOM') {
    if (tabId) {
      clearSession(tabId).catch(() => {});
    }
    sendResponse?.({ success: true });
    return true;
  }

  if (request.type === 'REQUEST_SHUFFLE') {
    const session = tabId ? getSession(tabId) : null;
    if (session?.roomCode && session?.role) {
      socket.emit('requestShuffle', { roomCode: session.roomCode, role: session.role, customQuestion: request.customQuestion });
    }
    return true;
  }
  
  if (request.type === 'ACCEPT_SHUFFLE') {
    const session = tabId ? getSession(tabId) : null;
    if (session?.roomCode && session?.role) {
      socket.emit('acceptShuffle', { roomCode: session.roomCode, role: session.role });
    }
    return true;
  }

  if (request.type === 'DECLINE_SHUFFLE') {
    const session = tabId ? getSession(tabId) : null;
    if (session?.roomCode && session?.role) {
      socket.emit('declineShuffle', { roomCode: session.roomCode, role: session.role });
    }
    return true;
  }

  return false;
});

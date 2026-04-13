import { io } from 'socket.io-client';

// Connect to socket via WebSocket only to bypass Service Worker limitations on XHR
const socket = io('http://localhost:3000', {
  transports: ['websocket']
});

let currentState = {
  roomCode: null,
  role: null,
  matchStartTime: null,
  status: 'idle'
};

// Sync starting state from storage if service worker wakes up
chrome.storage.local.get(['leetSyncRoom', 'leetSyncRole'], (data) => {
  if (data.leetSyncRoom) {
    currentState.roomCode = data.leetSyncRoom;
    currentState.role = data.leetSyncRole;
    socket.emit('rejoinRoom', { roomCode: data.leetSyncRoom, role: data.leetSyncRole });
  }
});

// Socket Listeners
socket.on('roomCreated', (data) => {
  currentState.roomCode = data.roomCode;
  currentState.role = 'host';
  currentState.status = 'waiting';
  chrome.storage.local.set({ 
    leetSyncRoom: data.roomCode, 
    leetSyncRole: 'host',
    status: 'waiting'
  });
});

socket.on('raceStarted', (data) => {
  currentState.matchStartTime = data.matchStartTime;
  currentState.status = 'racing';
  chrome.storage.local.set({
    matchStartTime: data.matchStartTime,
    status: 'racing'
  });
  
  // Forward to popup or content script if they are listening
  chrome.runtime.sendMessage({ type: 'RACE_STARTED', ...data }).catch(() => {});
});

socket.on('roomStateUpdate', (data) => {
  chrome.storage.local.set({ roomState: data });
});

socket.on('opponentStatus', (data) => {
  // Pass to content script to flash on LeetCode UI
  chrome.tabs.query({}, (tabs) => {
    tabs.forEach(tab => chrome.tabs.sendMessage(tab.id, { type: 'OPPONENT_STATUS', ...data }).catch(()=>{}));
  });
});

socket.on('matchEnded', (data) => {
  currentState.status = 'finished';
  chrome.storage.local.set({ status: 'finished' });
  chrome.tabs.query({}, (tabs) => {
    tabs.forEach(tab => chrome.tabs.sendMessage(tab.id, { type: 'MATCH_ENDED', ...data }).catch(()=>{}));
  });
});

// Extension Message Listeners
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'CREATE_ROOM') {
    socket.emit('createRoom', { problemId: request.problemId });
    sendResponse({ success: true });
  } 
  else if (request.type === 'JOIN_ROOM') {
    currentState.roomCode = request.roomCode;
    currentState.role = 'guest';
    chrome.storage.local.set({ leetSyncRoom: request.roomCode, leetSyncRole: 'guest' });
    socket.emit('joinRoom', { roomCode: request.roomCode });
    sendResponse({ success: true });
  }
  else if (request.type === 'SUBMIT_STATUS') {
    chrome.storage.local.get(['leetSyncRoom', 'leetSyncRole', 'matchStartTime'], (data) => {
        if (!data.leetSyncRoom) return;
        socket.emit('submitStatus', { 
            roomCode: data.leetSyncRoom, 
            role: data.leetSyncRole, 
            status: request.status 
        });
        
        if (request.status === 'Accepted' || request.status === 'SUCCESS') {
           const finalTime = Date.now() - data.matchStartTime;
           socket.emit('matchFinished', {
               roomCode: data.leetSyncRoom,
               role: data.leetSyncRole,
               finalTime: finalTime
           });
        }
    });
  }
  else if (request.type === 'LEAVE_ROOM') {
    chrome.storage.local.remove(['leetSyncRoom', 'leetSyncRole', 'matchStartTime', 'status']);
    currentState = { roomCode: null, role: null, matchStartTime: null, status: 'idle' };
  }
});

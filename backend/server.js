const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const { getRandomProblems } = require('./problemBank');

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// In-memory data store for rooms
// Structure:
// {
//   'DEV89': {
//      host: socketId,
//      problemId: 'two-sum',
//      startTime: 12345678,
//      targetTime: 1200000, // Duration in ms
//      status: 'waiting' | 'in_progress' | 'finished'
//   }
// }
const rooms = {};
const LEETCODE_GRAPHQL_URL = 'https://leetcode.com/graphql';

// Helper to generate simple 5-char alphanumeric codes
function generateRoomCode() {
  return Math.random().toString(36).substring(2, 7).toUpperCase();
}

function normalizeCustomQuestion(input) {
  if (!input || typeof input !== 'string') return null;

  const trimmed = input.trim();
  if (!trimmed) return null;

  const match = trimmed.match(/leetcode\.com\/problems\/([^/?#]+)/i);
  const slug = (match?.[1] || trimmed)
    .trim()
    .toLowerCase()
    .replace(/^\/+|\/+$/g, '');

  if (!slug) return null;

  return {
    id: 'Q1',
    title: slug
      .split('-')
      .filter(Boolean)
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' '),
    slug,
    difficulty: 'Custom'
  };
}

function normalizeTopicTag(input) {
  if (!input || typeof input !== 'string') return '';

  return input
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function fetchLeetCodeProblems({ difficulty, count, topicTag, shuffleFlag = true }) {
  const normalizedDifficulty = difficulty ? difficulty.toUpperCase() : null;

  const query = `
    query problemsetQuestionList($categorySlug: String, $limit: Int, $skip: Int, $filters: QuestionFilterInput) {
      problemsetQuestionListV2(
        categorySlug: $categorySlug
        limit: $limit
        skip: $skip
        filters: $filters
      ) {
        totalLength
        questions {
          questionFrontendId
          title
          titleSlug
          difficulty
          paidOnly
          topicTags {
            name
            slug
          }
        }
      }
    }
  `;

  const filters = {
    filterCombineType: 'ALL',
    difficultyFilter: {
      difficulties: normalizedDifficulty ? [normalizedDifficulty] : [],
      operator: 'IS'
    }
  };

  if (topicTag) {
    filters.topicFilter = {
      topicSlugs: [topicTag],
      operator: 'IS'
    };
  }

  const variables = {
    categorySlug: '',
    skip: 0,
    limit: 100,
    filters
  };

  const response = await fetch(LEETCODE_GRAPHQL_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Referer: 'https://leetcode.com/problemset/'
    },
    body: JSON.stringify({ query, variables })
  });

  if (!response.ok) {
    throw new Error(`LeetCode request failed with status ${response.status}`);
  }

  const payload = await response.json();
  const questions = payload?.data?.problemsetQuestionListV2?.questions;

  if (!Array.isArray(questions)) {
    throw new Error('Unexpected response from LeetCode');
  }

  const publicQuestions = questions
    .filter((question) => !question.paidOnly && question.titleSlug)
    .map((question, index) => ({
      id: `Q${index + 1}`,
      title: question.title,
      slug: question.titleSlug,
      difficulty: question.difficulty,
      frontendQuestionId: question.frontendQuestionId,
      topicTags: question.topicTags || []
    }));

  if (publicQuestions.length === 0) {
    const tagText = topicTag ? ` and tag "${topicTag}"` : '';
    const difficultyText = normalizedDifficulty || 'any difficulty';
    throw new Error(`No public LeetCode problems found for ${difficultyText}${tagText}`);
  }

  const finalQuestions = shuffleFlag ? shuffle(publicQuestions) : publicQuestions;
  return finalQuestions.slice(0, count).map((question, index) => ({
    ...question,
    id: `Q${index + 1}`
  }));
}

io.on('connection', (socket) => {
  console.log(`[+] User connected: ${socket.id}`);

  // 1. User A creates a room
  socket.on('createRoom', async ({ settings, requestId }) => {
    try {
      const roomCode = generateRoomCode();
      const customQuestion = normalizeCustomQuestion(
        settings?.customQuestion || settings?.cutsomQuestion || settings?.qn
      );
      const numQ = settings?.numQuestions || 1;
      const diff = settings?.difficulty || 'Medium';
      const source = settings?.source || 'LeetCode';
      const topicTag = normalizeTopicTag(settings?.topicTag);
      const shuffleFlag = settings?.shuffle !== false;

      let questions;
      if (customQuestion) {
        questions = [customQuestion];
      } else if (source === 'LeetCode') {
        questions = await fetchLeetCodeProblems({
          difficulty: diff,
          count: numQ,
          topicTag,
          shuffleFlag
        });
      } else {
        questions = getRandomProblems(diff, numQ, shuffleFlag);
      }
      
      rooms[roomCode] = {
        roomCode,
        settings: {
          difficulty: 'Medium',
          numQuestions: 1,
          timeLimit: 30,
          source: 'LeetCode',
          topicTag: '',
          ...(settings || {}),
          customQuestion: customQuestion?.slug || '',
          topicTag
        },
        questions: questions,
        targetQuestion: customQuestion,
        chatMessages: [],
        participants: [{ id: socket.id, role: 'host', status: 'Waiting in lobby...', finalTime: null }],
        matchStartTime: null, // Clock hasn't started yet!
        status: 'waiting',
      };

      socket.join(roomCode);
      console.log(`[ROOM] Created ${roomCode} by ${socket.id} (Host) with settings:`, settings);
      
      // Ack back to the creator
      socket.emit('roomCreated', { roomCode, requestId });
    } catch (error) {
      console.error('[ROOM] Failed to create room:', error);
      socket.emit('error', error.message || 'Failed to create room');
    }
  });

  // Rejoin room logic for disconnected service workers
  socket.on('rejoinRoom', ({ roomCode, role }) => {
    if (rooms[roomCode]) {
        socket.join(roomCode);
        console.log(`[ROOM] ${socket.id} (${role}) REJOINED ${roomCode}`);
        
        // Push active state to re-sync them
        if (rooms[roomCode].status === 'racing') {
            socket.emit('raceStarted', {
                roomCode: roomCode,
                questions: rooms[roomCode].questions,
                targetQuestion: rooms[roomCode].targetQuestion,
                matchStartTime: rooms[roomCode].matchStartTime,
                isRejoin: true
            });
        }
        
        socket.emit('roomStateUpdate', rooms[roomCode]);
    }
  });

  // 2. User B joins the room -> RACE STARTS!
  socket.on('joinRoom', ({ roomCode }) => {
    const room = rooms[roomCode];
    if (!room) {
      return socket.emit('error', 'Room not found or invalid code');
    }

    if (room.status !== 'waiting') {
      return socket.emit('error', 'Room is already full or race started');
    }

    socket.join(roomCode);
    room.participants.push({ id: socket.id, role: 'guest', status: 'Solving...', finalTime: null });
    room.status = 'racing';
    room.matchStartTime = Date.now(); // The master clock begins!
    
    const host = room.participants.find(p => p.role === 'host');
    if (host) host.status = 'Solving...';

    console.log(`[ROOM] ${socket.id} (Guest) joined ${roomCode}. RACE STARTED!`);

    // Broadcast to EVERYONE in the room (Host and Guest)
    io.to(roomCode).emit('raceStarted', {
      roomCode: roomCode,
      questions: room.questions,
      targetQuestion: room.targetQuestion,
      matchStartTime: room.matchStartTime
    });
    
    io.to(roomCode).emit('roomStateUpdate', room);
  });

  // 3. Status updates (Wrong Answer, TLE, etc.)
  socket.on('submitStatus', ({ roomCode, role, status }) => {
     const room = rooms[roomCode];
     if (!room) return;
     
     const participant = room.participants.find(p => p.role === role);
     if (participant) {
         participant.status = status;
     }

     console.log(`[ROOM] ${roomCode}: ${role} got ${status}`);
     
     // Broadcast to EVERYONE in the room
     io.to(roomCode).emit('roomStateUpdate', room);
     
     // Also strictly emit opponentStatus for legacy listeners
     socket.to(roomCode).emit('opponentStatus', {
        roomCode,
        role,
        status: status
     });
  });

  socket.on('sendChatMessage', ({ roomCode, role, text }) => {
    const room = rooms[roomCode];
    if (!room) {
      return socket.emit('error', 'Room not found');
    }

    const trimmedText = typeof text === 'string' ? text.trim() : '';
    if (!trimmedText) {
      return;
    }

    const senderRole = role === 'guest' ? 'guest' : 'host';
    const chatMessage = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      senderRole,
      text: trimmedText.slice(0, 500),
      timestamp: Date.now()
    };

    room.chatMessages = [...(room.chatMessages || []), chatMessage].slice(-100);

    console.log(`[ROOM] ${roomCode}: ${senderRole} sent chat message`);
    io.to(roomCode).emit('roomStateUpdate', room);
  });


  // 4. Shuffle Logic Handshake
  socket.on('requestShuffle', ({ roomCode, role, customQuestion }) => {
    const room = rooms[roomCode];
    if (!room) return;
    
    room.shuffleStatus = { 
      requestedBy: role, 
      customQuestion: customQuestion ? normalizeCustomQuestion(customQuestion) : null 
    };
    
    console.log('[ROOM] ' + roomCode + ': ' + role + ' requested a shuffle/custom qn');
    io.to(roomCode).emit('roomStateUpdate', room);
  });

  socket.on('acceptShuffle', async ({ roomCode, role }) => {
    const room = rooms[roomCode];
    if (!room || !room.shuffleStatus) return;

    const customQ = room.shuffleStatus.customQuestion;
    const isCustom = !!customQ;
    const settings = room.settings || {};
    room.shuffleStatus = null; // Clear it

    try {
      let newQuestions;
      if (customQ) {
        newQuestions = [customQ];
      } else if (settings.source === 'LeetCode') {
        newQuestions = await fetchLeetCodeProblems({
          difficulty: settings.difficulty || 'Medium',
          count: settings.numQuestions || 1,
          topicTag: settings.topicTag || '',
          shuffleFlag: true
        });
      } else {
        newQuestions = getRandomProblems(settings.difficulty || 'Medium', settings.numQuestions || 1, true);
      }

      room.questions = newQuestions;
      room.targetQuestion = customQ || null;
      room.matchStartTime = Date.now();
      room.status = 'racing';
      
      room.participants.forEach(p => {
        p.status = 'Solving...';
        p.finalTime = null;
      });

      console.log(`[ROOM] ${roomCode}: Shuffle accepted by ${role}, RACE RESTART!`);
      
      io.to(roomCode).emit('raceStarted', {
        roomCode,
        questions: room.questions,
        targetQuestion: room.targetQuestion,
        matchStartTime: room.matchStartTime,
        isRejoin: false
      });
      
      io.to(roomCode).emit('roomStateUpdate', room);
    } catch (e) {
      console.error(e);
      socket.emit('error', e.message || 'Failed to shuffle question');
      io.to(roomCode).emit('roomStateUpdate', room);
    }
  });

  socket.on('declineShuffle', ({ roomCode, role }) => {
    const room = rooms[roomCode];
    if (!room) return;
    
    room.shuffleStatus = null;
    console.log(`[ROOM] ${roomCode}: Shuffle declined by ${role}`);
    io.to(roomCode).emit('roomStateUpdate', room);
  });

  // 5. Someone wins or finishes
  socket.on('matchFinished', ({ roomCode, role, finalTime }) => {
    const room = rooms[roomCode];
    if (!room) return;
    
    const participant = room.participants.find(p => p.role === role);
    if (participant) {
        participant.finalTime = finalTime;
    }
    
    io.to(roomCode).emit('roomStateUpdate', room);
    
    if (room.status === 'racing' && room.participants.some(p => p.finalTime !== null)) {
        // Technically wait for both to finish is better, but right now we treat first as winner.
        // We leave room.status as racing so the other can finish!
        const winner = role === 'host' ? 'Host' : 'Guest';
        console.log(`[ROOM] ${roomCode}: ${winner} won in ${finalTime}ms!`);
        
        io.to(roomCode).emit('matchEnded', {
            roomCode,
            winnerRole: role,
            finalTime: finalTime,
            message: `${winner} solved it first!`
        });
    }
  });

  socket.on('disconnect', () => {
    console.log(`[-] User disconnected: ${socket.id}`);
    // Cleanup logic can go here (e.g., handling disconnections mid-match)
  });
});

const PORT = 3000;
server.listen(PORT, () => {
  console.log(`[🚀] LeetSync Backend running on port ${PORT}`);
});

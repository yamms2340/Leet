const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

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

// Helper to generate simple 5-char alphanumeric codes
function generateRoomCode() {
  return Math.random().toString(36).substring(2, 7).toUpperCase();
}

io.on('connection', (socket) => {
  console.log(`[+] User connected: ${socket.id}`);

  // 1. User A creates a room
  socket.on('createRoom', ({ problemId }) => {
    const roomCode = generateRoomCode();
    
    rooms[roomCode] = {
      hostId: socket.id,
      guestId: null,
      problemId: problemId,
      matchStartTime: null, // Clock hasn't started yet!
      status: 'waiting',
      hostStatus: 'Waiting in lobby...',
      guestStatus: 'Not joined',
      hostFinalTime: null,
      guestFinalTime: null
    };

    socket.join(roomCode);
    console.log(`[ROOM] Created ${roomCode} by ${socket.id} (Host) for problem ${problemId}`);
    
    // Ack back to the creator
    socket.emit('roomCreated', { roomCode });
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
                matchStartTime: rooms[roomCode].matchStartTime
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
    room.guestId = socket.id;
    room.status = 'racing';
    room.matchStartTime = Date.now(); // The master clock begins!
    room.hostStatus = 'Solving...';
    room.guestStatus = 'Solving...';

    console.log(`[ROOM] ${socket.id} (Guest) joined ${roomCode}. RACE STARTED!`);

    // Broadcast to EVERYONE in the room (Host and Guest)
    io.to(roomCode).emit('raceStarted', {
      roomCode: roomCode,
      problemId: room.problemId,
      matchStartTime: room.matchStartTime
    });
    
    io.to(roomCode).emit('roomStateUpdate', room);
  });

  // 3. Status updates (Wrong Answer, TLE, etc.)
  socket.on('submitStatus', ({ roomCode, role, status }) => {
     const room = rooms[roomCode];
     if (!room) return;
     
     if (role === 'host') room.hostStatus = status;
     else if (role === 'guest') room.guestStatus = status;

     console.log(`[ROOM] ${roomCode}: ${role} got ${status}`);
     
     // Broadcast to EVERYONE in the room
     io.to(roomCode).emit('roomStateUpdate', room);
     
     // Also strictly emit opponentStatus for legacy listeners
     socket.to(roomCode).emit('opponentStatus', {
        role,
        status: status
     });
  });

  // 4. Someone wins or finishes
  socket.on('matchFinished', ({ roomCode, role, finalTime }) => {
    const room = rooms[roomCode];
    if (!room) return;
    
    if (role === 'host') room.hostFinalTime = finalTime;
    else if (role === 'guest') room.guestFinalTime = finalTime;
    
    io.to(roomCode).emit('roomStateUpdate', room);
    
    if (room.status === 'racing' && (room.hostFinalTime || room.guestFinalTime)) {
        // Technically wait for both to finish is better, but right now we treat first as winner.
        // We leave room.status as racing so the other can finish!
        const winner = role === 'host' ? 'Host' : 'Guest';
        console.log(`[ROOM] ${roomCode}: ${winner} won in ${finalTime}ms!`);
        
        io.to(roomCode).emit('matchEnded', {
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

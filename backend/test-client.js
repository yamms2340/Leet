const { io } = require('socket.io-client');

// Connect to the local backend
const socketHost = io('http://localhost:3000');
const socketGuest = io('http://localhost:3000');

setTimeout(() => {
  console.log('--- TEST: Creating a Room ---');
  socketHost.emit('createRoom', { problemId: 'two-sum' });
}, 1000);

let testRoomCode = '';

// Host callbacks
socketHost.on('roomCreated', (data) => {
  console.log('[HOST] Room created successfully:', data);
  testRoomCode = data.roomCode;
  
  // Simulate host finishing problem after 2 seconds
  setTimeout(() => {
     console.log('--- TEST: Host finished the problem ---');
     socketHost.emit('matchFinished', { roomCode: testRoomCode });
  }, 2000);
});

socketHost.on('targetTimeSet', (data) => {
  console.log(`[HOST] Server confirmed target time set: ${data.targetTime}ms`);
  
  // Now simulate guest joining 1 second later
  setTimeout(() => {
    console.log('\n--- TEST: Guest is joining the room ---');
    socketGuest.emit('joinRoom', { roomCode: testRoomCode });
  }, 1000);
});

// Guest callbacks
socketGuest.on('roomJoined', (data) => {
  console.log('[GUEST] Successfully joined room:', data);
  
  // Simulate guest finishing before target time (winning)
  setTimeout(() => {
    console.log('--- TEST: Guest finished problem before target time! ---');
    socketGuest.emit('matchFinished', { roomCode: testRoomCode });
  }, 500); 

});

socketGuest.on('matchEnded', (data) => {
  console.log('\n[EVENT] MATCH ENDED:', data);
  
  console.log('\n--- ALL TESTS PASSED ---');
  process.exit(0);
});

socketHost.on('matchEnded', (data) => {
  console.log('\n[EVENT] MATCH ENDED (Host view):', data);
});

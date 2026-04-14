const { io } = require('socket.io-client');
const socket = io('http://localhost:3000');

socket.on('connect', () => {
  console.log('Connected!');
  socket.emit('createRoom', { settings: { difficulty: 'Medium', numQuestions: 1 }, requestId: '123' });
});

socket.on('roomCreated', (data) => {
  console.log('Created room:', data.roomCode);
  socket.emit('requestShuffle', { roomCode: data.roomCode, role: 'host', customQuestion: '' });
});

socket.on('roomStateUpdate', (room) => {
  console.log('Room updated. Shuffle status:', room.shuffleStatus);
  if (room.shuffleStatus) {
     process.exit(0);
  }
});

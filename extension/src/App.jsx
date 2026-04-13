import { useState, useEffect } from 'react';

function formatTime(ms) {
    if (ms < 0) ms = 0;
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

function App() {
  const [roomCode, setRoomCode] = useState('');
  const [status, setStatus] = useState('idle');
  const [currentRoom, setCurrentRoom] = useState(null);
  const [role, setRole] = useState(null);
  const [timeText, setTimeText] = useState('00:00');
  const [stateData, setStateData] = useState({});

  useEffect(() => {
    const applyStorageData = (data) => {
      if (data.leetSyncRoom) {
         setCurrentRoom(data.leetSyncRoom);
         setRole(data.leetSyncRole);
         setStatus(data.status || 'idle');
         setStateData(data);
      } else {
         setStatus('idle');
         setCurrentRoom(null);
      }
    };

    if (window.chrome && chrome.storage) {
       chrome.storage.local.get(['leetSyncRoom', 'leetSyncRole', 'matchStartTime', 'status', 'roomState'], applyStorageData);
       
       const storageListener = (changes, namespace) => {
         if (namespace === 'local') {
             chrome.storage.local.get(['leetSyncRoom', 'leetSyncRole', 'matchStartTime', 'status', 'roomState'], applyStorageData);
         }
       };
       chrome.storage.onChanged.addListener(storageListener);
       
       return () => chrome.storage.onChanged.removeListener(storageListener);
    }
  }, []);

  // Popup Live Timer
  useEffect(() => {
     let interval;
     if (status === 'waiting') {
         setTimeText('00:00');
     } else if ((status === 'racing' || status === 'finished') && stateData.matchStartTime) {
         interval = setInterval(() => {
             setTimeText(formatTime(Date.now() - stateData.matchStartTime));
         }, 100); // 100ms for smooth racing
     }
     return () => { if (interval) clearInterval(interval); };
  }, [status, stateData]);

  const handleCreateRoom = () => {
    if (window.chrome && chrome.runtime) {
        chrome.runtime.sendMessage({ type: 'CREATE_ROOM', problemId: 'two-sum' });
    }
  };

  const handleJoinRoom = () => {
    if (!roomCode.trim()) return;
    if (window.chrome && chrome.runtime) {
        chrome.runtime.sendMessage({ type: 'JOIN_ROOM', roomCode: roomCode.trim().toUpperCase() });
    }
  };

  const handleLeaveRoom = () => {
    if (window.chrome && chrome.runtime) {
        chrome.runtime.sendMessage({ type: 'LEAVE_ROOM' });
    }
  }

  return (
    <div style={{ width: '320px', height: '450px', backgroundColor: '#0f172a', color: 'white', margin: 0, padding: 0, overflow: 'hidden' }}>
      <div className="flex flex-col items-center p-5 min-h-full bg-slate-900 text-white font-sans">
        <div className="flex items-center justify-between w-full mb-4">
            <div className="flex items-center gap-2">
              <span className="text-3xl">🏆</span>
              <h1 className="text-2xl font-bold bg-gradient-to-r from-yellow-400 to-orange-500 bg-clip-text text-transparent">
                LeetSync
              </h1>
            </div>
            {status !== 'idle' && (
                <button onClick={handleLeaveRoom} className="text-xs text-slate-500 hover:text-red-400 transition-colors">Leave</button>
            )}
        </div>

        {status === 'idle' && (
          <div className="w-full space-y-4">
            <div className="bg-slate-800 p-4 rounded-xl border border-slate-700 shadow-xl">
              <h2 className="text-lg font-semibold mb-3 text-slate-200">Start a Match</h2>
              <button 
                onClick={handleCreateRoom}
                className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-2 px-4 rounded-lg transition-colors shadow-lg shadow-blue-900/50"
              >
                🚀 Create Room
              </button>
            </div>

            <div className="bg-slate-800 p-4 rounded-xl border border-slate-700 shadow-xl">
              <h2 className="text-lg font-semibold mb-3 text-slate-200">Join a Match</h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  placeholder="ENTER CODE"
                  maxLength={5}
                  className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 text-center text-xl font-mono focus:outline-none focus:border-yellow-500 focus:ring-1 focus:ring-yellow-500 uppercase transition-all"
                />
              </div>
              <button 
                onClick={handleJoinRoom}
                disabled={roomCode.length < 5}
                className="w-full mt-4 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold py-2 px-4 rounded-lg transition-all shadow-lg shadow-emerald-900/50"
              >
                🏁 Join Race
              </button>
            </div>
          </div>
        )}

        {status === 'waiting' && role === 'host' && (
          <div className="w-full flex-1 flex flex-col items-center justify-center space-y-4 animate-fade-in py-6">
            <div className="text-slate-400 text-sm uppercase tracking-wider font-semibold">Your Room</div>
            <div className="bg-slate-800 p-4 w-full text-center rounded-2xl border-2 border-dashed border-slate-600 font-mono text-4xl text-yellow-500 tracking-widest shadow-2xl">
              {currentRoom}
            </div>
            <div className="mt-2 text-center">
               <div className="text-slate-500 text-[10px] uppercase font-bold tracking-widest">Time Elapsed</div>
               <div className="text-2xl font-mono font-light tracking-wider text-slate-200">{timeText}</div>
            </div>
            <p className="text-slate-400 text-center animate-pulse text-sm mt-4">
              Waiting for opponent...
            </p>
          </div>
        )}

        {(status === 'racing' || status === 'finished') && (
          <div className="w-full flex-1 flex flex-col items-center pt-2 space-y-4 animate-fade-in">
            <h2 className="text-lg font-bold text-slate-200 text-center">
                {status === 'finished' ? '🏁 Match Finished' : '🏎️ Race in Progress'}
            </h2>
            <div className="text-slate-400 text-xs font-mono -mt-3">
              Room: <span className="text-yellow-500 font-bold">{currentRoom}</span>
            </div>

            <div className="w-full bg-slate-800 rounded-xl border border-slate-700 overflow-hidden shadow-xl mt-2 flex flex-col">
               {/* HOST ROW */}
               <div className="p-3 border-b border-slate-700/50 flex flex-col relative">
                  {role === 'host' && <div className="absolute top-0 right-0 bg-yellow-500 text-[8px] font-bold text-black px-1.5 py-0.5 rounded-bl-lg">YOU</div>}
                  <div className="flex justify-between items-center mb-1">
                     <span className="text-xs uppercase font-bold text-slate-400">Host</span>
                     <span className="text-lg font-mono tracking-wider font-light text-slate-100">
                        {stateData.roomState?.hostFinalTime ? formatTime(stateData.roomState.hostFinalTime) : timeText}
                     </span>
                  </div>
                  <div className={`text-[10px] font-bold uppercase truncate ${stateData.roomState?.hostStatus?.includes('Accepted') ? 'text-green-400' : (stateData.roomState?.hostStatus === 'Typing...' ? 'text-slate-400 normal-case' : 'text-red-400')}`}>
                     {stateData.roomState?.hostStatus || 'Connecting...'}
                  </div>
               </div>
               
               {/* GUEST ROW */}
               <div className="p-3 flex flex-col relative">
                  {role === 'guest' && <div className="absolute top-0 right-0 bg-yellow-500 text-[8px] font-bold text-black px-1.5 py-0.5 rounded-bl-lg">YOU</div>}
                  <div className="flex justify-between items-center mb-1">
                     <span className="text-xs uppercase font-bold text-slate-400">Guest</span>
                     <span className="text-lg font-mono tracking-wider font-light text-slate-100">
                        {stateData.roomState?.guestFinalTime ? formatTime(stateData.roomState.guestFinalTime) : timeText}
                     </span>
                  </div>
                  <div className={`text-[10px] font-bold uppercase truncate ${stateData.roomState?.guestStatus?.includes('Accepted') ? 'text-green-400' : (stateData.roomState?.guestStatus === 'Typing...' ? 'text-slate-400 normal-case' : 'text-red-400')}`}>
                     {stateData.roomState?.guestStatus || 'Connecting...'}
                  </div>
               </div>
            </div>
            
            {status === 'finished' && (
                <div className="text-emerald-400 font-bold text-sm mt-3 animate-pulse">Match Ended!</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default App;

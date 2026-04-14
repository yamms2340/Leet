export { default } from './AppShell.jsx';
/*

const POPULAR_TAGS = [
  'array',
  'string',
  'hash-table',
  'two-pointers',
  'binary-search',
  'sliding-window',
  'linked-list',
  'tree',
  'graph',
  'heap-priority-queue',
  'greedy',
  'dynamic-programming',
  'backtracking',
  'stack'
];

function formatTime(ms) {
    if (ms < 0) ms = 0;
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

function getActiveTabId() {
  return new Promise((resolve) => {
    if (!(window.chrome && chrome.tabs)) {
      resolve(null);
      return;
    }

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      resolve(tabs?.[0]?.id ?? null);
    });
  });
}

function App() {
  const [activeTabId, setActiveTabId] = useState(null);
  const [roomCode, setRoomCode] = useState('');
  const [status, setStatus] = useState('idle');
  const [currentRoom, setCurrentRoom] = useState(null);
  const [role, setRole] = useState(null);
  const [timeText, setTimeText] = useState('00:00');
  const [stateData, setStateData] = useState({});
  const [errorMessage, setErrorMessage] = useState('');
  const [difficulty, setDifficulty] = useState('Medium');
  const [numQuestions, setNumQuestions] = useState(1);
  const [timeLimit, setTimeLimit] = useState(30);
  const [source, setSource] = useState('LeetCode');
  const [customQuestion, setCustomQuestion] = useState('');
  const [topicTag, setTopicTag] = useState('');
  const [shuffle, setShuffle] = useState(true);

  useEffect(() => {
    const loadActiveTabState = async () => {
      if (!(window.chrome && chrome.storage)) return;

      const tabId = await getActiveTabId();
      setActiveTabId(tabId);

      chrome.storage.local.get(['leetSyncSessions'], (data) => {
        const session = tabId ? data.leetSyncSessions?.[String(tabId)] : null;

        if (session?.roomCode) {
          setCurrentRoom(session.roomCode);
          setRole(session.role);
          setStatus(session.status || 'idle');
          setStateData(session);
        } else {
          setStatus('idle');
          setCurrentRoom(null);
          setRole(null);
          setStateData({});
        }

        setErrorMessage(session?.error || '');
      });
    };

    if (window.chrome && chrome.storage) {
       loadActiveTabState();

       const storageListener = (changes, namespace) => {
         if (namespace === 'local') {
             loadActiveTabState();
         }
       };
       chrome.storage.onChanged.addListener(storageListener);
       
       return () => chrome.storage.onChanged.removeListener(storageListener);
    }
  }, []);

  useEffect(() => {
    const session = stateData;
    if (session?.roomCode) {
         setCurrentRoom(session.roomCode);
         setRole(session.role);
         setStatus(session.status || 'idle');
         setErrorMessage(session.error || '');
      } else {
         setStatus('idle');
         setCurrentRoom(null);
         setRole(null);
      }
  }, [stateData]);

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

  const handleCreateRoom = async () => {
    const tabId = activeTabId ?? await getActiveTabId();
    setActiveTabId(tabId);

    if (window.chrome && chrome.runtime) {
        chrome.runtime.sendMessage({ 
            type: 'CREATE_ROOM', 
            tabId,
            settings: { difficulty, numQuestions, timeLimit, source, customQuestion, topicTag, shuffle } 
        });
    }
  };

  const handleJoinRoom = async () => {
    if (!roomCode.trim()) return;
    const tabId = activeTabId ?? await getActiveTabId();
    setActiveTabId(tabId);

    if (window.chrome && chrome.runtime) {
        chrome.runtime.sendMessage({ type: 'JOIN_ROOM', tabId, roomCode: roomCode.trim().toUpperCase() });
    }
  };

  const handleLeaveRoom = async () => {
    const tabId = activeTabId ?? await getActiveTabId();
    setActiveTabId(tabId);

    if (window.chrome && chrome.runtime) {
        chrome.runtime.sendMessage({ type: 'LEAVE_ROOM', tabId });
    }
  }

  return (
    <div style={{ width: '320px', height: '450px', backgroundColor: '#0f172a', color: 'white', margin: 0, padding: 0, overflowY: 'auto' }}>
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
              
              <div className="flex flex-col gap-2 mb-4">
                <div className="flex justify-between items-center text-sm">
                  <span className="text-slate-400">Difficulty</span>
                  <select className="bg-slate-900 border border-slate-600 rounded px-2 py-1 outline-none text-slate-200" value={difficulty} onChange={e=>setDifficulty(e.target.value)}>
                    <option value="Easy">Easy</option><option value="Medium">Medium</option><option value="Hard">Hard</option>
                  </select>
                </div>
                
                <div className="flex justify-between items-center text-sm">
                  <span className="text-slate-400">Questions</span>
                  <input type="number" min="1" max="5" value={numQuestions} onChange={e=>setNumQuestions(parseInt(e.target.value)||1)} className="w-16 bg-slate-900 border border-slate-600 rounded px-2 py-1 outline-none text-center text-slate-200"/>
                </div>

                <div className="flex justify-between items-center text-sm">
                  <span className="text-slate-400">Time (min)</span>
                  <input type="number" min="5" max="120" step="5" value={timeLimit} onChange={e=>setTimeLimit(parseInt(e.target.value)||30)} className="w-16 bg-slate-900 border border-slate-600 rounded px-2 py-1 outline-none text-center text-slate-200"/>
                </div>

                <div className="flex justify-between items-center text-sm">
                  <span className="text-slate-400">Source</span>
                  <select className="bg-slate-900 border border-slate-600 rounded px-2 py-1 outline-none text-slate-200" value={source} onChange={e=>setSource(e.target.value)}>
                    <option value="LeetCode">LeetCode</option>
                    <option value="Internal">Internal</option>
                  </select>
                </div>

                <div className="flex justify-between items-center text-sm mt-1">
                  <span className="text-slate-400">Shuffle</span>
                  <input type="checkbox" checked={shuffle} onChange={e=>setShuffle(e.target.checked)} className="w-4 h-4 accent-yellow-500 bg-slate-900 border-slate-600 rounded outline-none cursor-pointer" />
                </div>

                {source === 'LeetCode' && !customQuestion.trim() && (
                  <div className="flex flex-col gap-1 text-sm mt-1">
                    <span className="text-slate-400">LeetCode Tag</span>
                    <input
                      type="text"
                      value={topicTag}
                      onChange={(e) => setTopicTag(e.target.value)}
                      placeholder="array, graph, dynamic-programming"
                      className="bg-slate-900 border border-slate-500 rounded px-3 py-2 outline-none text-slate-100 placeholder:text-slate-400"
                    />
                    <span className="text-[10px] text-slate-400">
                      Optional. Leave empty for any tag under the selected difficulty.
                    </span>
                    <div className="flex flex-wrap gap-2 pt-2">
                      {POPULAR_TAGS.map((tag) => {
                        const isActive = topicTag === tag;
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => setTopicTag(isActive ? '' : tag)}
                            className={`rounded-full border px-2 py-1 text-[10px] uppercase tracking-wide transition-colors ${
                              isActive
                                ? 'border-yellow-400 bg-yellow-500/20 text-yellow-200'
                                : 'border-slate-600 bg-slate-900 text-slate-300 hover:border-slate-400'
                            }`}
                          >
                            {tag}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-1 text-sm mt-1">
                  <span className="text-slate-400">Custom Qn / Slug</span>
                  <input
                    type="text"
                    value={customQuestion}
                    onChange={(e) => setCustomQuestion(e.target.value)}
                    placeholder="two-sum or full LeetCode URL"
                    className="bg-slate-900 border border-slate-500 rounded px-3 py-2 outline-none text-slate-100 placeholder:text-slate-400"
                  />
                  <span className="text-[10px] text-slate-400">
                    If filled, this overrides tag/random selection and everyone joins that question.
                  </span>
                </div>
              </div>

              {errorMessage && (
                <div className="mb-3 rounded-lg border border-red-500/40 bg-red-950/40 px-3 py-2 text-[11px] text-red-200">
                  {errorMessage}
                </div>
              )}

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
                  className="w-full bg-slate-900 border border-slate-500 rounded-lg px-4 py-2 text-center text-xl font-mono text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-yellow-500 focus:ring-1 focus:ring-yellow-500 uppercase transition-all"
                />
              </div>
              <button 
                onClick={handleJoinRoom}
                disabled={roomCode.length < 5}
                className="w-full mt-4 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:text-slate-300 disabled:opacity-100 disabled:cursor-not-allowed text-white font-bold py-2 px-4 rounded-lg transition-all shadow-lg shadow-emerald-900/50"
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
               {stateData.roomState?.participants?.map((p, idx) => (
                   <div key={p.id} className={`p-3 flex flex-col relative ${idx < stateData.roomState.participants.length - 1 ? 'border-b border-slate-700/50' : ''}`}>
                      {role === p.role && <div className="absolute top-0 right-0 bg-yellow-500 text-[8px] font-bold text-black px-1.5 py-0.5 rounded-bl-lg">YOU</div>}
                      <div className="flex justify-between items-center mb-1">
                         <span className="text-xs uppercase font-bold text-slate-400">{p.role === 'host' ? 'Host' : 'Guest'}</span>
                         <span className="text-lg font-mono tracking-wider font-light text-slate-100">
                            {p.finalTime ? formatTime(p.finalTime) : timeText}
                         </span>
                      </div>
                      <div className={`text-[10px] font-bold uppercase truncate ${p.status?.includes('Accepted') ? 'text-green-400' : (p.status === 'Typing...' ? 'text-slate-400 normal-case' : 'text-red-400')}`}>
                         {p.status || 'Connecting...'}
                      </div>
                   </div>
               ))}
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
*/

import { useEffect, useState } from 'react';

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
  const safeMs = Math.max(0, ms || 0);
  const totalSeconds = Math.floor(safeMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

function formatChatTime(timestamp) {
  if (!timestamp) return '';
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit'
  });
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

function AppShell({ isWidget, onMinimize, onDragStart }) {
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
  const [chatInput, setChatInput] = useState('');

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

      const storageListener = (_changes, namespace) => {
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

  useEffect(() => {
    let interval;
    if (status === 'waiting') {
      setTimeText('00:00');
    } else if ((status === 'racing' || status === 'finished') && stateData.matchStartTime) {
      interval = setInterval(() => {
        setTimeText(formatTime(Date.now() - stateData.matchStartTime));
      }, 100);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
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

    setChatInput('');
  };

  const handlePopout = () => {
    if (window.chrome && chrome.windows) {
      chrome.windows.create({
        url: chrome.runtime.getURL("index.html"),
        type: "popup",
        width: 800,
        height: 650
      });
      window.close();
    }
  };

  const handleSendChat = async () => {
    const message = chatInput.trim();
    if (!message) return;

    const tabId = activeTabId ?? await getActiveTabId();
    setActiveTabId(tabId);

    if (window.chrome && chrome.runtime) {
      chrome.runtime.sendMessage({ type: 'SEND_CHAT_MESSAGE', tabId, text: message });
    }

    setChatInput('');
  };

  const participants = stateData.roomState?.participants || [];
  const chatMessages = stateData.roomState?.chatMessages || [];
  const canChat = Boolean(currentRoom && role && status !== 'idle');
  const leftColumnClass = canChat ? 'col-span-7' : 'col-span-12';

  const renderIdlePanel = () => (
    <div className="w-full space-y-4">
      <div className="rounded-3xl border border-slate-700 bg-slate-800/95 p-4 shadow-xl shadow-slate-950/30">
        <h2 className="mb-3 text-lg font-semibold text-slate-100">Start a Match</h2>

        <div className="mb-4 flex flex-col gap-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-400">Difficulty</span>
            <select className="rounded border border-slate-600 bg-slate-900 px-2 py-1 text-slate-200 outline-none" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>
          </div>

          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-400">Questions</span>
            <input type="number" min="1" max="5" value={numQuestions} onChange={(e) => setNumQuestions(parseInt(e.target.value, 10) || 1)} className="w-16 rounded border border-slate-600 bg-slate-900 px-2 py-1 text-center text-slate-200 outline-none" />
          </div>

          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-400">Time (min)</span>
            <input type="number" min="5" max="120" step="5" value={timeLimit} onChange={(e) => setTimeLimit(parseInt(e.target.value, 10) || 30)} className="w-16 rounded border border-slate-600 bg-slate-900 px-2 py-1 text-center text-slate-200 outline-none" />
          </div>

          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-400">Source</span>
            <select className="rounded border border-slate-600 bg-slate-900 px-2 py-1 text-slate-200 outline-none" value={source} onChange={(e) => setSource(e.target.value)}>
              <option value="LeetCode">LeetCode</option>
              <option value="Internal">Internal</option>
            </select>
          </div>

          <div className="mt-1 flex items-center justify-between text-sm">
            <span className="text-slate-400">Shuffle</span>
            <input type="checkbox" checked={shuffle} onChange={(e) => setShuffle(e.target.checked)} className="h-4 w-4 cursor-pointer rounded border-slate-600 bg-slate-900 accent-yellow-500 outline-none" />
          </div>

          {source === 'LeetCode' && !customQuestion.trim() && (
            <div className="mt-1 flex flex-col gap-1 text-sm">
              <span className="text-slate-400">LeetCode Tag</span>
              <input
                type="text"
                value={topicTag}
                onChange={(e) => setTopicTag(e.target.value)}
                placeholder="array, graph, dynamic-programming"
                className="rounded border border-slate-500 bg-slate-900 px-3 py-2 text-slate-100 outline-none placeholder:text-slate-400"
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

          <div className="mt-1 flex flex-col gap-1 text-sm">
            <span className="text-slate-400">Custom Qn / Slug</span>
            <input
              type="text"
              value={customQuestion}
              onChange={(e) => setCustomQuestion(e.target.value)}
              placeholder="two-sum or full LeetCode URL"
              className="rounded border border-slate-500 bg-slate-900 px-3 py-2 text-slate-100 outline-none placeholder:text-slate-400"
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
          className="mt-2 w-full rounded-lg bg-blue-600 px-4 py-3 font-bold uppercase tracking-widest text-white shadow-lg shadow-blue-900/50 transition-all hover:-translate-y-0.5 hover:bg-blue-500 hover:shadow-blue-500/50 active:translate-y-0"
        >
          Create Room
        </button>
      </div>

      <div className="rounded-3xl border border-slate-700 bg-slate-800/95 p-4 shadow-xl shadow-slate-950/30">
        <h2 className="mb-3 text-lg font-semibold text-slate-100">Join a Match</h2>
        <div className="flex gap-2">
          <input
            type="text"
            value={roomCode}
            onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
            placeholder="ENTER CODE"
            maxLength={5}
            className="w-full rounded-lg border border-slate-500 bg-slate-900 px-4 py-2 text-center text-xl font-mono uppercase text-slate-100 transition-all placeholder:text-slate-400 focus:border-yellow-500 focus:outline-none focus:ring-1 focus:ring-yellow-500"
          />
        </div>
        <button
          onClick={handleJoinRoom}
          disabled={roomCode.length < 5}
          className="mt-4 w-full rounded-lg bg-emerald-600 px-4 py-3 font-bold uppercase tracking-widest text-white shadow-lg shadow-emerald-900/50 transition-all hover:-translate-y-0.5 hover:bg-emerald-500 hover:shadow-emerald-500/50 active:translate-y-0 disabled:transform-none disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500 disabled:shadow-none"
        >
          Join Race
        </button>
      </div>
    </div>
  );

  const renderWaitingPanel = () => (
    <div className="flex w-full flex-1 flex-col items-center justify-center space-y-4 py-6">
      <div className="text-sm font-semibold uppercase tracking-wider text-slate-400">Your Room</div>
      <div className="w-full rounded-2xl border-2 border-dashed border-slate-600 bg-slate-800 p-4 text-center font-mono text-4xl tracking-widest text-yellow-500 shadow-2xl">
        {currentRoom}
      </div>
      <div className="mt-2 text-center">
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Time Elapsed</div>
        <div className="text-2xl font-mono font-light tracking-wider text-slate-200">{timeText}</div>
      </div>
      <p className="mt-4 text-center text-sm text-slate-400">Waiting for opponent...</p>
    </div>
  );

  const renderRacePanel = () => (
    <div className="flex w-full flex-1 flex-col items-center space-y-4 pt-2">
      <h2 className="text-center text-lg font-bold text-slate-200">
        {status === 'finished' ? 'Match Finished' : 'Race in Progress'}
      </h2>
      <div className="-mt-3 text-xs font-mono text-slate-400">
        Room: <span className="font-bold text-yellow-500">{currentRoom}</span>
      </div>

      <div className="mt-2 flex w-full flex-col overflow-hidden rounded-xl border border-slate-700 bg-slate-800 shadow-xl">
        {participants.map((participant, idx) => (
          <div key={participant.id} className={`relative flex flex-col p-3 ${idx < participants.length - 1 ? 'border-b border-slate-700/50' : ''}`}>
            {role === participant.role && (
              <div className="absolute right-0 top-0 rounded-bl-lg bg-yellow-500 px-1.5 py-0.5 text-[8px] font-bold text-black">
                YOU
              </div>
            )}
            <div className="mb-1 flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-slate-400">{participant.role === 'host' ? 'Host' : 'Guest'}</span>
              <span className="text-lg font-mono font-light tracking-wider text-slate-100">
                {participant.finalTime ? formatTime(participant.finalTime) : timeText}
              </span>
            </div>
            <div className={`truncate text-[10px] font-bold uppercase ${
              participant.status?.includes('Accepted')
                ? 'text-green-400'
                : participant.status === 'Typing...'
                  ? 'normal-case text-slate-400'
                  : 'text-red-400'
            }`}
            >
              {participant.status || 'Connecting...'}
            </div>
          </div>
        ))}
      </div>

      {status === 'finished' && (
        <div className="mt-3 text-sm font-bold text-emerald-400">Match Ended!</div>
      )}
    </div>
  );

  const renderMainPanel = () => {
    if (status === 'idle') return renderIdlePanel();
    if (status === 'waiting' && role === 'host') return renderWaitingPanel();
    return renderRacePanel();
  };

  return (
    <div className="relative flex h-full w-full min-w-[760px] min-h-[500px] flex-col overflow-hidden bg-slate-950 text-white">
      <div className="flex h-full flex-1 flex-col overflow-y-auto bg-[radial-gradient(circle_at_top,_rgba(59,130,246,0.16),_transparent_32%),linear-gradient(180deg,_#0f172a_0%,_#020617_100%)] p-5 text-white">
        <div className="mb-4 flex shrink-0 items-center justify-between">
          <div className="flex items-center gap-3">
            {!isWidget && (
              <button onClick={handlePopout} title="Pop Out as Window (Draggable)" className="grid h-10 w-10 place-items-center rounded-2xl border border-yellow-400/30 bg-yellow-500/10 text-sm font-bold tracking-[0.18em] text-yellow-300 transition-colors hover:bg-yellow-500/20 active:scale-95">
                LS
              </button>
            )}
            {isWidget && (
              <button onClick={onMinimize} onPointerDown={(e) => e.stopPropagation()} title="Minimize to Widget" className="grid h-10 w-10 place-items-center rounded-2xl border border-slate-700 bg-slate-800 text-xl font-bold text-slate-300 transition-colors hover:border-slate-500 hover:text-white active:scale-95">
                -
              </button>
            )}
            <div 
               onPointerDown={isWidget ? onDragStart : undefined}
               className={isWidget ? "cursor-grab active:cursor-grabbing hover:bg-slate-800/50 px-3 py-1 -ml-2 rounded-xl transition-colors" : ""}
            >
              <h1 className="bg-gradient-to-r from-yellow-300 via-orange-400 to-amber-500 bg-clip-text text-2xl font-bold text-transparent flex items-center gap-3">
                LeetSync
                {isWidget && <span className="text-[9px] text-yellow-500/80 tracking-[0.2em] uppercase font-black bg-yellow-500/10 px-2 py-0.5 rounded">[ Drag ]</span>}
              </h1>
              <p className="text-xs text-slate-400">Race, track, and chat in one popup</p>
            </div>
          </div>
          {status !== 'idle' && (
            <button onClick={handleLeaveRoom} className="rounded-full border border-red-900/50 bg-red-500/10 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-red-400 transition-all hover:border-red-500 hover:bg-red-500/20 hover:text-red-300">
              Leave Room
            </button>
          )}
        </div>

        <div className="grid min-h-[470px] flex-1 grid-cols-12 gap-4">
          <div className={`${leftColumnClass} col-span-12 flex flex-col overflow-y-auto rounded-[28px] border border-slate-800 bg-slate-900/70 p-4`}>
            <div className="m-auto w-full max-w-lg">
              {renderMainPanel()}
            </div>
          </div>

          <div className={`${canChat ? 'col-span-5' : 'hidden'} col-span-12 flex min-h-0 flex-col rounded-[28px] border border-slate-800 bg-slate-900/80 p-4`}>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-100">Room Chat</h2>
                <p className="text-[11px] text-slate-400">
                  {currentRoom ? `Code ${currentRoom}` : 'Chat unlocks once you join a room'}
                </p>
              </div>
              <span className="rounded-full border border-slate-700 px-2 py-1 text-[10px] uppercase tracking-[0.2em] text-slate-300">
                {role || 'idle'}
              </span>
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto rounded-2xl border border-slate-800 bg-slate-950/70 p-3">
              {chatMessages.length === 0 ? (
                <div className="m-auto max-w-[220px] text-center text-sm text-slate-500">
                  Send quick notes, hints, or countdowns here while the match is running.
                </div>
              ) : (
                chatMessages.map((message) => {
                  const isOwn = message.senderRole === role;
                  return (
                    <div key={message.id} className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[85%] rounded-2xl px-3 py-2 ${
                        isOwn ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-100'
                      }`}
                      >
                        <div className="mb-1 flex items-center gap-2 text-[10px] uppercase tracking-wide text-slate-300/90">
                          <span>{message.senderRole === 'host' ? 'Host' : 'Guest'}</span>
                          <span>{formatChatTime(message.timestamp)}</span>
                        </div>
                        <div className="whitespace-pre-wrap break-words text-sm">{message.text}</div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="mt-3 flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSendChat();
                  }
                }}
                disabled={!canChat}
                maxLength={500}
                placeholder={canChat ? 'Type a message...' : 'Join a room to chat'}
                className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none transition-colors placeholder:text-slate-500 focus:border-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
              />
              <button
                onClick={handleSendChat}
                disabled={!canChat || !chatInput.trim()}
                className="rounded-2xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-300"
              >
                Send
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default AppShell;

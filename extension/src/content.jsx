import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

function formatTime(ms) {
    if (ms < 0) ms = 0;
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

function TimerWidget({ isExpanded, onExpand, onCollapse }) {
  const [status, setStatus] = useState('IDLE');
  const [timeText, setTimeText] = useState('--:--');
  const [roomState, setRoomState] = useState(null);
  const [role, setRole] = useState(null);
  const [customQn, setCustomQn] = useState('');
  const [showShuffleMenu, setShowShuffleMenu] = useState(false);

  useEffect(() => {
    let interval;

    const applySession = (session) => {
      if (!session?.roomCode) {
        setStatus('IDLE');
        setRole(null);
        setRoomState(null);
        return;
      }

      setRole(session.role);
      setRoomState(session.roomState || null);

      if ((session.status === 'racing' || session.status === 'finished') && session.matchStartTime) {
        setStatus(session.status === 'racing' ? 'RACING' : 'FINISHED');
        if (interval) clearInterval(interval);
        interval = setInterval(() => {
          setTimeText(formatTime(Date.now() - session.matchStartTime));
        }, 500);
      } else {
        setStatus('WAITING');
        setTimeText('00:00');
        if (interval) clearInterval(interval);
      }
    };

    const refreshSession = () => {
      chrome.runtime.sendMessage({ type: 'GET_TAB_SESSION' }, (response) => {
        applySession(response?.session || null);
      });
    };

    const storageListener = (_changes, namespace) => {
      if (namespace === 'local') {
        refreshSession();
      }
    };

    const extensionListener = (message) => {
      if (message.type === 'MATCH_ENDED' || message.type === 'RACE_STARTED' || message.type === 'OPPONENT_STATUS') {
        refreshSession();
      }
    };

    const handleMessage = (event) => {
      if (event.source !== window || !event.data?.type) return;
      if (event.data.type === 'LEETSYNC_SUBMIT_STATUS') {
        chrome.runtime.sendMessage({ type: 'SUBMIT_STATUS', status: event.data.payload }).catch(() => {});
      }
    };
    window.addEventListener('message', handleMessage);

    let typingTimeout;
    const handleTyping = (event) => {
      if (!event.target.closest('.monaco-editor, textarea, input')) return;
      if (!typingTimeout) {
        chrome.runtime.sendMessage({ type: 'SUBMIT_STATUS', status: 'Typing...' }).catch(() => {});
      } else {
        clearTimeout(typingTimeout);
      }
      typingTimeout = setTimeout(() => {
        typingTimeout = null;
      }, 3000);
    };
    document.addEventListener('keydown', handleTyping);

    refreshSession();
    chrome.storage.onChanged.addListener(storageListener);
    chrome.runtime.onMessage.addListener(extensionListener);

    return () => {
      window.removeEventListener('message', handleMessage);
      document.removeEventListener('keydown', handleTyping);
      chrome.storage.onChanged.removeListener(storageListener);
      chrome.runtime.onMessage.removeListener(extensionListener);
      if (interval) clearInterval(interval);
    };
  }, []);

  const handleChatSubmit = (e) => {
    if (e.key === 'Enter' && e.target.value.trim()) {
      chrome.runtime.sendMessage({ type: 'SEND_CHAT_MESSAGE', text: e.target.value.trim() });
      e.target.value = '';
    }
  };

  const handleRequestShuffle = () => {
    chrome.runtime.sendMessage({ type: 'REQUEST_SHUFFLE', customQuestion: customQn });
    setShowShuffleMenu(false);
    setCustomQn('');
  };

  const handleAcceptShuffle = () => chrome.runtime.sendMessage({ type: 'ACCEPT_SHUFFLE' });
  const handleDeclineShuffle = () => chrome.runtime.sendMessage({ type: 'DECLINE_SHUFFLE' });

  if (status === 'IDLE' || !roomState) return null;

  const participants = roomState.participants || [];
  const host = participants.find((participant) => participant.role === 'host');
  const guest = participants.find((participant) => participant.role === 'guest');
  const chatMessages = roomState.chatMessages || [];
  const shuffleStatus = roomState.shuffleStatus;

  return (
    <div className="bg-slate-900/95 backdrop-blur-md border border-slate-700 rounded-xl shadow-2xl text-white min-w-[280px] flex flex-col pointer-events-auto h-full w-full font-sans">
      {/* Tracker Header */}
      <div className="px-3 py-2 bg-slate-800/80 border-b border-slate-700 flex justify-between items-center rounded-t-xl group">
         <div className="flex items-center gap-1.5 pointer-events-none opacity-50 group-hover:opacity-100 transition-opacity">
           <span className="text-yellow-500 text-[10px] tracking-widest font-black uppercase">
             [::: Drag :::]
           </span>
         </div>
         <div className="flex items-center gap-2">
           <span className="text-[10px] font-mono font-bold text-yellow-500 bg-yellow-500/10 px-1.5 py-0.5 rounded border border-yellow-500/20">{roomState.roomCode || 'ROOM'}</span>
           <button onClick={() => setShowShuffleMenu(!showShuffleMenu)} onPointerDown={(e) => e.stopPropagation()} className="p-1 px-1.5 rounded bg-slate-700/50 hover:bg-slate-600 text-slate-300 text-[10px] font-bold uppercase cursor-pointer border border-slate-600">
             Shuffle
           </button>
           <button onClick={isExpanded ? onCollapse : onExpand} onPointerDown={(e) => e.stopPropagation()} className="px-2 py-1 rounded bg-blue-600/20 hover:bg-blue-600/40 text-blue-300 border border-blue-500/30 text-[10px] font-bold uppercase cursor-pointer transition-colors shadow-[0_0_10px_rgba(37,99,235,0.2)]">
             {isExpanded ? 'Minimize' : 'Chat'}
           </button>
         </div>
      </div>

      {showShuffleMenu && !shuffleStatus && (
        <div className="px-3 py-3 bg-slate-800 border-b border-slate-700">
          <div className="text-[10px] text-slate-400 mb-1 font-semibold uppercase tracking-wider">Request Shuffle</div>
          <div className="flex gap-2">
            <input 
              type="text" 
              placeholder="Custom LeetCode URL (Optional)" 
              value={customQn}
              onChange={(e) => setCustomQn(e.target.value)}
              onPointerDown={(e) => e.stopPropagation()}
              className="flex-1 bg-slate-900 border border-slate-600 rounded px-2 py-1 text-xs outline-none focus:border-yellow-500"
            />
            <button onClick={handleRequestShuffle} onPointerDown={(e) => e.stopPropagation()} className="bg-yellow-600 hover:bg-yellow-500 text-white text-xs px-2 py-1 rounded font-bold uppercase tracking-wider cursor-pointer">
              Go
            </button>
          </div>
        </div>
      )}

      {shuffleStatus && shuffleStatus.requestedBy === role && (
        <div className="px-3 py-2 bg-yellow-500/10 border-b border-yellow-500/20 text-center text-xs font-semibold text-yellow-500 animate-pulse">
          Waiting for opponent to accept shuffle...
        </div>
      )}

      {shuffleStatus && shuffleStatus.requestedBy !== role && (
        <div className="px-3 py-3 bg-blue-900/40 border-b border-blue-500/30 flex flex-col gap-2">
          <div className="text-xs text-center text-blue-200">
            Opponent requested a shuffle! {shuffleStatus.customQuestion && <span className="font-bold text-yellow-400 block mt-0.5">({shuffleStatus.customQuestion.title})</span>}
          </div>
          <div className="flex gap-2 w-full">
            <button onClick={handleAcceptShuffle} onPointerDown={(e) => e.stopPropagation()} className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold uppercase py-1.5 rounded cursor-pointer">Accept</button>
            <button onClick={handleDeclineShuffle} onPointerDown={(e) => e.stopPropagation()} className="flex-1 bg-red-900/50 hover:bg-red-800 border border-red-500/30 text-red-200 text-[10px] font-bold uppercase py-1.5 rounded cursor-pointer">Decline</button>
          </div>
        </div>
      )}

      <div className="flex flex-col flex-1 p-2 gap-2">
        {/* Host Row */}
        <div className={`p-2 rounded-lg relative border ${role === 'host' ? 'border-yellow-500/30 bg-slate-800/60' : 'border-slate-700 bg-slate-800/30'}`}>
           {role === 'host' && <div className="absolute top-0 right-0 bg-yellow-500 text-[8px] font-black tracking-wider text-black px-1.5 py-0.5 rounded-bl-lg rounded-tr-lg">YOU</div>}
           <div className="flex justify-between items-center mb-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Host</span>
              <span className="text-sm font-mono tracking-wider text-slate-100 font-semibold drop-shadow-md">
                 {host?.finalTime ? formatTime(host.finalTime) : timeText}
              </span>
           </div>
           <div className={`text-[10px] font-bold uppercase truncate tracking-wide ${host?.status?.includes('Accepted') ? 'text-emerald-400 shadow-emerald-500/50 drop-shadow' : (host?.status === 'Typing...' ? 'text-blue-400 normal-case italic' : 'text-rose-400')}`}>
              {host?.status === 'Typing...' ? 'typing...' : host?.status || 'Waiting...'}
           </div>
        </div>

        {/* Guest Row */}
        <div className={`p-2 rounded-lg relative border ${role === 'guest' ? 'border-yellow-500/30 bg-slate-800/60' : 'border-slate-700 bg-slate-800/30'}`}>
           {role === 'guest' && <div className="absolute top-0 right-0 bg-yellow-500 text-[8px] font-black tracking-wider text-black px-1.5 py-0.5 rounded-bl-lg rounded-tr-lg">YOU</div>}
           <div className="flex justify-between items-center mb-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Guest</span>
              <span className="text-sm font-mono tracking-wider text-slate-100 font-semibold drop-shadow-md">
                 {guest?.finalTime ? formatTime(guest.finalTime) : timeText}
              </span>
           </div>
           <div className={`text-[10px] font-bold uppercase truncate tracking-wide ${guest?.status?.includes('Accepted') ? 'text-emerald-400 shadow-emerald-500/50 drop-shadow' : (guest?.status === 'Typing...' ? 'text-blue-400 normal-case italic' : 'text-rose-400')}`}>
              {guest?.status === 'Typing...' ? 'typing...' : guest?.status || 'Waiting...'}
           </div>
        </div>

        {status === 'FINISHED' && (
           <div className="w-full text-center py-2 mt-1 rounded bg-emerald-900/40 text-emerald-400 text-[10px] font-bold uppercase tracking-widest border border-emerald-500/50 animate-pulse">
              RACE FINISHED!
           </div>
        )}
      </div>

      {isExpanded && (
        <div className="flex flex-col flex-1 border-t border-slate-700 bg-slate-950/90 backdrop-blur-3xl min-h-[220px] w-full rounded-b-xl overflow-hidden shadow-[inset_0_5px_15px_rgba(0,0,0,0.3)]">
          <div className="flex-1 overflow-y-auto p-3 space-y-3 max-h-[350px] scrollbar-thin scrollbar-thumb-slate-700">
             {chatMessages.length === 0 ? (
                <div className="text-center text-[11px] font-medium text-slate-500 mt-6 capitalize tracking-wide">
                  <span>Chat is empty.</span><br/>
                  <span className="opacity-70 text-[9px]">Send hints, notes, or countdowns here.</span>
                </div>
             ) : (
                chatMessages.map((msg) => {
                  const isMe = msg.senderRole === role;
                  return (
                   <div key={msg.id} className={`p-2.5 rounded-2xl text-[11px] leading-relaxed w-fit max-w-[85%] shadow-md ${isMe ? 'ml-auto bg-gradient-to-br from-blue-600 to-blue-700 border border-blue-500 text-white rounded-br-sm' : 'mr-auto bg-slate-800 border border-slate-700 text-slate-200 rounded-bl-sm'}`}>
                     <div className={`text-[8px] uppercase tracking-widest font-black mb-1 opacity-80 ${isMe ? 'text-blue-200' : 'text-slate-400'}`}>{msg.senderRole}</div>
                     <span className="break-words">{msg.text}</span>
                   </div>
                  )
                })
             )}
          </div>
          <div className="p-2 bg-slate-900 border-t border-slate-800">
            <input
               type="text"
               placeholder="Type a message..."
               onKeyDown={handleChatSubmit}
               onPointerDown={(e) => e.stopPropagation()}
               className="bg-slate-950 border border-slate-700 p-2.5 rounded-lg text-xs outline-none w-full text-slate-200 placeholder-slate-500 pointer-events-auto shrink-0 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all shadow-inner"
            />
          </div>
        </div>
      )}
    </div>
  );
}

function FloatingApp() {
  const [position, setPosition] = useState({ x: window.innerWidth - 300, y: window.innerHeight - 250 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [isExpanded, setIsExpanded] = useState(false);

  useEffect(() => {
    const handleWindowResize = () => {
      setPosition((prev) => ({
        x: Math.min(prev.x, window.innerWidth - 300),
        y: Math.min(prev.y, window.innerHeight - 250)
      }));
    };
    window.addEventListener('resize', handleWindowResize);
    return () => window.removeEventListener('resize', handleWindowResize);
  }, []);

  const handleDragStart = (e) => {
    setIsDragging(true);
    setDragOffset({ x: e.clientX - position.x, y: e.clientY - position.y });
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleDragMove = (e) => {
    if (isDragging) {
      let newX = e.clientX - dragOffset.x;
      let newY = e.clientY - dragOffset.y;
      newX = Math.max(-500, Math.min(newX, window.innerWidth - 100));
      newY = Math.max(0, Math.min(newY, window.innerHeight - 50));
      setPosition({ x: newX, y: newY });
    }
  };

  const handleDragEnd = (e) => {
    setIsDragging(false);
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  return (
    <div
      onPointerMove={handleDragMove}
      onPointerUp={handleDragEnd}
      onPointerCancel={handleDragEnd}
      style={{ left: position.x, top: position.y, touchAction: 'none', position: 'fixed', zIndex: 999999 }}
      className={`pointer-events-auto transition-none resize overflow-auto rounded-xl flex flex-col ${isExpanded ? 'w-[320px] h-min max-h-[600px] shadow-[0_0_40px_rgba(15,23,42,0.8)]' : 'w-min h-min shadow-2xl'} ${isDragging ? 'opacity-90 scale-[1.02] cursor-grabbing' : 'hover:shadow-3xl'}`}
    >
      <div 
        onPointerDown={handleDragStart}
        className={`absolute top-0 left-0 right-20 h-10 z-10 ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      />
      <TimerWidget isExpanded={isExpanded} onExpand={() => setIsExpanded(true)} onCollapse={() => setIsExpanded(false)} />
    </div>
  );
}

// Ensure the injection happens reliably even in SPA
function injectReact() {
  if (document.getElementById('leetsync-root')) return;

  const appDiv = document.createElement('div');
  appDiv.id = 'leetsync-root';
  appDiv.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:999999;';
  
  document.body.appendChild(appDiv);
  
  const root = createRoot(appDiv);
  root.render(<FloatingApp />);
}

const init = setInterval(() => {
  if (document.body) {
    clearInterval(init);
    injectReact();
    
    const observer = new MutationObserver(() => {
        if (!document.getElementById('leetsync-root')) {
            injectReact();
        }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }
}, 500);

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

function TimerWidget() {
  const [status, setStatus] = useState('IDLE');
  const [timeText, setTimeText] = useState('--:--');
  const [roomState, setRoomState] = useState(null);
  const [role, setRole] = useState(null);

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
      if (message.type === 'MATCH_ENDED' || message.type === 'RACE_STARTED') {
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

  if (status === 'IDLE' || !roomState) return null;

  const participants = roomState.participants || [];
  const host = participants.find((participant) => participant.role === 'host');
  const guest = participants.find((participant) => participant.role === 'guest');

  // Render Scoreboard
  return (
    <div className="fixed bottom-6 right-6 bg-slate-900/95 backdrop-blur-md border border-slate-700 rounded-xl shadow-2xl z-[999999] text-white w-64 overflow-hidden flex flex-col pointer-events-auto transition-all hover:scale-[1.02]">
      {/* Header */}
      <div className="px-3 py-2 bg-slate-800/80 border-b border-slate-700 flex justify-between items-center">
         <div className="flex items-center gap-1.5">
           <span className="text-yellow-500 text-sm">Race</span>
           <span className="text-xs font-bold text-slate-200">LIVE RACE</span>
         </div>
         <span className="text-[10px] font-mono font-bold text-yellow-500 bg-yellow-500/10 px-1.5 py-0.5 rounded">{roomState.roomCode || 'ROOM'}</span>
      </div>

      {/* Host Row */}
      <div className={`px-3 py-2 flex flex-col relative ${role === 'host' ? 'bg-slate-800/40' : ''}`}>
         {role === 'host' && <div className="absolute top-0 right-0 bg-yellow-500 text-[7px] font-bold text-black px-1 rounded-bl">YOU</div>}
         <div className="flex justify-between items-center">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Host</span>
            <span className="text-sm font-mono tracking-wider text-slate-100">
               {host?.finalTime ? formatTime(host.finalTime) : timeText}
            </span>
         </div>
         <div className={`text-[10px] font-bold uppercase truncate ${host?.status?.includes('Accepted') ? 'text-emerald-400' : (host?.status === 'Typing...' ? 'text-slate-400 normal-case' : 'text-red-400')}`}>
            {host?.status === 'Typing...' ? 'typing...' : host?.status || 'Waiting...'}
         </div>
      </div>

      {/* Divider */}
      <div className="h-px w-full bg-gradient-to-r from-transparent via-slate-700 to-transparent"></div>

      {/* Guest Row */}
      <div className={`px-3 py-2 flex flex-col relative ${role === 'guest' ? 'bg-slate-800/40' : ''}`}>
         {role === 'guest' && <div className="absolute top-0 right-0 bg-yellow-500 text-[7px] font-bold text-black px-1 rounded-bl">YOU</div>}
         <div className="flex justify-between items-center">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Guest</span>
            <span className="text-sm font-mono tracking-wider text-slate-100">
               {guest?.finalTime ? formatTime(guest.finalTime) : timeText}
            </span>
         </div>
         <div className={`text-[10px] font-bold uppercase truncate ${guest?.status?.includes('Accepted') ? 'text-emerald-400' : (guest?.status === 'Typing...' ? 'text-slate-400 normal-case' : 'text-red-400')}`}>
            {guest?.status === 'Typing...' ? 'typing...' : guest?.status || 'Waiting...'}
         </div>
      </div>

      {status === 'FINISHED' && (
         <div className="w-full text-center py-1.5 bg-emerald-900/80 text-emerald-400 text-[10px] font-bold uppercase tracking-widest border-t border-emerald-500/50 animate-pulse">
            RACE FINISHED!
         </div>
      )}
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
  root.render(<TimerWidget />);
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

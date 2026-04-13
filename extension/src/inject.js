const originalFetch = window.fetch;

window.fetch = async function(...args) {
  const response = await originalFetch.apply(this, args);
  const url = args[0] && typeof args[0] === 'string' ? args[0] : (args[0]?.url || '');
  
  if (url.includes('/submissions/') || url.includes('/check/') || url.includes('interpret_solution')) {
    try {
      const clone = response.clone();
      const data = await clone.json();
      if (data.state === 'SUCCESS' && data.status_msg) {
        window.postMessage({ type: 'LEETSYNC_SUBMIT_STATUS', payload: data.status_msg }, '*');
      }
    } catch (e) {}
  }
  return response;
};

// Also patch XHR because LeetCode sometimes uses legacy Axios requests for polling
const XHR = XMLHttpRequest.prototype;
const originalOpen = XHR.open;
const originalSend = XHR.send;

XHR.open = function(method, url) {
    this._url = url;
    return originalOpen.apply(this, arguments);
};

XHR.send = function() {
    this.addEventListener('load', function() {
        if (this._url && (this._url.includes('/submissions/') || this._url.includes('/check/') || this._url.includes('interpret_solution'))) {
            try {
                const data = JSON.parse(this.responseText);
                if (data.state === 'SUCCESS' && data.status_msg) {
                    window.postMessage({ type: 'LEETSYNC_SUBMIT_STATUS', payload: data.status_msg }, '*');
                }
            } catch (err) {}
        }
    });
    return originalSend.apply(this, arguments);
};

console.log('🔌 [LeetSync] Network interceptor attached to Fetch & XHR! Live status tracking enabled.');

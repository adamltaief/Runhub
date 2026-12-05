import React, { useState, useEffect, useRef } from 'react';
import { 
  Play, Square, RefreshCw, Terminal, Globe, 
  AlertTriangle, Server, ShieldCheck, FolderGit2, XCircle, CheckCircle2
} from 'lucide-react';

export default function App() {
  const [sessions, setSessions] = useState([]);
  const [repoUrl, setRepoUrl] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState(null);
  const [logs, setLogs] = useState([]);
  const [health, setHealth] = useState({ engine: 'docker', dockerAvailable: true, bind: '127.0.0.1' });
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('preview'); // preview | logs
  const logsEndRef = useRef(null);

  const popularRepos = [
    { name: 'MediGive Backend', url: 'https://github.com/adamltaief/MediGive-Backend' },
    { name: 'Vite React App', url: 'https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react' },
    { name: 'Hello World (Unknown/Failed test)', url: 'https://github.com/octocat/Hello-World' }
  ];

  const fetchSessions = async () => {
    try {
      const res = await fetch('/api/sessions');
      const data = await res.json();
      setSessions(data);
      if (!selectedSessionId && data.length > 0) {
        setSelectedSessionId(data[0].id);
      }
    } catch (e) {
      console.error('Failed to fetch sessions:', e);
    }
  };

  const fetchHealth = async () => {
    try {
      const res = await fetch('/api/health');
      const data = await res.json();
      setHealth(data);
    } catch (e) {}
  };

  useEffect(() => {
    fetchSessions();
    fetchHealth();
    const interval = setInterval(fetchSessions, 3000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!selectedSessionId) return;

    fetch(`/api/sessions/${selectedSessionId}/logs`)
      .then(res => res.json())
      .then(data => setLogs(data))
      .catch(() => setLogs([]));

    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${wsProtocol}//${window.location.host}/?sessionId=${selectedSessionId}`);

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'log') {
          setLogs(prev => [...prev, { message: msg.message, timestamp: msg.timestamp }]);
        } else if (msg.type === 'status') {
          setSessions(prev => prev.map(s => s.id === msg.session.id ? msg.session : s));
        }
      } catch (e) {}
    };

    return () => {
      ws.close();
    };
  }, [selectedSessionId]);

  useEffect(() => {
    if (activeTab === 'logs') {
      logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, activeTab]);

  const handleStartSession = async (e) => {
    e.preventDefault();
    if (!repoUrl.trim()) return;

    setLoading(true);
    try {
      const res = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repoUrl: repoUrl.trim() })
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Failed to start session');
      } else {
        setRepoUrl('');
        setSelectedSessionId(data.id);
        fetchSessions();
      }
    } catch (err) {
      alert('Error connecting to backend: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleStop = async (id) => {
    try {
      await fetch(`/api/sessions/${id}/stop`, { method: 'POST' });
      fetchSessions();
    } catch (e) {}
  };

  const handleRestart = async (id) => {
    try {
      await fetch(`/api/sessions/${id}/restart`, { method: 'POST' });
      fetchSessions();
    } catch (e) {}
  };

  const selectedSession = sessions.find(s => s.id === selectedSessionId);
  const activeCount = sessions.filter(s => ['cloning', 'installing', 'starting', 'running'].includes(s.status)).length;
  const isNative = health.engine === 'native' || !health.dockerAvailable;
  const isFailed = selectedSession?.status === 'failed';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {isNative ? (
        <div className="bg-red-600/90 text-white px-4 py-2 text-sm flex items-center justify-center gap-2 font-medium shadow-md">
          <AlertTriangle className="w-4 h-4 animate-pulse flex-shrink-0" />
          <span>Docker not found: code runs directly on this computer. Only run repos you trust.</span>
        </div>
      ) : (
        <div className="bg-emerald-600/20 border-b border-emerald-500/30 text-emerald-300 px-4 py-1.5 text-xs flex items-center justify-center gap-2 font-medium">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Docker sandbox active (Isolated 1 CPU, 1 GB RAM, strict network containerization)</span>
        </div>
      )}

      {/* Top Navbar */}
      <header className="border-b border-slate-800 bg-slate-900/60 backdrop-blur px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="bg-indigo-600 text-white p-2 rounded-xl shadow-lg shadow-indigo-500/20">
            <Server className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white flex items-center gap-2">
              RunHub <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">Engine v1.0</span>
            </h1>
            <p className="text-xs text-slate-400">Secure Instant Developer Sandbox Runner</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-xs bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-700">
            {!isNative ? (
              <>
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span className="text-slate-300">Engine: <strong className="text-emerald-400 uppercase">Docker</strong></span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                <span className="text-slate-300">Engine: <strong className="text-amber-400 uppercase">Native</strong></span>
              </>
            )}
          </div>

          <div className="text-xs bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-700 text-slate-300">
            Active Sessions: <strong className="text-indigo-400">{activeCount} / 3</strong>
          </div>
        </div>
      </header>

      {/* Main Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar */}
        <aside className="w-96 border-r border-slate-800 bg-slate-900/40 flex flex-col">
          <div className="p-4 border-b border-slate-800">
            <form onSubmit={handleStartSession} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase mb-1">GitHub Repository URL</label>
                <div className="relative">
                  <FolderGit2 className="absolute left-3 top-2.5 w-4 h-4 text-slate-500" />
                  <input
                    type="text"
                    value={repoUrl}
                    onChange={(e) => setRepoUrl(e.target.value)}
                    placeholder="https://github.com/user/repo"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <span className="text-[11px] text-slate-500 w-full mb-0.5 font-medium">Quick Starters:</span>
                {popularRepos.map((r, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setRepoUrl(r.url)}
                    className="text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-300 px-2 py-1 rounded border border-slate-700 transition"
                  >
                    + {r.name}
                  </button>
                ))}
              </div>

              <button
                type="submit"
                disabled={loading || activeCount >= 3}
                className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium py-2 rounded-lg text-sm shadow-lg shadow-indigo-600/20 transition flex items-center justify-center gap-2"
              >
                <Play className="w-4 h-4 fill-current" />
                Launch Sandbox
              </button>
            </form>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-2">
            <h2 className="text-xs font-semibold text-slate-400 uppercase mb-2">Active & Recent Sandboxes</h2>
            {sessions.length === 0 ? (
              <div className="text-center py-10 text-slate-500 text-sm">
                No sessions yet. Launch a repository above.
              </div>
            ) : (
              sessions.map((s) => {
                const isSelected = s.id === selectedSessionId;
                const isRunning = s.status === 'running';
                const isError = s.status === 'error' || s.status === 'failed';
                const isBusy = ['cloning', 'installing', 'starting'].includes(s.status);

                return (
                  <div
                    key={s.id}
                    onClick={() => setSelectedSessionId(s.id)}
                    className={`p-3 rounded-xl border transition cursor-pointer flex flex-col gap-2 ${
                      isSelected 
                        ? 'bg-indigo-950/40 border-indigo-500/50 shadow-md' 
                        : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono font-bold text-slate-300 truncate max-w-[200px]" title={s.repo_url}>
                        {s.repo_url.replace('https://github.com/', '')}
                      </span>
                      <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${
                        isRunning ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                        isError ? 'bg-red-500/20 text-red-400 border border-red-500/30' :
                        isBusy ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30 animate-pulse' :
                        'bg-slate-800 text-slate-400'
                      }`}>
                        {s.status}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>Port: <strong className="text-white">{s.port || 'N/A'}</strong></span>
                      <div className="flex items-center gap-1">
                        {isRunning && (
                          <button
                            onClick={(e) => { e.stopPropagation(); window.open(`/preview/${s.id}`, '_blank'); }}
                            className="p-1.5 hover:bg-slate-800 text-indigo-400 rounded transition"
                            title="Open Preview"
                          >
                            <Globe className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={(e) => { e.stopPropagation(); handleRestart(s.id); }}
                          className="p-1.5 hover:bg-slate-800 text-slate-300 rounded transition"
                          title="Restart"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); handleStop(s.id); }}
                          className="p-1.5 hover:bg-slate-800 text-red-400 rounded transition"
                          title="Stop"
                        >
                          <Square className="w-3.5 h-3.5 fill-current" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Main Panel */}
        <main className="flex-1 flex flex-col bg-slate-900/20 overflow-hidden">
          {selectedSession ? (
            <>
              <div className="border-b border-slate-800 bg-slate-900/60 px-6 py-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setActiveTab('preview')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition ${
                      activeTab === 'preview' 
                        ? 'bg-indigo-600 text-white shadow' 
                        : 'text-slate-400 hover:text-white hover:bg-slate-800'
                    }`}
                  >
                    <Globe className="w-4 h-4" />
                    Preview
                  </button>
                  <button
                    onClick={() => setActiveTab('logs')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition ${
                      activeTab === 'logs' 
                        ? 'bg-indigo-600 text-white shadow' 
                        : 'text-slate-400 hover:text-white hover:bg-slate-800'
                    }`}
                  >
                    <Terminal className="w-4 h-4" />
                    Console Logs
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-400">Preview Proxy URL:</span>
                  <a
                    href={`/preview/${selectedSession.id}/`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-indigo-400 hover:underline font-mono bg-indigo-950/60 px-2.5 py-1 rounded border border-indigo-500/30 flex items-center gap-1"
                  >
                    /preview/{selectedSession.id}/
                    <Globe className="w-3 h-3" />
                  </a>
                </div>
              </div>

              <div className="flex-1 relative overflow-hidden flex flex-col">
                {activeTab === 'preview' ? (
                  selectedSession.status === 'running' ? (
                    <div className="flex-1 flex flex-col bg-slate-950">
                      <iframe
                        src={`/preview/${selectedSession.id}/`}
                        className="w-full flex-1 border-0 bg-white"
                        title="Sandbox Preview"
                      />
                    </div>
                  ) : isFailed ? (
                    <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
                      <div className="bg-slate-900 border border-slate-800 p-8 rounded-2xl max-w-lg space-y-4 shadow-xl text-left">
                        <div className="flex items-center gap-3 text-red-400">
                          <XCircle className="w-8 h-8 flex-shrink-0" />
                          <h3 className="text-base font-bold uppercase tracking-wider text-white">Project Type Unknown / Failed</h3>
                        </div>
                        <p className="text-xs text-slate-300">
                          {selectedSession.error || 'package.json or python entry points were not detected in the repository.'}
                        </p>
                        <div className="border-t border-slate-800 pt-3 space-y-3">
                          <p className="text-[11px] text-slate-400">Provide custom build/start commands to retry this repository:</p>
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-400 uppercase mb-1">Custom Install Command</label>
                            <input 
                              type="text" 
                              placeholder="e.g. npm install"
                              className="w-full bg-slate-950 border border-slate-700 rounded px-3 py-1.5 text-xs text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-400 uppercase mb-1">Custom Start Command</label>
                            <input 
                              type="text" 
                              placeholder="e.g. npm start or node server.js"
                              className="w-full bg-slate-950 border border-slate-700 rounded px-3 py-1.5 text-xs text-white"
                            />
                          </div>
                          <button
                            onClick={() => handleRestart(selectedSession.id)}
                            className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium py-2 rounded text-xs transition"
                          >
                            Retry with Custom Commands
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
                      <div className="bg-slate-900 border border-slate-800 p-8 rounded-2xl max-w-md space-y-4 shadow-xl">
                        <RefreshCw className="w-12 h-12 text-indigo-500 mx-auto animate-spin" />
                        <h3 className="text-base font-bold text-white uppercase tracking-wider">
                          Session Status: {selectedSession.status}
                        </h3>
                        <p className="text-xs text-slate-400">
                          Sandbox is setting up or starting up. Check console logs for live progress.
                        </p>
                        <button
                          onClick={() => setActiveTab('logs')}
                          className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-4 py-2 rounded-lg text-xs font-medium border border-slate-700 transition"
                        >
                          View Live Logs
                        </button>
                      </div>
                    </div>
                  )
                ) : (
                  <div className="flex-1 bg-slate-950 p-4 font-mono text-xs overflow-y-auto space-y-1">
                    {logs.length === 0 ? (
                      <div className="text-slate-600">Waiting for logs...</div>
                    ) : (
                      logs.map((log, i) => (
                        <div key={i} className="text-slate-300 flex gap-3">
                          <span className="text-slate-600 select-none">{new Date(log.timestamp).toLocaleTimeString()}</span>
                          <span className="flex-1 whitespace-pre-wrap">{log.message}</span>
                        </div>
                      ))
                    )}
                    <div ref={logsEndRef} />
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-500 p-6 text-center">
              <Server className="w-16 h-16 stroke-1 mb-3 text-slate-700" />
              <h2 className="text-base font-semibold text-slate-300">No Session Selected</h2>
              <p className="text-xs text-slate-500 max-w-sm mt-1">
                Choose an existing session from the sidebar or launch a new sandbox to get started.
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

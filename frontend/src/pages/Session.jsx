import React, { useEffect, useState, useRef } from 'react'
import { useParams, Link } from 'react-router-dom'
import {
  Square,
  RotateCw,
  ExternalLink,
  Terminal,
  Monitor,
  Clock,
  AlertCircle,
  Loader2,
  ChevronLeft,
  Copy,
  Check
} from 'lucide-react'

export default function Session() {
  const { id: sessionId } = useParams();
  const [session, setSession] = useState(null);
  const [logs, setLogs] = useState([]);
  const [status, setStatus] = useState('cloning');
  const [error, setError] = useState(null);
  const [port, setPort] = useState(null);
  const [activeTab, setActiveTab] = useState('preview'); // 'preview' | 'logs'
  const [copied, setCopied] = useState(false);
  const [timeLeft, setTimeLeft] = useState(1800); // 30 minutes in seconds

  const logEndRef = useRef(null);
  const wsRef = useRef(null);

  // Auto-scroll logs
  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  // Fetch initial session info
  useEffect(() => {
    fetch(`/api/session/${sessionId}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.error) {
          setError(data.error);
        } else {
          setSession(data);
          setStatus(data.status);
          setPort(data.port);
          if (data.error) setError(data.error);
        }
      })
      .catch((err) => setError(err.message));
  }, [sessionId]);

  // WebSocket connection for live logs and status updates (Directly connect to backend port 5000 in dev)
  useEffect(() => {
    const isDev = window.location.port === '3000';
    const wsHost = isDev ? `${window.location.hostname}:5000` : window.location.host;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${wsHost}/ws?sessionId=${sessionId}`;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'log') {
          setLogs((prev) => [...prev, data.message]);
        } else if (data.type === 'status') {
          setStatus(data.status);
          if (data.error) setError(data.error);
          if (data.port) setPort(data.port);
        }
      } catch (e) {}
    };

    return () => {
      ws.close();
    };
  }, [sessionId]);

  // Countdown timer for 30 min auto-shutdown
  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleStop = async () => {
    await fetch(`/api/session/${sessionId}/stop`, { method: 'POST' });
    setStatus('stopped');
  };

  const handleRestart = async () => {
    setStatus('starting');
    setLogs([]);
    setError(null);
    await fetch(`/api/session/${sessionId}/restart`, { method: 'POST' });
  };

  const copyPreviewUrl = () => {
    const url = `${window.location.origin}/preview/${sessionId}/`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const previewUrl = `/preview/${sessionId}/`;

  return (
    <div className="flex-1 flex flex-col h-[calc(100vh-4rem)] overflow-hidden bg-slate-950">
      {/* Top Session Bar */}
      <div className="border-b border-slate-800 bg-slate-900/80 px-4 py-3 flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </Link>

          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm text-slate-100 font-mono">
                {session ? session.repo_url.replace('https://github.com/', '') : 'Loading session...'}
              </span>
              <StatusBadge status={status} />
            </div>
            <div className="text-xs text-slate-500 flex items-center gap-3 mt-0.5 font-mono">
              <span>ID: {sessionId}</span>
              {session?.branch && <span>Branch: {session.branch}</span>}
              {session?.project_type && <span>Type: {session.project_type}</span>}
            </div>
          </div>
        </div>

        {/* Action Controls & Countdown */}
        <div className="flex items-center gap-3">
          {/* Auto shutdown timer */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-400 text-xs font-mono">
            <Clock className="w-3.5 h-3.5 text-blue-400" />
            <span>Auto-Shutdown: <strong className="text-slate-200">{formatTime(timeLeft)}</strong></span>
          </div>

          <button
            onClick={handleRestart}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <RotateCw className="w-3.5 h-3.5" /> Restart
          </button>

          <button
            onClick={handleStop}
            disabled={status === 'stopped'}
            className="px-3 py-1.5 rounded-lg bg-red-600/20 hover:bg-red-600/30 border border-red-500/30 text-red-300 disabled:opacity-40 text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <Square className="w-3.5 h-3.5 fill-red-400 text-red-400" /> Stop
          </button>
        </div>
      </div>

      {/* Main Split Layout: Controls + View Switcher */}
      <div className="flex-1 flex flex-col md:flex-row min-h-0">
        {/* Left Side: Terminal Logs */}
        <div
          className={`flex-1 flex flex-col border-r border-slate-800 bg-slate-950 ${
            activeTab === 'logs' ? 'flex' : 'hidden md:flex'
          } ${activeTab === 'logs' ? 'w-full' : 'md:w-1/2'}`}
        >
          <div className="border-b border-slate-800 bg-slate-900/40 px-4 py-2 flex items-center justify-between text-xs font-medium text-slate-400">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-blue-400" />
              <span>Console Logs</span>
            </div>
            <span className="text-slate-500 font-mono text-[11px]">{logs.length} entries</span>
          </div>

          <div className="flex-1 p-4 font-mono text-xs overflow-y-auto space-y-1 selection:bg-blue-500 selection:text-white">
            {logs.length === 0 ? (
              <div className="text-slate-600 italic py-4">Waiting for engine logs...</div>
            ) : (
              logs.map((log, index) => (
                <div key={index} className="text-slate-300 whitespace-pre-wrap leading-relaxed">
                  {log}
                </div>
              ))
            )}
            {error && (
              <div className="p-3 my-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 font-mono text-xs">
                [ERROR] {error}
              </div>
            )}
            <div ref={logEndRef} />
          </div>
        </div>

        {/* Right Side: Live App Preview Frame */}
        <div
          className={`flex-1 flex flex-col bg-slate-900/30 ${
            activeTab === 'preview' ? 'flex' : 'hidden md:flex'
          } ${activeTab === 'preview' ? 'w-full' : 'md:w-1/2'}`}
        >
          <div className="border-b border-slate-800 bg-slate-900/60 px-4 py-2 flex items-center justify-between">
            <div className="flex items-center gap-2 flex-1 max-w-xl">
              <Monitor className="w-4 h-4 text-emerald-400" />
              <div className="flex-1 bg-slate-950 border border-slate-800 rounded-md px-3 py-1 flex items-center justify-between text-xs text-slate-400 font-mono">
                <span className="truncate">{window.location.origin}/preview/{sessionId}/</span>
                <button
                  onClick={copyPreviewUrl}
                  className="p-1 hover:text-white transition-colors"
                  title="Copy URL"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <a
              href={previewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-3 px-3 py-1 rounded-md bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-blue-300 text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              <span>Open in new tab</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="flex-1 relative bg-slate-950">
            {status === 'running' ? (
              <iframe
                src={previewUrl}
                title="App Preview"
                className="w-full h-full border-0 bg-white"
              />
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-slate-950/90 backdrop-blur-sm z-10">
                {status === 'failed' ? (
                  <div className="space-y-3">
                    <AlertCircle className="w-12 h-12 text-red-400 mx-auto" />
                    <h3 className="text-lg font-bold text-slate-200">Sandbox Failed to Start</h3>
                    <p className="text-sm text-slate-400 max-w-md">{error || 'Check the console logs on the left for details.'}</p>
                    <button
                      onClick={handleRestart}
                      className="mt-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold"
                    >
                      Try Again
                    </button>
                  </div>
                ) : status === 'stopped' ? (
                  <div className="space-y-3">
                    <Square className="w-12 h-12 text-slate-600 mx-auto fill-slate-700" />
                    <h3 className="text-lg font-bold text-slate-300">Sandbox Stopped</h3>
                    <p className="text-sm text-slate-500">The server process for this session has been terminated.</p>
                    <button
                      onClick={handleRestart}
                      className="mt-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold"
                    >
                      Restart Session
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <Loader2 className="w-10 h-10 text-blue-500 animate-spin mx-auto" />
                    <div>
                      <h3 className="text-base font-semibold text-slate-200 capitalize">
                        {status === 'cloning' && 'Cloning repository...'}
                        {status === 'installing' && 'Installing dependencies...'}
                        {status === 'starting' && 'Starting dev server...'}
                      </h3>
                      <p className="text-xs text-slate-500 mt-1">Live preview will automatically embed here once ready.</p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Tab Switcher Footer */}
      <div className="md:hidden border-t border-slate-800 bg-slate-900 flex">
        <button
          onClick={() => setActiveTab('preview')}
          className={`flex-1 py-3 text-xs font-medium flex items-center justify-center gap-2 ${
            activeTab === 'preview' ? 'bg-slate-800 text-blue-400 border-t-2 border-blue-500' : 'text-slate-400'
          }`}
        >
          <Monitor className="w-4 h-4" /> Live Preview
        </button>
        <button
          onClick={() => setActiveTab('logs')}
          className={`flex-1 py-3 text-xs font-medium flex items-center justify-center gap-2 ${
            activeTab === 'logs' ? 'bg-slate-800 text-blue-400 border-t-2 border-blue-500' : 'text-slate-400'
          }`}
        >
          <Terminal className="w-4 h-4" /> Console Logs
        </button>
      </div>
    </div>
  )
}

function StatusBadge({ status }) {
  const statusStyles = {
    running: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
    cloning: 'bg-blue-500/10 text-blue-400 border-blue-500/30',
    installing: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/30',
    starting: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
    failed: 'bg-red-500/10 text-red-400 border-red-500/30',
    stopped: 'bg-slate-800 text-slate-400 border-slate-700'
  };

  return (
    <span
      className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border capitalize flex items-center gap-1.5 ${
        statusStyles[status] || statusStyles.stopped
      }`}
    >
      {status === 'running' && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>}
      {status === 'cloning' || status === 'installing' || status === 'starting' ? (
        <Loader2 className="w-3 h-3 animate-spin" />
      ) : null}
      {status}
    </span>
  );
}

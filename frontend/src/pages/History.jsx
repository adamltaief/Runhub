import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { History as HistoryIcon, Play, Clock, ArrowRight, Loader2, GitBranch } from 'lucide-react'

export default function History() {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    fetch('/api/history')
      .then((res) => res.json())
      .then((data) => {
        setHistory(Array.isArray(data) ? data : []);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Failed to load history:', err);
        setLoading(false);
      });
  }, []);

  const handleRunAgain = async (item) => {
    try {
      const res = await fetch('/api/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repoUrl: item.repo_url,
          branch: item.branch
        })
      });
      const data = await res.json();
      if (data.sessionId) {
        navigate(`/session/${data.sessionId}`);
      }
    } catch (err) {
      alert('Failed to restart session: ' + err.message);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-10 flex-1 w-full">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white flex items-center gap-3">
            <HistoryIcon className="w-7 h-7 text-blue-400" />
            <span>Execution History</span>
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Recent sandbox runs executed from this browser session.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 text-slate-500 gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
          <p className="text-sm">Loading execution history...</p>
        </div>
      ) : history.length === 0 ? (
        <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-12 text-center">
          <Clock className="w-12 h-12 text-slate-600 mx-auto mb-3" />
          <h3 className="text-lg font-semibold text-slate-300">No Run History Yet</h3>
          <p className="text-sm text-slate-500 max-w-sm mx-auto mt-1 mb-6">
            Paste a GitHub repository link on the homepage to create your first isolated sandbox.
          </p>
          <button
            onClick={() => navigate('/')}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs rounded-xl shadow-lg shadow-blue-600/20 transition-all inline-flex items-center gap-2"
          >
            <Play className="w-3.5 h-3.5 fill-white" />
            <span>Run a Repository</span>
          </button>
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="divide-y divide-slate-800/80">
            {history.map((item) => (
              <div
                key={item.id}
                className="p-5 hover:bg-slate-800/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="font-semibold text-sm text-slate-100 font-mono truncate max-w-md">
                      {item.repo_url.replace('https://github.com/', '')}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border capitalize ${
                      item.status === 'running' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' :
                      item.status === 'failed' ? 'bg-red-500/10 text-red-400 border-red-500/30' :
                      'bg-slate-800 text-slate-400 border-slate-700'
                    }`}>
                      {item.status}
                    </span>
                  </div>

                  <div className="flex items-center gap-4 text-xs text-slate-400 font-mono flex-wrap">
                    {item.branch && (
                      <span className="flex items-center gap-1">
                        <GitBranch className="w-3 h-3 text-slate-500" /> {item.branch}
                      </span>
                    )}
                    {item.project_type && (
                      <span className="text-slate-500">
                        Type: {item.project_type}
                      </span>
                    )}
                    <span className="text-slate-500">
                      Ran {new Date(item.created_at).toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <button
                    onClick={() => navigate(`/session/${item.id}`)}
                    className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  >
                    <span>View Session</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>

                  <button
                    onClick={() => handleRunAgain(item)}
                    className="px-3.5 py-2 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-blue-300 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  >
                    <Play className="w-3.5 h-3.5 fill-blue-300" />
                    <span>Run Again</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

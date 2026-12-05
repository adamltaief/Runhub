import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Play, GitBranch, Key, Plus, Trash2, ArrowRight, Code2, Cpu, Sparkles } from 'lucide-react'

export default function Home() {
  const navigate = useNavigate();
  const [repoUrl, setRepoUrl] = useState('');
  const [branch, setBranch] = useState('');
  const [githubToken, setGithubToken] = useState('');
  const [envVars, setEnvVars] = useState([{ key: '', value: '' }]);
  const [customInstall, setCustomInstall] = useState('');
  const [customStart, setCustomStart] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleAddEnv = () => {
    setEnvVars([...envVars, { key: '', value: '' }]);
  };

  const handleRemoveEnv = (index) => {
    setEnvVars(envVars.filter((_, i) => i !== index));
  };

  const handleEnvChange = (index, field, val) => {
    const updated = [...envVars];
    updated[index][field] = val;
    setEnvVars(updated);
  };

  const validateUrl = (url) => {
    try {
      const parsed = new URL(url);
      if (parsed.hostname !== 'github.com') return false;
      const parts = parsed.pathname.split('/').filter(Boolean);
      return parts.length >= 2;
    } catch {
      return false;
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!repoUrl.trim()) {
      setError('Please enter a GitHub repository URL.');
      return;
    }

    if (!validateUrl(repoUrl.trim())) {
      setError('Invalid URL. Only valid public or private GitHub repository URLs (https://github.com/user/repo) are allowed.');
      return;
    }

    setLoading(true);

    const formattedEnv = {};
    envVars.forEach(item => {
      if (item.key.trim()) {
        formattedEnv[item.key.trim()] = item.value;
      }
    });

    try {
      const res = await fetch('/api/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repoUrl: repoUrl.trim(),
          branch: branch.trim() || undefined,
          githubToken: githubToken.trim() || undefined,
          envVars: formattedEnv,
          customInstall: customInstall.trim() || undefined,
          customStart: customStart.trim() || undefined
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to start sandbox session.');
      }

      navigate(`/session/${data.sessionId}`);
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-12 flex-1 flex flex-col justify-center">
      {/* Hero Section */}
      <div className="text-center space-y-4 mb-10">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-semibold uppercase tracking-wider">
          <Sparkles className="w-3.5 h-3.5" /> Zero-Setup Cloud Sandbox
        </div>
        <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-white">
          Run any GitHub repo <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-indigo-400">instantly</span>
        </h1>
        <p className="text-slate-400 max-w-2xl mx-auto text-base sm:text-lg">
          Paste a repository link below. RunHub clones, builds, detects frameworks (Vite, React, Express, Flask, Streamlit), and streams live output right in your browser.
        </p>
      </div>

      {/* Main Input Card */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-2xl relative">
        <form onSubmit={handleSubmit} className="space-y-6">
          {error && (
            <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm flex items-center justify-between">
              <span>{error}</span>
            </div>
          )}

          {/* GitHub URL Input */}
          <div>
            <label className="block text-sm font-semibold text-slate-200 mb-2">
              GitHub Repository URL <span className="text-red-400">*</span>
            </label>
            <div className="relative">
              <input
                type="text"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                placeholder="https://github.com/vitejs/vite-plugin-react"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3.5 text-slate-100 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 font-mono text-sm transition-all"
                required
              />
              <button
                type="submit"
                disabled={loading}
                className="absolute right-2 top-2 bottom-2 px-6 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50 text-white font-semibold rounded-lg shadow-md hover:shadow-blue-500/25 transition-all flex items-center gap-2 text-sm"
              >
                {loading ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-white" />
                    <span>Run</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Secondary Fields Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1 flex items-center gap-1.5">
                <GitBranch className="w-3.5 h-3.5 text-slate-500" /> Branch (Optional)
              </label>
              <input
                type="text"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                placeholder="main or feature-branch"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1 flex items-center gap-1.5">
                <Key className="w-3.5 h-3.5 text-slate-500" /> GitHub Token (Private repos, never stored)
              </label>
              <input
                type="password"
                value={githubToken}
                onChange={(e) => setGithubToken(e.target.value)}
                placeholder="ghp_xxxxxxxxxxxx"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500 font-mono"
              />
            </div>
          </div>

          {/* Toggle Advanced */}
          <div className="border-t border-slate-800/80 pt-4">
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="text-xs font-semibold text-blue-400 hover:text-blue-300 transition-colors flex items-center gap-1.5"
            >
              <span>{showAdvanced ? 'Hide Advanced Options' : '+ Custom Environment Variables & Commands'}</span>
            </button>

            {showAdvanced && (
              <div className="mt-4 space-y-4 bg-slate-950/50 p-4 rounded-xl border border-slate-800/60">
                {/* Env Vars */}
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-2">Environment Variables</label>
                  <div className="space-y-2">
                    {envVars.map((env, i) => (
                      <div key={i} className="flex gap-2 items-center">
                        <input
                          type="text"
                          placeholder="KEY (e.g. NODE_ENV)"
                          value={env.key}
                          onChange={(e) => handleEnvChange(i, 'key', e.target.value)}
                          className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-200"
                        />
                        <input
                          type="text"
                          placeholder="VALUE"
                          value={env.value}
                          onChange={(e) => handleEnvChange(i, 'value', e.target.value)}
                          className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-200"
                        />
                        {envVars.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveEnv(i)}
                            className="p-1.5 text-slate-500 hover:text-red-400 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={handleAddEnv}
                      className="text-xs text-slate-400 hover:text-white flex items-center gap-1 mt-1 font-medium"
                    >
                      <Plus className="w-3 h-3" /> Add Variable
                    </button>
                  </div>
                </div>

                {/* Custom commands */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">Custom Install Command</label>
                    <input
                      type="text"
                      placeholder="e.g. npm install --legacy-peer-deps"
                      value={customInstall}
                      onChange={(e) => setCustomInstall(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">Custom Start Command</label>
                    <input
                      type="text"
                      placeholder="e.g. node server.js"
                      value={customStart}
                      onChange={(e) => setCustomStart(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-slate-200"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </form>
      </div>

      {/* Feature Highlights */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-12">
        <div className="bg-slate-900/40 border border-slate-800/60 rounded-xl p-5">
          <Code2 className="w-6 h-6 text-blue-400 mb-3" />
          <h3 className="font-semibold text-slate-200 text-sm mb-1">Auto Detection</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Detects Vite, React, Express, Python Flask/FastAPI, Streamlit, and static sites automatically.
          </p>
        </div>
        <div className="bg-slate-900/40 border border-slate-800/60 rounded-xl p-5">
          <Cpu className="w-6 h-6 text-indigo-400 mb-3" />
          <h3 className="font-semibold text-slate-200 text-sm mb-1">Isolated Sandbox</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Every workspace runs inside an isolated environment with resource limits and auto-shutdown timers.
          </p>
        </div>
        <div className="bg-slate-900/40 border border-slate-800/60 rounded-xl p-5">
          <ArrowRight className="w-6 h-6 text-emerald-400 mb-3" />
          <h3 className="font-semibold text-slate-200 text-sm mb-1">Live WebSocket Logs & Preview</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Watch build and server logs live in real time, then interact with the app right in the embedded preview.
          </p>
        </div>
      </div>
    </div>
  )
}

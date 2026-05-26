"use client";

import { useState, useRef, useCallback } from "react";
import { GitCommit, Copy, Check, RotateCcw, Sparkles, FileText, BarChart3, Zap, Tag, ArrowRight } from "lucide-react";

interface ProcessedData {
  linesChanged: number; added: number; removed: number; filesChanged: number;
  type: string; scope: string | null; hasConventional: boolean; hasEmoji: boolean;
  hasBreaking: boolean; complexity: string;
}

const SAMPLE_DIFF = `diff --git a/src/auth/login.ts b/src/auth/login.ts
--- a/src/auth/login.ts
+++ b/src/auth/login.ts
@@ -1,8 +1,12 @@
-import { login } from './api';
+import { login, validateToken } from './api';
+import { RateLimiter } from '../utils/rate-limiter';
 
-export async function handleLogin(email: string, password: string) {
-  const result = await login(email, password);
-  return result;
+const limiter = new RateLimiter({ maxAttempts: 5, windowMs: 60000 });
+
+export async function handleLogin(email: string, password: string) {
+  if (!limiter.check(email)) throw new Error('Rate limit exceeded');
+  const result = await login(email, password);
+  if (!result.token) throw new Error('Authentication failed');
+  await validateToken(result.token);
+  return { ...result, authenticated: true };
}`;

const TYPE_COLORS: Record<string, string> = {
  feat: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  fix: "bg-red-500/15 text-red-400 border-red-500/30",
  refactor: "bg-blue-500/15 text-blue-400 border-blue-500/30",
  docs: "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
  test: "bg-purple-500/15 text-purple-400 border-purple-500/30",
  style: "bg-pink-500/15 text-pink-400 border-pink-500/30",
  chore: "bg-slate-500/15 text-slate-400 border-slate-500/30",
  BREAKING: "bg-red-600/20 text-red-300 border-red-500/50",
};

export default function Home() {
  const [diff, setDiff] = useState("");
  const [processed, setProcessed] = useState<ProcessedData | null>(null);
  const [aiResult, setAiResult] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<"analysis" | "generate">("analysis");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleProcess = useCallback(async () => {
    if (!diff.trim()) return;
    setIsProcessing(true);
    setAiResult("");
    try {
      const res = await fetch("/api/process", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ input: diff }) });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setProcessed(data.processed);
    } catch (err) { console.error(err); }
    finally { setIsProcessing(false); }
  }, [diff]);

  const handleGenerate = useCallback(async () => {
    if (!diff.trim() || !processed) return;
    setIsGenerating(true);
    setAiResult("");
    setActiveTab("generate");
    try {
      const analysisSummary = `Type: ${processed.type}, Files: ${processed.filesChanged}, Lines: +${processed.added}/-${processed.removed}, Complexity: ${processed.complexity}`;
      const res = await fetch("/api/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ input: diff, analysis: analysisSummary }) });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error); }
      const reader = res.body?.getReader();
      if (!reader) return;
      const decoder = new TextDecoder();
      let full = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        full += decoder.decode(value, { stream: true });
        setAiResult(full);
      }
    } catch (err) { setAiResult(`Error: ${err instanceof Error ? err.message : "Failed"}`); }
    finally { setIsGenerating(false); }
  }, [diff, processed]);

  const handleCopy = () => { navigator.clipboard.writeText(diff); setCopied(true); setTimeout(() => setCopied(false), 2000); };
  const handleReset = () => { setDiff(""); setProcessed(null); setAiResult(""); textareaRef.current?.focus(); };
  const loadSample = () => { setDiff(SAMPLE_DIFF); setProcessed(null); setAiResult(""); };

  const renderMarkdown = (text: string) => {
    let html = text
      .replace(/^## (.+)$/gm, '<h2>$1</h2>')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/```(\w*)\n([\s\S]*?)```/g, '<pre><code>$2</code></pre>')
      .replace(/^- (.+)$/gm, '<li>$1</li>')
      .replace(/(<li>.*<\/li>\n?)+/g, (m) => `<ul>${m}</ul>`)
      .replace(/\n\n/g, '</p><p>')
      .replace(/\n/g, '<br/>');
    return `<p>${html}</p>`;
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-slate-800/60 bg-[#0d1117]/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center">
              <GitCommit size={16} className="text-white" />
            </div>
            <div>
              <h1 className="text-base font-bold text-white tracking-tight">CommitGen</h1>
              <p className="text-[10px] text-slate-500 uppercase tracking-widest">AI Commit Message Generator</p>
            </div>
          </div>
          <span className="text-xs font-semibold bg-gradient-to-r from-emerald-400 to-teal-400 bg-clip-text text-transparent">MiMo v2.5 Pro</span>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <FileText size={14} className="text-slate-500" />
                <span className="text-xs font-medium text-slate-400">Git Diff</span>
                {processed && <span className="text-xs bg-emerald-500/10 text-emerald-400 px-2 py-0.5 rounded-full">{processed.linesChanged} lines</span>}
              </div>
              <div className="flex items-center gap-1">
                <button onClick={loadSample} className="text-xs text-slate-500 hover:text-slate-300 px-2 py-1 rounded transition-colors">Sample</button>
                <button onClick={handleCopy} className="text-slate-500 hover:text-slate-300 p-1 transition-colors">
                  {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                </button>
                <button onClick={handleReset} className="text-slate-500 hover:text-slate-300 p-1 transition-colors"><RotateCcw size={14} /></button>
              </div>
            </div>
            <textarea ref={textareaRef} className="code-area" value={diff} onChange={(e) => setDiff(e.target.value)}
              placeholder="Paste your git diff here...&#10;&#10;Tip: Use 'git diff' or 'git diff --cached' to get changes." spellCheck={false} />
            <div className="flex items-center gap-2 mt-3">
              <button onClick={handleProcess} disabled={!diff.trim() || isProcessing}
                className="flex-1 flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:from-slate-700 disabled:to-slate-700 disabled:text-slate-500 text-white font-medium py-2.5 px-4 rounded-lg text-sm transition-all">
                {isProcessing ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <BarChart3 size={14} />}
                {isProcessing ? "Analyzing..." : "Analyze Diff"}
              </button>
              {processed && (
                <button onClick={handleGenerate} disabled={isGenerating}
                  className="flex-1 flex items-center justify-center gap-2 bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 disabled:from-slate-700 disabled:to-slate-700 disabled:text-slate-500 text-white font-medium py-2.5 px-4 rounded-lg text-sm transition-all">
                  {isGenerating ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Sparkles size={14} />}
                  {isGenerating ? "Generating..." : "Generate Message"}
                </button>
              )}
            </div>
          </div>

          {processed && (
            <div className="animate-fade-in">
              <div className="flex items-center gap-2 mb-2">
                <BarChart3 size={14} className="text-slate-500" />
                <span className="text-xs font-medium text-slate-400">Diff Analysis</span>
              </div>
              <div className="grid grid-cols-2 gap-3 mb-4">
                <div className="metric-card">
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">Commit Type</div>
                  <span className={`text-sm font-bold px-2 py-0.5 rounded border ${TYPE_COLORS[processed.type] || TYPE_COLORS.chore}`}>{processed.type}</span>
                </div>
                <div className="metric-card">
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">Complexity</div>
                  <span className={`text-sm font-bold ${processed.complexity === "large" ? "text-red-400" : processed.complexity === "medium" ? "text-amber-400" : "text-emerald-400"}`}>{processed.complexity}</span>
                </div>
                <div className="metric-card">
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">Lines Changed</div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-emerald-400">+{processed.added}</span>
                    <span className="text-sm text-red-400">-{processed.removed}</span>
                  </div>
                </div>
                <div className="metric-card">
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">Files</div>
                  <span className="text-sm text-slate-200">{processed.filesChanged}</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="metric-card">
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-2">Detected</div>
                  <div className="space-y-1">
                    {processed.scope && <div className="flex items-center gap-2 text-xs"><Tag size={12} className="text-blue-400" /><span className="text-slate-300">Scope: {processed.scope}</span></div>}
                    {processed.hasBreaking && <div className="flex items-center gap-2 text-xs"><Zap size={12} className="text-red-400" /><span className="text-red-400">Breaking changes</span></div>}
                    {processed.hasConventional && <div className="flex items-center gap-2 text-xs"><Check size={12} className="text-emerald-400" /><span className="text-slate-300">Conventional format</span></div>}
                  </div>
                </div>
                <div className="metric-card">
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-2">Suggested Format</div>
                  <code className="text-xs text-emerald-400 bg-emerald-500/10 px-2 py-1 rounded block">
                    {processed.type}{processed.scope ? `(${processed.scope})` : ""}: description
                  </code>
                </div>
              </div>
            </div>
          )}
        </div>

        {processed && (
          <div className="animate-fade-in">
            <div className="flex items-center gap-1 mb-4 border-b border-slate-800">
              {[
                { key: "analysis" as const, icon: BarChart3, label: "Analysis" },
                { key: "generate" as const, icon: Sparkles, label: "AI Generated" },
              ].map(({ key, icon: Icon, label }) => (
                <button key={key} onClick={() => setActiveTab(key)}
                  className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors ${activeTab === key ? "border-emerald-500 text-emerald-400" : "border-transparent text-slate-500 hover:text-slate-300"}`}>
                  <Icon size={12} />{label}
                </button>
              ))}
            </div>

            {activeTab === "analysis" && (
              <div className="result-panel">
                <div className="text-sm text-slate-300 mb-3">
                  <strong>Diff Summary:</strong> {processed.filesChanged} file(s) changed, <span className="text-emerald-400">+{processed.added}</span> <span className="text-red-400">-{processed.removed}</span> lines
                </div>
                <pre className="text-xs text-slate-400 bg-slate-900/50 p-3 rounded-lg overflow-x-auto">{diff}</pre>
              </div>
            )}

            {activeTab === "generate" && (
              <div className="result-panel" style={{ minHeight: 200 }}>
                {isGenerating && !aiResult && (
                  <div className="flex items-center gap-2 text-emerald-400">
                    <div className="w-4 h-4 border-2 border-emerald-400/30 border-t-emerald-400 rounded-full animate-spin" />
                    <span className="text-sm">MiMo is generating commit message...</span>
                  </div>
                )}
                {aiResult ? (
                  <div className="analysis-content" dangerouslySetInnerHTML={{ __html: renderMarkdown(aiResult) }} />
                ) : !isGenerating ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <Sparkles size={24} className="text-slate-600 mb-3" />
                    <p className="text-sm text-slate-500 mb-1">Click &quot;Generate Message&quot; for MiMo to write your commit</p>
                    <p className="text-xs text-slate-600">Conventional commit format with extended body</p>
                  </div>
                ) : null}
                {isGenerating && aiResult && <span className="cursor-blink" />}
              </div>
            )}
          </div>
        )}

        {!processed && !isProcessing && (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-500/20 to-teal-500/20 flex items-center justify-center mb-4 pulse-glow">
              <GitCommit size={28} className="text-emerald-400" />
            </div>
            <h2 className="text-lg font-bold text-slate-300 mb-2">Paste a git diff to analyze</h2>
            <p className="text-sm text-slate-500 max-w-md mb-4">
              CommitGen analyzes your changes and generates conventional commit messages powered by MiMo.
            </p>
            <button onClick={loadSample} className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 px-4 py-2 rounded-lg border border-slate-700 transition-colors flex items-center gap-2">
              <ArrowRight size={12} /> Load Sample Diff
            </button>
          </div>
        )}
      </main>

      <footer className="border-t border-slate-800/60 py-3 text-center">
        <p className="text-[10px] text-slate-600">CommitGen — Built with Next.js 15, TypeScript & MiMo v2.5 Pro</p>
      </footer>
    </div>
  );
}

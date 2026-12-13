import { useState } from 'react';
import { api } from '../../services/api';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';

export function AiAssistantPage() {
  const [prompt, setPrompt] = useState('');
  const [mode, setMode] = useState('qa');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    if (!prompt.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.post('/ai/chat', { prompt, mode });
      setResult(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal menghubungi ENTRIX AI.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">ENTRIX AI Assistant</h1>
        <p className="text-sm text-slate-500">
          Asisten cerdas berbasis RBAC dengan penyamaran PII otomatis, Text-to-SQL baca-saja, dan pencarian semantik event.
        </p>
      </div>

      <Card>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'qa', label: 'Tanya Jawab RBAC' },
              { id: 'text_to_sql', label: 'Text-to-SQL (Read-Only)' },
              { id: 'semantic', label: 'Pencarian Semantik' },
              { id: 'summary', label: 'Ringkasan Laporan' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  mode === m.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={3}
            placeholder="Contoh: Tampilkan event populer, atau bagaimana cara checkout tamu?"
            className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-indigo-500 focus:outline-none"
          />

          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">
              PII (HP, email, NIK) disamarkan otomatis sebelum diproses dan dicatat ke Audit Log.
            </span>
            <Button type="submit" disabled={loading}>
              {loading ? 'Memproses...' : 'Kirim ke AI'}
            </Button>
          </div>
        </form>
      </Card>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {result && (
        <Card>
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge color="indigo">Mode: {result.mode}</Badge>
              <Badge color="slate">Peran: {result.roleCode}</Badge>
              <Badge color={result.approvalStatus === 'pending' ? 'amber' : 'emerald'}>
                Status: {result.approvalStatus}
              </Badge>
            </div>
            <p className="text-xs text-slate-500">
              Prompt tersamar: <span className="font-mono">{result.maskedPrompt}</span>
            </p>
            <p className="text-sm font-medium text-slate-800">{result.responseText}</p>
            {result.sqlExecuted && (
              <pre className="overflow-x-auto rounded bg-slate-900 p-3 text-xs text-emerald-300">
                {result.sqlExecuted}
              </pre>
            )}
            {result.sources?.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase text-slate-500">Sumber Data:</p>
                <pre className="max-h-60 overflow-auto rounded bg-slate-50 p-3 text-xs text-slate-700">
                  {JSON.stringify(result.sources, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}

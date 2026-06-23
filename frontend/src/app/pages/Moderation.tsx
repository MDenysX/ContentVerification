import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle, XCircle, Loader2 } from "lucide-react";
import { api } from "../lib/api";
import type { ModerationAction, ModerationQueueItem, ModerationStats } from "../lib/api";

export function Moderation() {
  const [queue, setQueue] = useState<ModerationQueueItem[]>([]);
  const [stats, setStats] = useState<ModerationStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [actingId, setActingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [queueRes, statsRes] = await Promise.all([api.moderation.queue(), api.moderation.stats()]);
      setQueue(queueRes.items);
      setStats(statsRes);
    } catch {
      setError('Не вдалося завантажити чергу модерації.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAction = async (id: string, action: ModerationAction) => {
    setActingId(id);
    try {
      await api.moderation.action(id, action);
      // approve/reject/escalate remove the item from the pending queue;
      // skip leaves status untouched but we still drop it from view so the
      // moderator can move on to the next item.
      setQueue(prev => prev.filter(item => item.id !== id));
      const statsRes = await api.moderation.stats();
      setStats(statsRes);
    } catch {
      setError('Не вдалося виконати дію. Спробуйте ще раз.');
    } finally {
      setActingId(null);
    }
  };

  return (
    <div className="p-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl mb-2">Ручна модерація</h1>
        <p className="text-gray-500">Відгуки, що потребують перевірки оператором</p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 mb-6 text-sm">
          {error}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-3 gap-6 mb-8">
        <div className="bg-white rounded-2xl p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-red-50 rounded-xl flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-red-500" />
            </div>
            <div>
              <p className="text-gray-500 text-sm">Високий ризик</p>
              <p className="text-2xl">{stats ? stats.highRisk : '—'}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-yellow-50 rounded-xl flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-yellow-500" />
            </div>
            <div>
              <p className="text-gray-500 text-sm">Середній ризик</p>
              <p className="text-2xl">{stats ? stats.mediumRisk : '—'}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-green-50 rounded-xl flex items-center justify-center">
              <CheckCircle className="w-6 h-6 text-green-500" />
            </div>
            <div>
              <p className="text-gray-500 text-sm">Оброблено сьогодні</p>
              <p className="text-2xl">{stats ? stats.processedToday : '—'}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Moderation Queue */}
      {loading ? (
        <div className="bg-white rounded-2xl p-12 text-center shadow-sm">
          <Loader2 className="w-8 h-8 text-gray-400 animate-spin mx-auto mb-4" />
          <p className="text-gray-500 text-sm">Завантаження черги...</p>
        </div>
      ) : queue.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center shadow-sm">
          <CheckCircle className="w-10 h-10 text-green-500 mx-auto mb-3" />
          <p className="text-gray-700">Черга модерації порожня</p>
          <p className="text-gray-500 text-sm mt-1">Усі проаналізовані відгуки оброблено</p>
        </div>
      ) : (
        <div className="space-y-4">
          {queue.map((item) => (
            <div key={item.id} className="bg-white rounded-2xl p-6 shadow-sm">
              <div className="flex items-start justify-between mb-4">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <h3 className="text-base">{item.product}</h3>
                    <span
                      className={`px-3 py-1 rounded-full text-xs ${
                        item.riskLevel === "high"
                          ? "bg-red-50 text-red-600"
                          : item.riskLevel === "medium"
                          ? "bg-yellow-50 text-yellow-600"
                          : "bg-green-50 text-green-600"
                      }`}
                    >
                      {item.riskLevel === "high"
                        ? "Високий ризик"
                        : item.riskLevel === "medium"
                        ? "Середній ризик"
                        : "Низький ризик"}
                    </span>
                  </div>
                  <p className="text-sm text-gray-500">
                    Автор: {item.author} • {item.date}
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-sm text-gray-500 mb-1">Впевненість AI</p>
                  <p className="text-2xl">{item.aiConfidence}%</p>
                </div>
              </div>

              {/* AI Recommendation */}
              <div className="bg-blue-50 rounded-xl p-4 mb-4">
                <div className="flex items-start gap-2 mb-3">
                  <AlertTriangle className="w-5 h-5 text-blue-600 mt-0.5" />
                  <div>
                    <p className="text-sm mb-1">Рекомендація AI</p>
                    <p className="text-sm text-gray-600">{item.recommendation}</p>
                  </div>
                </div>

                {item.reasonLabel && (
                  <div className="flex items-center gap-2 px-3 py-2 bg-white/70 border border-blue-200 rounded-lg mb-3">
                    <span className="text-xs font-medium text-blue-500 uppercase tracking-wide shrink-0">Діагноз</span>
                    <span className="text-sm text-gray-700">{item.reasonLabel}</span>
                  </div>
                )}

                {item.issues.length > 0 && (
                  <div>
                    <p className="text-sm mb-2">Виявлені проблеми:</p>
                    <div className="space-y-1">
                      {item.issues.map((issue, index) => (
                        <div key={index} className="flex items-center gap-2">
                          <div className="w-1.5 h-1.5 bg-blue-600 rounded-full"></div>
                          <span className="text-sm text-gray-600">{issue}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="flex gap-3">
                <button
                  onClick={() => handleAction(item.id, 'approve')}
                  disabled={actingId === item.id}
                  className="flex-1 py-2.5 bg-green-500 hover:bg-green-600 text-white rounded-xl flex items-center justify-center gap-2 text-sm transition-colors disabled:opacity-50"
                >
                  <CheckCircle className="w-4 h-4" />
                  Верифікувати
                </button>
                <button
                  onClick={() => handleAction(item.id, 'reject')}
                  disabled={actingId === item.id}
                  className="flex-1 py-2.5 bg-red-500 hover:bg-red-600 text-white rounded-xl flex items-center justify-center gap-2 text-sm transition-colors disabled:opacity-50"
                >
                  <XCircle className="w-4 h-4" />
                  Відхилити
                </button>
                <button
                  onClick={() => handleAction(item.id, 'escalate')}
                  disabled={actingId === item.id}
                  className="flex-1 py-2.5 bg-yellow-500 hover:bg-yellow-600 text-white rounded-xl flex items-center justify-center gap-2 text-sm transition-colors disabled:opacity-50"
                >
                  <AlertTriangle className="w-4 h-4" />
                  Додаткова перевірка
                </button>
                <button
                  onClick={() => handleAction(item.id, 'skip')}
                  disabled={actingId === item.id}
                  className="px-6 py-2.5 bg-gray-100 hover:bg-gray-200 rounded-xl text-sm transition-colors disabled:opacity-50"
                >
                  Пропустити
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

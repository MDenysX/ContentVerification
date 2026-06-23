import { useMemo, useState, useCallback } from 'react';
import { Link } from "react-router";
import { Star, Loader2, PlayCircle, Download, FileJson } from "lucide-react";
import { useData } from '../context/DataContext';
import { resolveImageUrl } from '../lib/api';
import type { Review, ReviewStatus } from '../lib/api';

type StatusFilter = 'all' | ReviewStatus;
type SortBy = 'date' | 'rating' | 'status';

// ── CSV/JSON export helpers ──────────────────────────────────────────────────

function reviewToRow(r: Review): Record<string, string> {
  const a = r.analysis;
  return {
    id:            r.id,
    author:        r.author,
    product:       r.product,
    product_id:    r.productId ?? '',
    category:      r.category ?? '',
    rating:        String(r.rating),
    date:          r.date,
    status:        r.status,
    text:          r.text.replace(/\n/g, ' '),
    images:        r.images.join(';'),
    risk_level:    a?.riskLevel ?? '',
    ai_confidence: a ? String(a.aiConfidence) : '',
    recommendation: a?.recommendation ?? '',
    reason_label:  a?.reasonLabel ?? '',
    issues:        a?.issues.join('; ') ?? '',
    analyzed_at:   a?.analyzedAt ?? '',
  };
}

function downloadBlob(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url  = URL.createObjectURL(blob);
  const a    = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function exportCsv(reviews: Review[]) {
  const cols = ['id','author','product','product_id','category','rating','date',
                 'status','text','images','risk_level','ai_confidence',
                 'recommendation','reason_label','issues','analyzed_at'];
  const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const rows   = reviews.map(r => cols.map(c => escape(reviewToRow(r)[c] ?? '')).join(','));
  downloadBlob([cols.join(','), ...rows].join('\n'), 'reviews_export.csv', 'text/csv;charset=utf-8');
}

function exportJson(reviews: Review[]) {
  downloadBlob(JSON.stringify(reviews, null, 2), 'reviews_export.json', 'application/json');
}

// ── Component ────────────────────────────────────────────────────────────────

export function ReviewsList() {
  const { reviews, loadingReviews, analyzingAll, analyzeProgress, analyzeAll } = useData();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy,       setSortBy]       = useState<SortBy>('date');



  const visible = useMemo(() => {
    let result = reviews;
    if (statusFilter !== 'all') result = result.filter(r => r.status === statusFilter);
    return [...result].sort((a, b) => {
      if (sortBy === 'rating') return b.rating - a.rating;
      if (sortBy === 'status') return a.status.localeCompare(b.status);
      return b.date.localeCompare(a.date);
    });
  }, [reviews, statusFilter, sortBy]);

  const statusLabel = (status: ReviewStatus) =>
    status === 'rejected' ? 'Відхилено' : status === 'verified' ? 'Верифіковано' : 'На перевірці';

  const statusClass = (status: ReviewStatus) =>
    status === 'rejected'   ? 'bg-red-50 text-red-600'
    : status === 'verified' ? 'bg-green-50 text-green-600'
    :                         'bg-yellow-50 text-yellow-600';

  const formatDate = (d: string) => {
    const [y, m, day] = d.split('-');
    return y && m && day ? `${day}.${m}.${y}` : d;
  };



  const notAnalyzedCount = reviews.filter(r => !r.analysis).length;

  return (
    <div className="p-8">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-2xl">Аналіз відгуків</h1>

          {/* Action buttons */}
          <div className="flex items-center gap-2">
            {/* Analyze all */}
            <button
              onClick={() => void analyzeAll()}
              disabled={analyzingAll || notAnalyzedCount === 0}
              className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-xl text-sm hover:bg-primary/90 transition-colors disabled:opacity-50"
              title={`Проаналізувати ${notAnalyzedCount} відгук(ів) без аналізу`}
            >
              {analyzingAll ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {analyzeProgress
                    ? `${analyzeProgress.done} / ${analyzeProgress.total}`
                    : 'Аналіз...'}
                </>
              ) : (
                <>
                  <PlayCircle className="w-4 h-4" />
                  Проаналізувати всі
                  {notAnalyzedCount > 0 && (
                    <span className="ml-1 px-1.5 py-0.5 bg-white/20 rounded-full text-xs">
                      {notAnalyzedCount}
                    </span>
                  )}
                </>
              )}
            </button>

            {/* Export JSON */}
            <button
              onClick={() => exportJson(reviews)}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm hover:bg-gray-50 transition-colors"
              title="Завантажити всі відгуки у форматі JSON"
            >
              <FileJson className="w-4 h-4 text-gray-500" />
              JSON
            </button>

            {/* Export CSV */}
            <button
              onClick={() => exportCsv(reviews)}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm hover:bg-gray-50 transition-colors"
              title="Завантажити всі відгуки у форматі CSV"
            >
              <Download className="w-4 h-4 text-gray-500" />
              CSV
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex gap-4">
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value as StatusFilter)}
            className="px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm"
          >
            <option value="all">Всі відгуки</option>
            <option value="verified">Верифіковані</option>
            <option value="rejected">Відхилені</option>
            <option value="pending">На перевірці</option>
          </select>
          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value as SortBy)}
            className="px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm"
          >
            <option value="date">За датою</option>
            <option value="rating">За рейтингом</option>
            <option value="status">За статусом</option>
          </select>
        </div>
      </div>

      {/* Analyze-all progress banner */}
      {analyzingAll && analyzeProgress && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 mb-6 flex items-center gap-3">
          <Loader2 className="w-4 h-4 text-blue-500 animate-spin shrink-0" />
          <div className="flex-1">
            <div className="flex justify-between text-sm text-blue-700 mb-1">
              <span>Аналізую відгуки…</span>
              <span>{analyzeProgress.done} / {analyzeProgress.total}</span>
            </div>
            <div className="h-1.5 bg-blue-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-500 rounded-full transition-all"
                style={{ width: `${(analyzeProgress.done / analyzeProgress.total) * 100}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {loadingReviews ? (
        <div className="bg-white rounded-2xl p-12 text-center shadow-sm">
          <Loader2 className="w-8 h-8 text-gray-400 animate-spin mx-auto mb-4" />
          <p className="text-gray-500 text-sm">Завантаження відгуків...</p>
        </div>
      ) : visible.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center shadow-sm">
          <p className="text-gray-500 text-sm">Відгуків не знайдено</p>
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((review) => (
            <Link key={review.id} to={`/reviews/${review.id}`} className="block">
              <div className="bg-white rounded-2xl p-6 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    {/* Avatar with first letter */}
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-semibold text-sm shrink-0 ${
                      ['bg-violet-500','bg-blue-500','bg-lime-400','bg-orange-500',
                       'bg-pink-500','bg-teal-500','bg-indigo-500','bg-rose-500']
                      [review.author.charCodeAt(0) % 8]
                    }`}>
                      {review.author.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <h3 className="font-medium text-gray-900">{review.author}</h3>
                      <p className="text-sm text-gray-500">{review.product}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1">
                      {[...Array(5)].map((_, i) => (
                        <Star
                          key={i}
                          className={`w-4 h-4 ${i < review.rating ? 'text-yellow-400 fill-current' : 'text-gray-200'}`}
                        />
                      ))}
                    </div>
                    <span className={`px-3 py-1 rounded-full text-xs font-medium ${statusClass(review.status)}`}>
                      {statusLabel(review.status)}
                    </span>
                  </div>
                </div>

                {review.images.length > 0 && (
                  <div className="flex gap-4 mb-4">
                    {review.images.slice(0, 2).map((img, idx) => (
                      <img
                        key={idx}
                        src={resolveImageUrl(img)}
                        alt=""
                        className="w-32 h-32 object-cover rounded-xl bg-blue-50"
                      />
                    ))}
                  </div>
                )}

                <p className="text-gray-700 text-sm leading-relaxed mb-4 line-clamp-3">{review.text}</p>

                <div className="flex items-center justify-between">
                  <span className="text-xs text-gray-400">{formatDate(review.date)}</span>
                  <div className="flex items-center gap-3">
                    {review.analysis ? (
                      <span className={`px-2 py-1 rounded-lg text-xs font-medium ${
                        review.analysis.riskLevel === 'high'   ? 'bg-red-50 text-red-600'
                        : review.analysis.riskLevel === 'medium' ? 'bg-yellow-50 text-yellow-600'
                        :                                           'bg-green-50 text-green-600'
                      }`}>
                        {review.analysis.riskLevel === 'high' ? '⚠ Висока загроза'
                          : review.analysis.riskLevel === 'medium' ? '⚡ Середня загроза'
                          : '✓ Низька загроза'}
                      </span>
                    ) : (
                      <span className="text-xs text-gray-400">Без аналізу</span>
                    )}
                    <span className="text-xs text-blue-500 hover:underline">Детальніше →</span>
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

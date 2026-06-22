import { useMemo, useState } from 'react';
import { Link } from "react-router";
import { Star, Loader2 } from "lucide-react";
import { useData } from '../context/DataContext';
import { resolveImageUrl } from '../lib/api';
import type { ReviewStatus } from '../lib/api';

type StatusFilter = 'all' | ReviewStatus;
type SortBy = 'date' | 'rating' | 'status';

export function ReviewsList() {
  const { reviews, loadingReviews } = useData();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortBy>('date');

  const visible = useMemo(() => {
    let result = reviews;
    if (statusFilter !== 'all') {
      result = result.filter(r => r.status === statusFilter);
    }
    return [...result].sort((a, b) => {
      if (sortBy === 'rating') return b.rating - a.rating;
      if (sortBy === 'status') return a.status.localeCompare(b.status);
      return b.date.localeCompare(a.date);
    });
  }, [reviews, statusFilter, sortBy]);

  const statusLabel = (status: ReviewStatus) =>
    status === 'rejected' ? 'Відхилено' : status === 'verified' ? 'Верифіковано' : 'На перевірці';

  const statusClass = (status: ReviewStatus) =>
    status === 'rejected'
      ? 'bg-red-50 text-red-600'
      : status === 'verified'
      ? 'bg-green-50 text-green-600'
      : 'bg-yellow-50 text-yellow-600';

  const formatDate = (d: string) => {
    const [y, m, day] = d.split('-');
    return y && m && day ? `${day}.${m}.${y}` : d;
  };

  return (
    <div className="p-8">
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <h1 className="text-2xl">Аналіз відгуків</h1>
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
            <div key={review.id} className="bg-white rounded-2xl p-6 shadow-sm">
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-start gap-4">
                  {/* Avatar */}
                  <div className="w-12 h-12 bg-black rounded-full flex items-center justify-center text-white">
                    {review.author[0]}
                  </div>

                  {/* Info */}
                  <div>
                    <div className="flex items-center gap-3 mb-1">
                      <span className="text-base">{review.author}</span>
                      {review.verified && (
                        <span className="px-3 py-1 bg-blue-50 text-blue-600 rounded-full text-xs">
                          Перевірена покупка
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-sm text-gray-500">
                      <div className="flex">
                        {[...Array(5)].map((_, i) => (
                          <Star
                            key={i}
                            className={`w-4 h-4 ${
                              i < review.rating ? "fill-yellow-400 text-yellow-400" : "text-gray-300"
                            }`}
                          />
                        ))}
                      </div>
                      <span>{formatDate(review.date)}</span>
                      {review.product && (
                        <>
                          <span>•</span>
                          <span>{review.product}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Status Badge */}
                <span className={`px-4 py-2 rounded-full text-sm ${statusClass(review.status)}`}>
                  {statusLabel(review.status)}
                </span>
              </div>

              {/* Review Text */}
              <p className="text-gray-700 mb-4">{review.text}</p>

              {/* Images */}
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

              {/* Actions */}
              <div className="flex items-center gap-4">
                <button className="text-sm text-gray-500 hover:text-gray-700">Корисно</button>
                <Link
                  to={`/reviews/${review.id}`}
                  className="text-sm hover:underline"
                >
                  Детальний аналіз
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

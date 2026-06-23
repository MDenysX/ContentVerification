import { useEffect, useState, useCallback } from "react";
import { useParams, Link } from "react-router";
import { AlertTriangle, CheckCircle, XCircle, ArrowLeft, Loader2, Sparkles } from "lucide-react";
import { api, resolveImageUrl, ApiError } from "../lib/api";
import type { Review, Product, ModerationAction } from "../lib/api";

const STATUS_LABEL: Record<Review['status'], string> = {
  pending: 'На перевірці',
  verified: 'Верифіковано',
  rejected: 'Відхилено',
};

const STATUS_CLASS: Record<Review['status'], string> = {
  pending: 'bg-yellow-50 text-yellow-600',
  verified: 'bg-green-50 text-green-600',
  rejected: 'bg-red-50 text-red-600',
};

function formatDate(d: string) {
  const [y, m, day] = d.split('-');
  return y && m && day ? `${day}.${m}.${y}` : d;
}

export function ReviewDetail() {
  const { id } = useParams();

  const [review, setReview] = useState<Review | null>(null);
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [actingOn, setActingOn] = useState<ModerationAction | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setNotFound(false);
    setError('');
    try {
      const r = await api.reviews.get(id);
      setReview(r);
      if (r.productId) {
        try {
          setProduct(await api.products.get(r.productId));
        } catch {
          setProduct(null);
        }
      } else {
        setProduct(null);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setNotFound(true);
      } else {
        setError('Не вдалося завантажити відгук.');
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  const handleAnalyze = async () => {
    if (!id) return;
    setAnalyzing(true);
    setError('');
    try {
      await api.reviews.analyze(id);
      await load(); // refetch so status (e.g. auto-rejected on high risk) stays in sync
    } catch {
      setError('Не вдалося виконати аналіз. Спробуйте ще раз.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleAction = async (action: ModerationAction) => {
    if (!id) return;
    setActingOn(action);
    setError('');
    try {
      await api.moderation.action(id, action);
      await load();
    } catch {
      setError('Не вдалося виконати дію. Спробуйте ще раз.');
    } finally {
      setActingOn(null);
    }
  };

  if (loading) {
    return (
      <div className="p-8">
        <div className="bg-white rounded-2xl p-12 text-center shadow-sm">
          <Loader2 className="w-8 h-8 text-gray-400 animate-spin mx-auto mb-4" />
          <p className="text-gray-500 text-sm">Завантаження відгуку...</p>
        </div>
      </div>
    );
  }

  if (notFound || !review) {
    return (
      <div className="p-8">
        <Link to="/reviews" className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-6">
          <ArrowLeft className="w-5 h-5" />
          <span>Назад до відгуків</span>
        </Link>
        <div className="bg-white rounded-2xl p-12 text-center shadow-sm">
          <p className="text-gray-700">Відгук не знайдено</p>
        </div>
      </div>
    );
  }

  const analysis = review.analysis;
  const riskIcon = analysis?.riskLevel === 'low' ? CheckCircle : analysis?.riskLevel === 'medium' ? AlertTriangle : XCircle;
  const RiskIcon = riskIcon;
  const riskIconClass =
    analysis?.riskLevel === 'low' ? 'text-green-500' : analysis?.riskLevel === 'medium' ? 'text-yellow-500' : 'text-red-500';

  return (
    <div className="p-8">
      {/* Back Button */}
      <Link to="/reviews" className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-6">
        <ArrowLeft className="w-5 h-5" />
        <span>Назад до відгуків</span>
      </Link>

      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl mb-2">Детальний аналіз відгуку #{review.id}</h1>
        <p className="text-gray-500">Комплексний аналіз тексту та зображень товару</p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 mb-6 text-sm">
          {error}
        </div>
      )}

      {/* Product Information Card */}
      <div className="bg-white rounded-2xl p-6 shadow-sm mb-6">
        <h2 className="text-lg mb-6">Інформація про товар</h2>
        <div className="grid grid-cols-2 gap-8">
          {/* Left Column */}
          <div className="space-y-6">
            <div>
              <p className="text-sm text-gray-500 mb-1">Назва товару</p>
              <p className="text-base">{review.product}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500 mb-1">Дата відгуку</p>
              <p className="text-base">{formatDate(review.date)}</p>
            </div>
          </div>

          {/* Right Column */}
          <div className="space-y-6">
            <div>
              <p className="text-sm text-gray-500 mb-1">Категорія</p>
              <p className="text-base">{review.category || product?.category || '—'}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500 mb-1">Статус</p>
              <span className={`inline-block px-4 py-2 rounded-full text-sm ${STATUS_CLASS[review.status]}`}>
                {STATUS_LABEL[review.status]}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Description and Review Text */}
      <div className="grid grid-cols-2 gap-6 mb-6">
        {/* Product Description */}
        <div className="bg-white rounded-2xl p-6 shadow-sm">
          <h2 className="text-lg mb-4">Опис товару на сайті</h2>
          {product ? (
            <p className="text-gray-700">{product.description}</p>
          ) : (
            <p className="text-gray-400 text-sm italic">
              Товар не знайдено в каталозі за назвою «{review.product}» — порівняння з еталоном недоступне.
            </p>
          )}
        </div>

        {/* Customer Review Text */}
        <div className="bg-white rounded-2xl p-6 shadow-sm">
          <h2 className="text-lg mb-4">Текст відгуку клієнта</h2>
          <p className="text-gray-700">{review.text}</p>
        </div>
      </div>

      {/* Images Comparison */}
      <div className="bg-white rounded-2xl p-6 shadow-sm mb-6">
        <h2 className="text-lg mb-4">Порівняння зображень</h2>
        <div className={`grid gap-6 ${analysis?.resultImage ? 'grid-cols-3' : 'grid-cols-2'}`}>
          <div>
            <p className="text-sm text-gray-500 mb-2">Зображення з сайту</p>
            {product?.images[0] ? (
              <img src={resolveImageUrl(product.images[0])} alt="" className="w-full h-64 object-cover rounded-xl" />
            ) : (
              <div className="w-full h-64 bg-gray-100 rounded-xl flex items-center justify-center text-gray-400 text-sm">
                Немає зображення
              </div>
            )}
          </div>
          <div>
            <p className="text-sm text-gray-500 mb-2">Зображення від клієнта</p>
            {review.images[0] ? (
              <img src={resolveImageUrl(review.images[0])} alt="" className="w-full h-64 object-cover rounded-xl" />
            ) : (
              <div className="w-full h-64 bg-gray-100 rounded-xl flex items-center justify-center text-gray-400 text-sm">
                Немає зображення
              </div>
            )}
          </div>
          {analysis?.resultImage && (
            <div>
              <div className="flex items-center gap-2 mb-2">
                <p className="text-sm text-gray-500">Виявлені дефекти (YOLO)</p>
                <span className="px-2 py-0.5 bg-orange-50 text-orange-600 text-xs rounded-full">
                  {(analysis.defectAnalysis as any)?.total_defects ?? 0} об'єкт(ів)
                </span>
              </div>
              <img
                src={resolveImageUrl(analysis.resultImage)}
                alt="YOLO bounding boxes"
                className="w-full h-64 object-cover rounded-xl border-2 border-orange-200"
              />
              {((analysis.defectAnalysis as any)?.detections ?? []).length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {((analysis.defectAnalysis as any).detections as Array<{class_name:string; confidence:number}>)
                    .map((d, i) => (
                    <span key={i} className="px-2 py-0.5 bg-orange-100 text-orange-700 text-xs rounded-full">
                      {d.class_name} {Math.round(d.confidence * 100)}%
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Analysis Button */}
      <button
        onClick={handleAnalyze}
        disabled={analyzing}
        className="w-full py-4 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-base mb-6 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
      >
        {analyzing ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            Аналізуємо...
          </>
        ) : (
          <>
            <Sparkles className="w-5 h-5" />
            {analysis ? 'Повторити аналіз' : 'Комплексний аналіз'}
          </>
        )}
      </button>

      {/* AI Recommendations */}
      {analysis ? (
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-6 mb-6">
          <div className="flex items-start gap-3 mb-4">
            <RiskIcon className={`w-5 h-5 mt-0.5 ${riskIconClass}`} />
            <div>
              <h3 className="text-base mb-2">Рекомендація AI</h3>
              <p className="text-sm text-gray-600 mb-1">{analysis.recommendation}</p>
              <div className="flex items-center gap-2 text-sm">
                <span className="text-gray-500">впевненість</span>
                <span>{analysis.aiConfidence}%</span>
              </div>
            </div>
          </div>

          {/* Reason label — why this risk level was assigned */}
          {analysis.reasonLabel && (
            <div className="flex items-center gap-2 px-4 py-2.5 bg-white/70 border border-blue-200 rounded-xl mb-4">
              <span className="text-xs font-medium text-blue-500 uppercase tracking-wide shrink-0">Діагноз</span>
              <span className="text-sm text-gray-700">{analysis.reasonLabel}</span>
            </div>
          )}

          {/* YOLO detections with confidence */}
          {analysis.defectAnalysis && (analysis.defectAnalysis as any).has_defects && (
            <div className="flex flex-wrap gap-2 mb-4">
              {((analysis.defectAnalysis as any).detections as Array<{class_name:string;confidence:number}> ?? [])
                .filter(d => d.confidence >= 0.45)
                .map((d, i) => (
                <span key={i} className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium ${
                  d.confidence >= 0.80 ? 'bg-red-100 text-red-700'
                  : d.confidence >= 0.60 ? 'bg-orange-100 text-orange-700'
                  : 'bg-yellow-100 text-yellow-700'
                }`}>
                  <span className="w-2 h-2 rounded-full bg-current opacity-60" />
                  {d.class_name} — {Math.round(d.confidence * 100)}% впевненості
                </span>
              ))}
            </div>
          )}

          {analysis.issues.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-sm mb-2">Виявлені проблеми:</h4>
              {analysis.issues.map((issue, i) => (
                <div key={i} className="flex items-center gap-2 text-sm">
                  <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                  <span>{issue}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-gray-50 border border-gray-200 rounded-2xl p-6 mb-6 text-center text-gray-500 text-sm">
          Цей відгук ще не проаналізовано — натисніть «Комплексний аналіз» вище.
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex gap-4">
        <button
          onClick={() => handleAction('approve')}
          disabled={actingOn !== null}
          className="flex-1 py-3 bg-green-500 hover:bg-green-600 text-white rounded-xl flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
        >
          <CheckCircle className="w-5 h-5" />
          Верифікувати
        </button>
        <button
          onClick={() => handleAction('reject')}
          disabled={actingOn !== null}
          className="flex-1 py-3 bg-red-500 hover:bg-red-600 text-white rounded-xl flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
        >
          <XCircle className="w-5 h-5" />
          Відхилити
        </button>
        <button
          onClick={() => handleAction('escalate')}
          disabled={actingOn !== null}
          className="flex-1 py-3 bg-yellow-500 hover:bg-yellow-600 text-white rounded-xl flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
        >
          <AlertTriangle className="w-5 h-5" />
          Додаткова перевірка
        </button>
        <button
          onClick={() => handleAction('skip')}
          disabled={actingOn !== null}
          className="px-6 py-3 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors disabled:opacity-50"
        >
          Пропустити
        </button>
      </div>
    </div>
  );
}

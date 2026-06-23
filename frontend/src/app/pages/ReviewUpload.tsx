import { useState, useRef, useCallback } from 'react';
import { Upload, CheckCircle, Star, FileJson, X, AlertCircle, MessageSquare, User, ImageIcon, Plus } from 'lucide-react';
import { useData } from '../context/DataContext';
import { ApiError } from '../lib/api';

const RATINGS = [1, 2, 3, 4, 5];

const CATEGORIES = [
  'Електроніка',
  'Смартфони',
  'Ноутбуки',
  'Планшети',
  'Взуття',
  'Одяг',
  'Побутова техніка',
  'Меблі',
  'Іграшки',
  'Спорт та відпочинок',
  'Краса та здоров\'я',
  'Книги',
  'Посуд',
  'Інше',
];

const TODAY = new Date().toISOString().split('T')[0];

const EXAMPLE_JSON = `[
  {
    "id": "1",
    "author": "Олександр К.",
    "product": "Бездротові навушники Sony",
    "rating": 2,
    "date": "15.04.2026",
    "text": "Замовив чорні навушники, а прийшли сірі.",
    "images": ["https://images.unsplash.com/photo-1546435770-a3e426bf472b?w=600"]
  },
  {
    "id": "2",
    "author": "Марія С.",
    "product": "Смартфон Samsung Galaxy S24",
    "rating": 4,
    "date": "20.05.2026",
    "text": "Непоганий телефон, але колір трохи відрізняється від фото.",
    "images": []
  }
]`;

function toISODate(d: string): string {
  if (/^\d{2}\.\d{2}\.\d{4}$/.test(d)) {
    const [day, month, year] = d.split('.');
    return `${year}-${month}-${day}`;
  }
  return d;
}

interface ImageItem {
  file: File;
  preview: string;
  name: string;
}

interface JsonPreviewRow {
  author: string;
  product: string;
  rating: number;
  date: string;
  text: string;
}

export function ReviewUpload() {
  const { addReview, importReviews } = useData();

  const [form, setForm] = useState({
    author: '',
    product: '',
    category: '',
    rating: 5,
    date: TODAY,
    text: '',
  });
  const [images, setImages] = useState<ImageItem[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [imgDragOver, setImgDragOver] = useState(false);

  const imgInputRef = useRef<HTMLInputElement>(null);

  // JSON drag-and-drop
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [jsonStatus, setJsonStatus] = useState<'idle' | 'preview' | 'error' | 'imported'>('idle');
  const [jsonMessage, setJsonMessage] = useState('');
  const [jsonPreview, setJsonPreview] = useState<JsonPreviewRow[]>([]);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);

  const handleImageFiles = (files: FileList | null) => {
    if (!files) return;
    Array.from(files)
      .filter(f => f.type.startsWith('image/'))
      .forEach(file => {
        const reader = new FileReader();
        reader.onload = e => {
          setImages(prev => [...prev, { file, preview: e.target?.result as string, name: file.name }]);
        };
        reader.readAsDataURL(file);
      });
  };

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!form.author.trim()) errs.author = "Вкажіть ім'я автора";
    if (!form.product.trim()) errs.product = 'Вкажіть назву товару';
    if (!form.category) errs.category = 'Оберіть категорію';
    if (!form.text.trim()) errs.text = 'Введіть текст відгуку';
    return errs;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length > 0) { setErrors(errs); return; }
    setSubmitError('');
    setSubmitting(true);
    try {
      await addReview(
        {
          author: form.author.trim(),
          product: form.product.trim(),
          category: form.category,
          rating: form.rating,
          date: form.date,
          text: form.text.trim(),
        },
        images.map(img => img.file)
      );
      setSuccess(true);
      setTimeout(() => {
        setSuccess(false);
        setForm({ author: '', product: '', category: '', rating: 5, date: TODAY, text: '' });
        setImages([]);
        setErrors({});
      }, 2500);
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : 'Не вдалося зберегти відгук. Спробуйте ще раз.');
    } finally {
      setSubmitting(false);
    }
  };

  // Client-side parse is just for the preview list below — the actual
  // import is done server-side (product matching, id assignment,
  // per-row validation) by uploading the original file in confirmImport.
  const parseJsonFile = useCallback((file: File) => {
    if (!file.name.endsWith('.json')) {
      setJsonStatus('error');
      setJsonMessage('Файл повинен мати розширення .json');
      setPendingFile(null);
      return;
    }
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const data = JSON.parse(e.target?.result as string);
        const arr = Array.isArray(data) ? data : [data];
        const parsed: JsonPreviewRow[] = arr.map((item: Record<string, unknown>) => ({
          author: String(item.author ?? ''),
          product: String(item.product ?? ''),
          rating: Number(item.rating ?? 3),
          date: toISODate(String(item.date ?? TODAY)),
          text: String(item.text ?? ''),
        }));
        setJsonPreview(parsed);
        setJsonStatus('preview');
        setJsonMessage(`Знайдено ${parsed.length} відгук(ів). Підтвердіть імпорт.`);
        setPendingFile(file);
      } catch {
        setJsonStatus('error');
        setJsonMessage('Помилка парсингу JSON. Перевірте формат файлу.');
        setJsonPreview([]);
        setPendingFile(null);
      }
    };
    reader.readAsText(file);
  }, []);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) parseJsonFile(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) parseJsonFile(file);
    e.target.value = '';
  };

  const confirmImport = async () => {
    if (!pendingFile) return;
    setImporting(true);
    try {
      const result = await importReviews(pendingFile);
      setJsonStatus('imported');
      setImportErrors(result.errors);
      setJsonMessage(
        result.skipped > 0
          ? `Імпортовано ${result.imported} з ${result.imported + result.skipped} відгук(ів). Пропущено: ${result.skipped}.`
          : `Імпортовано ${result.imported} відгук(ів).`
      );
      setJsonPreview([]);
      setPendingFile(null);
    } catch (err) {
      setJsonStatus('error');
      setJsonMessage(err instanceof ApiError ? err.message : 'Не вдалося імпортувати файл. Спробуйте ще раз.');
    } finally {
      setImporting(false);
    }
  };

  const cancelImport = () => {
    setJsonStatus('idle');
    setJsonMessage('');
    setJsonPreview([]);
    setPendingFile(null);
    setImportErrors([]);
  };

  return (
    <div className="p-8 max-w-4xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
            <MessageSquare className="w-5 h-5 text-primary" />
          </div>
          <h1 className="text-foreground">Завантаження відгуків</h1>
        </div>
        <p className="text-muted-foreground">
          Додайте новий відгук вручну або імпортуйте масово з JSON файлу
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Manual form */}
        <div>
          <h2 className="text-foreground mb-4">Ручне введення відгуку</h2>

          {success && (
            <div className="flex items-center gap-3 bg-green-50 border border-green-200 text-green-700 rounded-xl p-4 mb-4">
              <CheckCircle className="w-5 h-5 flex-shrink-0" />
              <span>Відгук успішно додано!</span>
            </div>
          )}

          {submitError && (
            <div className="flex items-center gap-3 bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 mb-4">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="bg-card border border-border rounded-xl p-6 space-y-5">
            {/* Author */}
            <div>
              <label className="block text-sm text-foreground mb-1.5">
                Ім'я автора <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  value={form.author}
                  onChange={e => { setForm(prev => ({ ...prev, author: e.target.value })); setErrors(prev => ({ ...prev, author: '' })); }}
                  placeholder="Наприклад: Олексій К."
                  className={`w-full pl-9 pr-4 py-2.5 bg-input-background text-foreground border rounded-lg outline-none focus:ring-2 focus:ring-primary/30 text-sm ${errors.author ? 'border-red-400' : 'border-border'}`}
                />
              </div>
              {errors.author && <p className="text-red-500 text-xs mt-1">{errors.author}</p>}
            </div>

            {/* Product */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-sm text-foreground">
                  Назва товару <span className="text-red-500">*</span>
                </label>
                <div className="flex gap-0.5 p-0.5 bg-accent/40 rounded-lg">
                  <button type="button"
                    onClick={() => setProductInputMode('select')}
                    className={`px-2.5 py-1 rounded text-xs transition-colors ${productInputMode === 'select' ? 'bg-white text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
                    Зі списку
                  </button>
                  <button type="button"
                    onClick={() => setProductInputMode('manual')}
                    className={`px-2.5 py-1 rounded text-xs transition-colors ${productInputMode === 'manual' ? 'bg-white text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
                    Вручну
                  </button>
                </div>
              </div>
              {productInputMode === 'select' ? (
                <select
                  value={form.product}
                  onChange={e => { setForm(prev => ({ ...prev, product: e.target.value })); setErrors(prev => ({ ...prev, product: '' })); }}
                  className={`w-full px-4 py-2.5 bg-input-background text-foreground border rounded-lg outline-none focus:ring-2 focus:ring-primary/30 text-sm ${errors.product ? 'border-red-400' : 'border-border'}`}
                >
                  <option value="">Оберіть товар зі списку...</option>
                  {[...products].sort((a, b) => a.name.localeCompare(b.name)).map(p => (
                    <option key={p.id} value={p.name}>{p.name}</option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={form.product}
                  onChange={e => { setForm(prev => ({ ...prev, product: e.target.value })); setErrors(prev => ({ ...prev, product: '' })); }}
                  placeholder="Наприклад: Бездротові навушники Sony"
                  className={`w-full px-4 py-2.5 bg-input-background text-foreground border rounded-lg outline-none focus:ring-2 focus:ring-primary/30 text-sm ${errors.product ? 'border-red-400' : 'border-border'}`}
                />
              )}
              {errors.product && <p className="text-red-500 text-xs mt-1">{errors.product}</p>}
              <p className="text-muted-foreground text-xs mt-1">
                Має збігатися з назвою товару в каталозі — інакше AI-аналіз не зможе порівняти текст і фото з еталоном.
              </p>
            </div>


            {/* Category */}
            <div>
              <label className="block text-sm text-foreground mb-1.5">
                Категорія товару <span className="text-red-500">*</span>
              </label>
              <select
                value={form.category}
                onChange={e => { setForm(prev => ({ ...prev, category: e.target.value })); setErrors(prev => ({ ...prev, category: '' })); }}
                className={`w-full px-4 py-2.5 bg-input-background text-foreground border rounded-lg outline-none focus:ring-2 focus:ring-primary/30 ${errors.category ? 'border-red-400' : 'border-border'}`}
              >
                <option value="">Оберіть категорію...</option>
                {CATEGORIES.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
              {errors.category && <p className="text-red-500 text-xs mt-1">{errors.category}</p>}
            </div>

            {/* Rating */}
            <div>
              <label className="block text-sm text-foreground mb-1.5">Оцінка</label>
              <div className="flex items-center gap-2">
                {RATINGS.map(r => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setForm(prev => ({ ...prev, rating: r }))}
                    className="focus:outline-none"
                  >
                    <Star
                      className={`w-7 h-7 transition-colors ${
                        r <= form.rating
                          ? 'fill-yellow-400 text-yellow-400'
                          : 'text-muted-foreground/30'
                      }`}
                    />
                  </button>
                ))}
                <span className="text-sm text-muted-foreground ml-2">{form.rating} / 5</span>
              </div>
            </div>

            {/* Date */}
            <div>
              <label className="block text-sm text-foreground mb-1.5">Дата відгуку</label>
              <input
                type="date"
                value={form.date}
                onChange={e => setForm(prev => ({ ...prev, date: e.target.value }))}
                className="w-full px-4 py-2.5 bg-input-background text-foreground border border-border rounded-lg outline-none focus:ring-2 focus:ring-primary/30 text-sm"
              />
            </div>

            {/* Text */}
            <div>
              <label className="block text-sm text-foreground mb-1.5">
                Текст відгуку <span className="text-red-500">*</span>
              </label>
              <textarea
                value={form.text}
                onChange={e => { setForm(prev => ({ ...prev, text: e.target.value })); setErrors(prev => ({ ...prev, text: '' })); }}
                placeholder="Детальний відгук клієнта про товар..."
                rows={4}
                className={`w-full px-4 py-2.5 bg-input-background text-foreground border rounded-lg outline-none focus:ring-2 focus:ring-primary/30 resize-none text-sm ${errors.text ? 'border-red-400' : 'border-border'}`}
              />
              {errors.text && <p className="text-red-500 text-xs mt-1">{errors.text}</p>}
              <p className="text-muted-foreground text-xs mt-1">{form.text.length} символів</p>
            </div>

            {/* Images */}
            <div>
              <label className="block text-sm text-foreground mb-1.5">Фото товару з відгуку</label>
              <div
                onDragOver={e => { e.preventDefault(); setImgDragOver(true); }}
                onDragLeave={() => setImgDragOver(false)}
                onDrop={e => { e.preventDefault(); setImgDragOver(false); handleImageFiles(e.dataTransfer.files); }}
                onClick={() => imgInputRef.current?.click()}
                className={`border-2 border-dashed rounded-lg p-5 text-center cursor-pointer transition-colors ${
                  imgDragOver ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50 hover:bg-accent/30'
                }`}
              >
                <div className="w-10 h-10 bg-accent rounded-full flex items-center justify-center mx-auto mb-2">
                  <ImageIcon className="w-5 h-5 text-muted-foreground" />
                </div>
                <p className="text-sm text-foreground mb-0.5">Перетягніть фото або натисніть</p>
                <p className="text-xs text-muted-foreground">JPG, PNG, WEBP — до 3 файлів</p>
                <input
                  ref={imgInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={e => { handleImageFiles(e.target.files); e.target.value = ''; }}
                />
              </div>

              {images.length > 0 && (
                <div className="grid grid-cols-5 gap-2 mt-3">
                  {images.map((img, idx) => (
                    <div key={idx} className="relative group aspect-square rounded-lg overflow-hidden border border-border bg-accent/30">
                      <img src={img.preview} alt={img.name} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setImages(prev => prev.filter((_, i) => i !== idx))}
                        className="absolute top-0.5 right-0.5 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <X className="w-3 h-3" />
                      </button>
                      {idx === 0 && (
                        <span className="absolute bottom-0.5 left-0.5 text-xs bg-primary text-primary-foreground px-1 py-0.5 rounded leading-none">
                          Гол.
                        </span>
                      )}
                    </div>
                  ))}
                  {images.length < 10 && (
                    <button
                      type="button"
                      onClick={() => imgInputRef.current?.click()}
                      className="aspect-square border-2 border-dashed border-border rounded-lg flex flex-col items-center justify-center gap-1 hover:border-primary/50 hover:bg-accent/30 transition-colors"
                    >
                      <Plus className="w-4 h-4 text-muted-foreground" />
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => { setForm({ author: '', product: '', category: '', rating: 5, date: TODAY, text: '' }); setImages([]); setErrors({}); setSubmitError(''); }}
                disabled={submitting}
                className="px-4 py-2.5 border border-border text-foreground rounded-lg hover:bg-accent/50 transition-colors text-sm disabled:opacity-50"
              >
                Очистити
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex items-center gap-2 flex-1 justify-center px-4 py-2.5 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors text-sm disabled:opacity-50"
              >
                <Upload className="w-4 h-4" />
                {submitting ? 'Збереження...' : 'Додати відгук'}
              </button>
            </div>
          </form>
        </div>

        {/* JSON import */}
        <div>
          <h2 className="text-foreground mb-4">Імпорт з JSON файлу</h2>

          <div
            onDragOver={e => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors mb-4 ${
              dragOver
                ? 'border-primary bg-primary/5'
                : 'border-border hover:border-primary/50 hover:bg-accent/30'
            }`}
          >
            <div className="w-14 h-14 bg-accent rounded-full flex items-center justify-center mx-auto mb-3">
              <FileJson className="w-7 h-7 text-muted-foreground" />
            </div>
            <p className="text-foreground mb-1">Перетягніть JSON файл сюди</p>
            <p className="text-muted-foreground text-sm mb-3">або натисніть для вибору файлу</p>
            <span className="inline-block px-3 py-1 bg-accent rounded-full text-xs text-muted-foreground">
              Підтримується: .json
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleFileChange}
            />
          </div>

          {jsonStatus !== 'idle' && (
            <div className={`flex items-start gap-3 rounded-xl p-4 mb-4 ${
              jsonStatus === 'preview' || jsonStatus === 'imported'
                ? 'bg-green-50 border border-green-200 text-green-700'
                : 'bg-red-50 border border-red-200 text-red-700'
            }`}>
              {jsonStatus === 'preview' || jsonStatus === 'imported'
                ? <CheckCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                : <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
              }
              <div className="flex-1">
                <p className="text-sm">{jsonMessage}</p>

                {jsonStatus === 'preview' && jsonPreview.length > 0 && (
                  <div className="mt-2 space-y-2">
                    {jsonPreview.slice(0, 3).map((r, i) => (
                      <div key={i} className="bg-white/70 rounded-lg p-2.5 text-xs">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-medium text-foreground">{r.author}</span>
                          <span className="text-muted-foreground">•</span>
                          <span className="text-muted-foreground">{r.product}</span>
                          <div className="ml-auto flex gap-0.5">
                            {Array.from({ length: 5 }, (_, idx) => (
                              <Star key={idx} className={`w-3 h-3 ${idx < r.rating ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300'}`} />
                            ))}
                          </div>
                        </div>
                        <p className="text-muted-foreground line-clamp-1">{r.text}</p>
                      </div>
                    ))}
                    {jsonPreview.length > 3 && (
                      <p className="text-xs text-muted-foreground">... та ще {jsonPreview.length - 3}</p>
                    )}
                  </div>
                )}

                {jsonStatus === 'imported' && importErrors.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {importErrors.slice(0, 5).map((msg, i) => (
                      <p key={i} className="text-xs text-red-600">{msg}</p>
                    ))}
                    {importErrors.length > 5 && (
                      <p className="text-xs text-muted-foreground">... та ще {importErrors.length - 5}</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {jsonStatus === 'preview' && (
            <div className="flex gap-3 mb-6">
              <button
                onClick={cancelImport}
                disabled={importing}
                className="flex items-center gap-2 px-4 py-2.5 border border-border text-foreground rounded-lg hover:bg-accent/50 transition-colors text-sm disabled:opacity-50"
              >
                <X className="w-4 h-4" />
                Скасувати
              </button>
              <button
                onClick={confirmImport}
                disabled={importing}
                className="flex items-center gap-2 flex-1 justify-center px-4 py-2.5 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors text-sm disabled:opacity-50"
              >
                <Upload className="w-4 h-4" />
                {importing ? 'Імпортування...' : `Імпортувати ${jsonPreview.length} відгук(ів)`}
              </button>
            </div>
          )}

          {jsonStatus === 'imported' && (
            <div className="mb-6">
              <button
                onClick={cancelImport}
                className="px-4 py-2.5 border border-border text-foreground rounded-lg hover:bg-accent/50 transition-colors text-sm"
              >
                Готово
              </button>
            </div>
          )}

          <div className="bg-card border border-border rounded-xl p-5">
            <h3 className="text-foreground text-sm mb-3">Приклад формату JSON</h3>
            <pre className="bg-accent/30 rounded-lg p-4 text-xs text-foreground overflow-x-auto leading-relaxed">
              {EXAMPLE_JSON}
            </pre>
            <div className="mt-3 space-y-1">
              <p className="text-xs text-muted-foreground"><span className="text-foreground">id</span> — унікальний ідентифікатор (рядок, необов'язково)</p>
              <p className="text-xs text-muted-foreground"><span className="text-foreground">author</span> — ім'я автора</p>
              <p className="text-xs text-muted-foreground"><span className="text-foreground">product</span> — назва товару</p>
              <p className="text-xs text-muted-foreground"><span className="text-foreground">rating</span> — оцінка від 1 до 5</p>
              <p className="text-xs text-muted-foreground"><span className="text-foreground">date</span> — дата у форматі DD.MM.YYYY</p>
              <p className="text-xs text-muted-foreground"><span className="text-foreground">text</span> — текст відгуку</p>
              <p className="text-xs text-muted-foreground"><span className="text-foreground">images</span> — масив URL-посилань на фото (необов'язково)</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

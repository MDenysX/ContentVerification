import { useState, useRef, useCallback } from 'react';
import {
  Upload, Plus, X, CheckCircle, Package, Image as ImageIcon,
  Link, AlertCircle, FileJson, Star,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { useNavigate } from 'react-router';
import { ApiError } from '../lib/api';

const CATEGORIES = [
  'Електроніка', 'Смартфони', 'Ноутбуки', 'Планшети',
  'Взуття', 'Одяг', 'Побутова техніка', 'Меблі',
  'Іграшки', 'Спорт та відпочинок', "Краса та здоров'я", 'Книги',
  'Посуд', 'Інше',
];

const EXAMPLE_JSON = `[
  {
    "id": "p-001",
    "name": "Sony WH-1000XM5 чорні",
    "category": "Електроніка",
    "description": "Бездротові навушники з шумозаглушенням. 30 год автономності. Колір: чорний.",
    "images": [
      "https://images.unsplash.com/photo-1546435770-a3e426bf472b?w=600"
    ]
  },
  {
    "id": "p-002",
    "name": "Nike Air Max 270",
    "category": "Взуття",
    "description": "Чоловічі кросівки, розмір 42, чорно-білий.",
    "images": []
  }
]`;

interface FileItem { kind: 'file'; file: File; preview: string; name: string }
interface UrlItem  { kind: 'url';  url: string; preview: string }
type ImageItem = FileItem | UrlItem;

interface JsonPreviewRow { name: string; category: string; description: string }

function isValidUrl(s: string) {
  try { const u = new URL(s.trim()); return u.protocol === 'http:' || u.protocol === 'https:'; }
  catch { return false; }
}

export function ProductUpload() {
  const { addProduct, importProducts } = useData();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  // ── Manual form ────────────────────────────────────────────────────
  const [form, setForm] = useState({ name: '', category: '', description: '' });
  const [images, setImages] = useState<ImageItem[]>([]);
  const [urlInput, setUrlInput] = useState('');
  const [urlError, setUrlError] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // ── JSON import ─────────────────────────────────────────────────────
  const [jsonDragOver, setJsonDragOver] = useState(false);
  const [jsonStatus, setJsonStatus] = useState<'idle' | 'preview' | 'error' | 'imported'>('idle');
  const [jsonMessage, setJsonMessage] = useState('');
  const [jsonPreview, setJsonPreview] = useState<JsonPreviewRow[]>([]);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);

  // ── Handlers: manual form ───────────────────────────────────────────
  const validate = () => {
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = 'Вкажіть назву товару';
    if (!form.category) errs.category = 'Оберіть категорію';
    if (!form.description.trim()) errs.description = 'Додайте опис товару';
    return errs;
  };

  const handleImageFiles = (files: FileList | null) => {
    if (!files) return;
    Array.from(files).filter(f => f.type.startsWith('image/')).forEach(file => {
      const reader = new FileReader();
      reader.onload = e => setImages(prev => [
        ...prev, { kind: 'file', file, preview: e.target?.result as string, name: file.name },
      ]);
      reader.readAsDataURL(file);
    });
  };

  const handleAddUrl = () => {
    const url = urlInput.trim();
    if (!url) return;
    if (!isValidUrl(url)) { setUrlError('Введіть коректний URL (http:// або https://)'); return; }
    if (images.some(img => img.kind === 'url' && img.url === url)) { setUrlError('Вже додано'); return; }
    setImages(prev => [...prev, { kind: 'url', url, preview: url }]);
    setUrlInput(''); setUrlError('');
  };

  const removeImage = (idx: number) => setImages(prev => prev.filter((_, i) => i !== idx));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length > 0) { setErrors(errs); return; }
    setSubmitError(''); setSubmitting(true);
    try {
      const files = images.filter((i): i is FileItem => i.kind === 'file').map(i => i.file);
      const urls  = images.filter((i): i is UrlItem  => i.kind === 'url' ).map(i => i.url);
      await addProduct({ name: form.name.trim(), category: form.category, description: form.description.trim() }, files, urls);
      setSuccess(true);
      setTimeout(() => {
        setSuccess(false);
        setForm({ name: '', category: '', description: '' });
        setImages([]); setErrors({});
      }, 2000);
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : 'Не вдалося зберегти товар.');
    } finally { setSubmitting(false); }
  };

  const reset = () => {
    setForm({ name: '', category: '', description: '' });
    setImages([]); setErrors({}); setSubmitError(''); setUrlInput(''); setUrlError('');
  };

  // ── Handlers: JSON import ───────────────────────────────────────────
  const parseJsonFile = useCallback((file: File) => {
    if (!file.name.endsWith('.json')) {
      setJsonStatus('error'); setJsonMessage('Файл повинен мати розширення .json'); setPendingFile(null); return;
    }
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const data = JSON.parse(e.target?.result as string);
        const arr = Array.isArray(data) ? data : [data];
        const parsed: JsonPreviewRow[] = arr.map((item: Record<string, unknown>) => ({
          name: String(item.name ?? ''),
          category: String(item.category ?? ''),
          description: String(item.description ?? ''),
        }));
        setJsonPreview(parsed);
        setJsonStatus('preview');
        setJsonMessage(`Знайдено ${parsed.length} товар(ів). Підтвердіть імпорт.`);
        setPendingFile(file);
      } catch {
        setJsonStatus('error'); setJsonMessage('Помилка парсингу JSON. Перевірте формат файлу.');
        setJsonPreview([]); setPendingFile(null);
      }
    };
    reader.readAsText(file);
  }, []);

  const handleJsonDrop = (e: React.DragEvent) => {
    e.preventDefault(); setJsonDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) parseJsonFile(file);
  };

  const handleJsonFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) parseJsonFile(file);
    e.target.value = '';
  };

  const confirmImport = async () => {
    if (!pendingFile) return;
    setImporting(true);
    try {
      const result = await importProducts(pendingFile);
      setJsonStatus('imported');
      setImportErrors(result.errors);
      setJsonMessage(
        result.skipped > 0
          ? `Імпортовано ${result.imported} з ${result.imported + result.skipped} товар(ів). Пропущено: ${result.skipped}.`
          : `Імпортовано ${result.imported} товар(ів).`
      );
      setJsonPreview([]); setPendingFile(null);
    } catch (err) {
      setJsonStatus('error');
      setJsonMessage(err instanceof ApiError ? err.message : 'Не вдалося імпортувати файл.');
    } finally { setImporting(false); }
  };

  const cancelImport = () => {
    setJsonStatus('idle'); setJsonMessage(''); setJsonPreview([]); setPendingFile(null); setImportErrors([]);
  };

  // ── Render ─────────────────────────────────────────────────────────
  return (
    <div className="p-8 max-w-5xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
            <Package className="w-5 h-5 text-primary" />
          </div>
          <h1 className="text-foreground">Завантаження еталонних товарів</h1>
        </div>
        <p className="text-muted-foreground">
          Додайте товар вручну або імпортуйте масово з JSON файлу
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">

        {/* ══ LEFT: Manual form ═══════════════════════════════════════ */}
        <div>
          <h2 className="text-foreground mb-4">Ручне введення товару</h2>

          {success && (
            <div className="flex items-center gap-3 bg-green-50 border border-green-200 text-green-700 rounded-xl p-4 mb-4">
              <CheckCircle className="w-5 h-5 flex-shrink-0" /><span>Товар успішно додано!</span>
            </div>
          )}
          {submitError && (
            <div className="flex items-center gap-3 bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 mb-4">
              <AlertCircle className="w-5 h-5 flex-shrink-0" /><span>{submitError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="bg-card border border-border rounded-xl p-6 space-y-5">
            {/* Name */}
            <div>
              <label className="block text-sm text-foreground mb-1.5">Назва товару <span className="text-red-500">*</span></label>
              <input type="text" value={form.name}
                onChange={e => { setForm(p => ({ ...p, name: e.target.value })); setErrors(p => ({ ...p, name: '' })); }}
                placeholder="Наприклад: Sony WH-1000XM5 чорні"
                className={`w-full px-4 py-2.5 bg-input-background text-foreground border rounded-lg outline-none focus:ring-2 focus:ring-primary/30 text-sm ${errors.name ? 'border-red-400' : 'border-border'}`}
              />
              {errors.name && <p className="text-red-500 text-xs mt-1">{errors.name}</p>}
            </div>

            {/* Category */}
            <div>
              <label className="block text-sm text-foreground mb-1.5">Категорія <span className="text-red-500">*</span></label>
              <select value={form.category}
                onChange={e => { setForm(p => ({ ...p, category: e.target.value })); setErrors(p => ({ ...p, category: '' })); }}
                className={`w-full px-4 py-2.5 bg-input-background text-foreground border rounded-lg outline-none focus:ring-2 focus:ring-primary/30 ${errors.category ? 'border-red-400' : 'border-border'}`}
              >
                <option value="">Оберіть категорію...</option>
                {CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)}
              </select>
              {errors.category && <p className="text-red-500 text-xs mt-1">{errors.category}</p>}
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm text-foreground mb-1.5">Опис товару <span className="text-red-500">*</span></label>
              <textarea value={form.description} rows={4}
                onChange={e => { setForm(p => ({ ...p, description: e.target.value })); setErrors(p => ({ ...p, description: '' })); }}
                placeholder="Характеристики, колір, розмір, матеріал..."
                className={`w-full px-4 py-2.5 bg-input-background text-foreground border rounded-lg outline-none focus:ring-2 focus:ring-primary/30 resize-none text-sm ${errors.description ? 'border-red-400' : 'border-border'}`}
              />
              {errors.description && <p className="text-red-500 text-xs mt-1">{errors.description}</p>}
              <p className="text-muted-foreground text-xs mt-1">{form.description.length} символів</p>
            </div>

            {/* Image drop zone */}
            <div>
              <label className="block text-sm text-foreground mb-2">Фото товару</label>
              <div
                onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={e => { e.preventDefault(); setDragOver(false); handleImageFiles(e.dataTransfer.files); }}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all ${
                  dragOver ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50 hover:bg-accent/30'
                }`}
              >
                <div className={`w-10 h-10 rounded-full flex items-center justify-center mx-auto mb-2 transition-colors ${dragOver ? 'bg-primary/10' : 'bg-accent'}`}>
                  <ImageIcon className={`w-5 h-5 ${dragOver ? 'text-primary' : 'text-muted-foreground'}`} />
                </div>
                <p className="text-sm text-foreground mb-0.5">{dragOver ? 'Відпустіть для завантаження' : 'Перетягніть зображення'}</p>
                <p className="text-xs text-muted-foreground">або натисніть · JPG, PNG, WEBP</p>
                <input ref={fileInputRef} type="file" accept="image/*" multiple className="hidden"
                  onChange={e => { handleImageFiles(e.target.files); e.target.value = ''; }} />
              </div>

              {/* URL input */}
              <div className="flex gap-2 mt-3">
                <div className="relative flex-1">
                  <Link className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <input type="url" value={urlInput} placeholder="https://... або пряме CDN-посилання"
                    onChange={e => { setUrlInput(e.target.value); setUrlError(''); }}
                    onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), handleAddUrl())}
                    className={`w-full pl-8 pr-3 py-2 bg-input-background text-foreground border rounded-lg outline-none focus:ring-2 focus:ring-primary/30 text-xs ${urlError ? 'border-red-400' : 'border-border'}`}
                  />
                </div>
                <button type="button" onClick={handleAddUrl}
                  className="flex items-center gap-1.5 px-3 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 text-xs whitespace-nowrap">
                  <Plus className="w-3.5 h-3.5" />Додати URL
                </button>
              </div>
              {urlError && <p className="text-red-500 text-xs mt-1">{urlError}</p>}

              {/* Preview grid */}
              {images.length > 0 && (
                <div className="grid grid-cols-5 gap-2 mt-3">
                  {images.map((img, idx) => (
                    <div key={idx} className="relative group aspect-square rounded-lg overflow-hidden border border-border bg-accent/30">
                      <img src={img.preview} alt="" className="w-full h-full object-cover"
                        onError={e => { (e.target as HTMLImageElement).src = ''; }} />
                      <span className={`absolute top-0.5 left-0.5 text-xs px-1 py-0.5 rounded leading-none ${img.kind === 'url' ? 'bg-blue-500/90 text-white' : 'bg-gray-800/80 text-white'}`}>
                        {img.kind === 'url' ? 'URL' : 'FILE'}
                      </span>
                      {idx === 0 && <span className="absolute bottom-0.5 left-0.5 text-xs bg-primary/90 text-primary-foreground px-1 py-0.5 rounded leading-none">Гол.</span>}
                      <button type="button" onClick={() => removeImage(idx)}
                        className="absolute top-0.5 right-0.5 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                  {images.length < 10 && (
                    <button type="button" onClick={() => fileInputRef.current?.click()}
                      className="aspect-square border-2 border-dashed border-border rounded-lg flex items-center justify-center hover:border-primary/50 hover:bg-accent/30 transition-colors">
                      <Plus className="w-4 h-4 text-muted-foreground" />
                    </button>
                  )}
                </div>
              )}
              {images.length > 0 && (
                <p className="text-muted-foreground text-xs mt-2">
                  {images.filter(i => i.kind === 'file').length} файл(ів) · {images.filter(i => i.kind === 'url').length} URL · {images.length}/10
                </p>
              )}
            </div>

            {/* Actions */}
            <div className="flex gap-3 pt-1">
              <button type="button" onClick={() => navigate('/products')} disabled={submitting}
                className="px-4 py-2.5 border border-border text-foreground rounded-lg hover:bg-accent/50 text-sm disabled:opacity-50">
                Скасувати
              </button>
              <button type="button" onClick={reset} disabled={submitting}
                className="px-4 py-2.5 border border-border text-foreground rounded-lg hover:bg-accent/50 text-sm disabled:opacity-50">
                Очистити
              </button>
              <button type="submit" disabled={submitting}
                className="flex items-center gap-2 flex-1 justify-center px-4 py-2.5 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 text-sm disabled:opacity-50">
                <Upload className="w-4 h-4" />
                {submitting ? 'Збереження...' : 'Додати товар'}
              </button>
            </div>
          </form>
        </div>

        {/* ══ RIGHT: JSON import ══════════════════════════════════════ */}
        <div>
          <h2 className="text-foreground mb-4">Імпорт з JSON файлу</h2>

          {/* Drop zone */}
          <div
            onDragOver={e => { e.preventDefault(); setJsonDragOver(true); }}
            onDragLeave={() => setJsonDragOver(false)}
            onDrop={handleJsonDrop}
            onClick={() => jsonInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors mb-4 ${
              jsonDragOver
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
            <input ref={jsonInputRef} type="file" accept=".json,application/json" className="hidden"
              onChange={handleJsonFileChange} />
          </div>

          {/* Status banner */}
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
                    {jsonPreview.slice(0, 3).map((p, i) => (
                      <div key={i} className="bg-white/70 rounded-lg p-2.5 text-xs">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="font-medium text-foreground truncate">{p.name || '—'}</span>
                          <span className="ml-auto shrink-0 px-2 py-0.5 bg-primary/10 text-primary rounded-full text-xs">{p.category || '—'}</span>
                        </div>
                        <p className="text-muted-foreground line-clamp-1">{p.description || '—'}</p>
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

          {/* Confirm / cancel */}
          {jsonStatus === 'preview' && (
            <div className="flex gap-3 mb-6">
              <button onClick={cancelImport} disabled={importing}
                className="flex items-center gap-2 px-4 py-2.5 border border-border text-foreground rounded-lg hover:bg-accent/50 text-sm disabled:opacity-50">
                <X className="w-4 h-4" />Скасувати
              </button>
              <button onClick={confirmImport} disabled={importing}
                className="flex items-center gap-2 flex-1 justify-center px-4 py-2.5 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 text-sm disabled:opacity-50">
                <Upload className="w-4 h-4" />
                {importing ? 'Імпортування...' : `Імпортувати ${jsonPreview.length} товар(ів)`}
              </button>
            </div>
          )}

          {jsonStatus === 'imported' && (
            <div className="mb-6">
              <button onClick={cancelImport}
                className="px-4 py-2.5 border border-border text-foreground rounded-lg hover:bg-accent/50 text-sm">
                Готово
              </button>
            </div>
          )}

          {/* Example format */}
          <div className="bg-card border border-border rounded-xl p-5">
            <h3 className="text-foreground text-sm mb-3">Приклад формату JSON</h3>
            <pre className="bg-accent/30 rounded-lg p-4 text-xs text-foreground overflow-x-auto leading-relaxed whitespace-pre-wrap break-words">
              {EXAMPLE_JSON}
            </pre>
            <div className="mt-3 space-y-1">
              <p className="text-xs text-muted-foreground"><span className="text-foreground">id</span> — унікальний ідентифікатор (необов'язково, генерується автоматично)</p>
              <p className="text-xs text-muted-foreground"><span className="text-foreground">name</span> — назва товару <span className="text-red-500">*</span></p>
              <p className="text-xs text-muted-foreground"><span className="text-foreground">category</span> — категорія товару <span className="text-red-500">*</span></p>
              <p className="text-xs text-muted-foreground"><span className="text-foreground">description</span> — опис товару <span className="text-red-500">*</span></p>
              <p className="text-xs text-muted-foreground"><span className="text-foreground">images</span> — масив URL-посилань на зображення (необов'язково)</p>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}

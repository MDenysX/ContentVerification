import { useState, useMemo } from 'react';
import { Package, Search, Calendar, Tag, ChevronLeft, ChevronRight, SortAsc, SortDesc, Plus, Loader2, Trash2 } from 'lucide-react';
import { useData } from '../context/DataContext.js';
import { resolveImageUrl } from '../lib/api';
import { ImageWithFallback } from '../components/figma/ImageWithFallback';
import { useNavigate } from 'react-router';

const PAGE_SIZE = 6;

type SortField = 'date' | 'category' | 'name';
type SortOrder = 'asc' | 'desc';

export function ProductCatalog() {
  const { products, loadingProducts, deleteProduct } = useData();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  const [page, setPage] = useState(1);

  const categories = useMemo(
    () => [...new Set(products.map(p => p.category))].sort(),
    [products]
  );

  const filtered = useMemo(() => {
    let result = products;
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        p => p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)
      );
    }
    if (filterCategory) {
      result = result.filter(p => p.category === filterCategory);
    }
    return [...result].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'date') {
        cmp = a.date.localeCompare(b.date);
      } else if (sortField === 'category') {
        cmp = a.category.localeCompare(b.category);
      } else {
        cmp = a.name.localeCompare(b.name);
      }
      return sortOrder === 'asc' ? cmp : -cmp;
    });
  }, [products, search, filterCategory, sortField, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const handleDeleteConfirm = async (id: string) => {
    setDeletingId(id);
    setConfirmDeleteId(null);
    try {
      await deleteProduct(id);
    } finally {
      setDeletingId(null);
    }
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
    setPage(1);
  };

  const formatDate = (d: string) => {
    const [y, m, day] = d.split('-');
    return `${day}.${m}.${y}`;
  };

  const SortButton = ({ field, label }: { field: SortField; label: string }) => (
    <button
      onClick={() => handleSort(field)}
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm transition-colors ${
        sortField === field
          ? 'bg-primary text-primary-foreground'
          : 'bg-accent/50 text-muted-foreground hover:bg-accent hover:text-foreground'
      }`}
    >
      {label}
      {sortField === field ? (
        sortOrder === 'asc' ? <SortAsc className="w-3.5 h-3.5" /> : <SortDesc className="w-3.5 h-3.5" />
      ) : (
        <SortAsc className="w-3.5 h-3.5 opacity-40" />
      )}
    </button>
  );

  return (
    <div className="p-8">
      {/* Header */}
      <div className="flex items-start justify-between mb-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
              <Package className="w-5 h-5 text-primary" />
            </div>
            <h1 className="text-foreground">Каталог еталонних товарів</h1>
          </div>
          <p className="text-muted-foreground">
            Перегляд та управління базою еталонних товарів ({products.length} товарів)
          </p>
        </div>
        <button
          onClick={() => navigate('/products/upload')}
          className="flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Додати товар
        </button>
      </div>

      {/* Filters & Sort */}
      <div className="bg-card border border-border rounded-xl p-4 mb-6">
        <div className="flex flex-wrap gap-4 items-center">
          {/* Search */}
          <div className="relative flex-1 min-w-52">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Пошук за назвою або описом..."
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(1); }}
              className="w-full pl-9 pr-4 py-2 bg-input-background text-foreground border border-border rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>

          {/* Category filter */}
          <div className="relative">
            <Tag className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <select
              value={filterCategory}
              onChange={e => { setFilterCategory(e.target.value); setPage(1); }}
              className="pl-9 pr-8 py-2 bg-input-background text-foreground border border-border rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary/30 appearance-none"
            >
              <option value="">Всі категорії</option>
              {categories.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          {/* Sort buttons */}
          <div className="flex items-center gap-2 ml-auto">
            <span className="text-sm text-muted-foreground">Сортування:</span>
            <SortButton field="name" label="Назва" />
            <SortButton field="category" label="Категорія" />
            <SortButton field="date" label="Дата" />
          </div>
        </div>
      </div>

      {/* Loading state */}
      {loadingProducts ? (
        <div className="bg-card border border-border rounded-xl p-12 text-center mb-8">
          <Loader2 className="w-8 h-8 text-muted-foreground animate-spin mx-auto mb-4" />
          <p className="text-muted-foreground text-sm">Завантаження товарів...</p>
        </div>
      ) : paginated.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 mb-8">
          {paginated.map(product => (
            <div
              key={product.id}
              className="bg-card border border-border rounded-xl overflow-hidden hover:shadow-lg transition-shadow flex flex-col"
            >
              {/* Image */}
              <div className="aspect-[4/3] bg-accent/30 overflow-hidden">
                {product.images[0] ? (
                  <ImageWithFallback
                    src={resolveImageUrl(product.images[0])}
                    alt={product.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Package className="w-12 h-12 text-muted-foreground/40" />
                  </div>
                )}
              </div>

              {/* Content */}
              <div className="p-5 flex flex-col flex-1">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <h3 className="text-foreground leading-tight line-clamp-2">{product.name}</h3>
                </div>

                <div className="flex items-center gap-2 mb-3">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-primary/10 text-primary rounded-full text-xs">
                    <Tag className="w-3 h-3" />
                    {product.category}
                  </span>
                </div>

                <p className="text-muted-foreground text-sm line-clamp-3 flex-1 mb-4">
                  {product.description}
                </p>

                {/* Multiple images indicator */}
                {product.images.length > 1 && (
                  <div className="flex gap-1.5 mb-3">
                    {product.images.slice(0, 4).map((img, idx) => (
                      <div key={idx} className="w-10 h-10 rounded border border-border overflow-hidden bg-accent/30">
                        <ImageWithFallback
                          src={resolveImageUrl(img)}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ))}
                    {product.images.length > 4 && (
                      <div className="w-10 h-10 rounded border border-border bg-accent/50 flex items-center justify-center text-xs text-muted-foreground">
                        +{product.images.length - 4}
                      </div>
                    )}
                  </div>
                )}

                <div className="pt-3 border-t border-border mt-auto">
                  {confirmDeleteId === product.id ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-red-600">Видалити товар?</span>
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1 text-xs border border-border rounded-lg hover:bg-accent/50 transition-colors"
                        >
                          Скасувати
                        </button>
                        <button
                          onClick={() => handleDeleteConfirm(product.id)}
                          disabled={deletingId === product.id}
                          className="px-2.5 py-1 text-xs bg-red-500 hover:bg-red-600 text-white rounded-lg transition-colors disabled:opacity-50"
                        >
                          {deletingId === product.id ? '...' : 'Видалити'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Додано: {formatDate(product.date)}</span>
                      </div>
                      <button
                        onClick={() => setConfirmDeleteId(product.id)}
                        className="p-1.5 text-muted-foreground hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                        title="Видалити товар"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-card border border-border rounded-xl p-12 text-center mb-8">
          <div className="w-16 h-16 bg-accent rounded-full flex items-center justify-center mx-auto mb-4">
            <Search className="w-8 h-8 text-muted-foreground" />
          </div>
          <h3 className="text-foreground mb-2">Товари не знайдено</h3>
          <p className="text-muted-foreground text-sm">Спробуйте змінити параметри пошуку або фільтри</p>
        </div>
      )}

      {/* Pagination */}
      {!loadingProducts && totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Показано {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filtered.length)} з {filtered.length}
          </p>
          <div className="flex items-center gap-2">
            <button
              disabled={page === 1}
              onClick={() => setPage(p => p - 1)}
              className="p-2 rounded-lg border border-border text-muted-foreground hover:bg-accent hover:text-foreground transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => {
              const show = p === 1 || p === totalPages || Math.abs(p - page) <= 1;
              const showEllipsisBefore = p === page - 2 && page > 3;
              const showEllipsisAfter = p === page + 2 && page < totalPages - 2;
              if (!show) return null;
              return (
                <span key={p}>
                  {showEllipsisBefore && <span className="px-2 text-muted-foreground">…</span>}
                  <button
                    onClick={() => setPage(p)}
                    className={`w-9 h-9 rounded-lg text-sm transition-colors ${
                      p === page
                        ? 'bg-primary text-primary-foreground'
                        : 'border border-border text-muted-foreground hover:bg-accent hover:text-foreground'
                    }`}
                  >
                    {p}
                  </button>
                  {showEllipsisAfter && <span className="px-2 text-muted-foreground">…</span>}
                </span>
              );
            })}

            <button
              disabled={page === totalPages}
              onClick={() => setPage(p => p + 1)}
              className="p-2 rounded-lg border border-border text-muted-foreground hover:bg-accent hover:text-foreground transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

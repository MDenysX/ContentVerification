import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../lib/api';
import type {
  Product, Review, ReviewImportResult, ProductImportResult,
} from '../lib/api';

export type { Product, Review, ProductImportResult } from '../lib/api';

// ── Constants ─────────────────────────────────────────────────────────────────
const FETCH_ALL_PAGE_SIZE = 1000;

// ── Types ─────────────────────────────────────────────────────────────────────
interface NewProductInput {
  name: string;
  category: string;
  description: string;
}

interface DataContextValue {
  // Products
  products: Product[];
  loadingProducts: boolean;
  addProduct: (data: NewProductInput, images: File[], imageUrls?: string[]) => Promise<Product>;
  deleteProduct: (id: string) => Promise<void>;
  importProducts: (file: File) => Promise<ProductImportResult>;

  // Reviews
  reviews: Review[];
  loadingReviews: boolean;
  addReview: (data: FormData) => Promise<Review>;
  importReviews: (file: File) => Promise<ReviewImportResult>;
  refreshReviews: () => Promise<void>;

  // Bulk analysis — persists across page navigation
  analyzingAll: boolean;
  analyzeProgress: { done: number; total: number } | null;
  analyzeAll: () => Promise<void>;
}

// ── Context ───────────────────────────────────────────────────────────────────
export const DataContext = createContext<DataContextValue | null>(null);

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}

// ── Provider ──────────────────────────────────────────────────────────────────
export function DataProvider({ children }: { children: React.ReactNode }) {
  const [products,       setProducts]       = useState<Product[]>([]);
  const [reviews,        setReviews]        = useState<Review[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [analyzingAll,    setAnalyzingAll]    = useState(false);
  const [analyzeProgress, setAnalyzeProgress] = useState<{ done: number; total: number } | null>(null);
  const [loadingReviews,  setLoadingReviews]  = useState(true);

  // ── Load products ──────────────────────────────────────────────────────────
  const fetchProducts = useCallback(async () => {
    setLoadingProducts(true);
    try {
      const res = await api.products.list({ pageSize: FETCH_ALL_PAGE_SIZE });
      setProducts(res.items);
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  // ── Load reviews ───────────────────────────────────────────────────────────
  const fetchReviews = useCallback(async () => {
    setLoadingReviews(true);
    try {
      const res = await api.reviews.list({ pageSize: FETCH_ALL_PAGE_SIZE });
      setReviews(res.items);
    } finally {
      setLoadingReviews(false);
    }
  }, []);

  useEffect(() => { void fetchProducts(); }, [fetchProducts]);
  useEffect(() => { void fetchReviews();  }, [fetchReviews]);

  // ── Products actions ───────────────────────────────────────────────────────
  const addProduct = useCallback(async (
    data: NewProductInput,
    images: File[] = [],
    imageUrls: string[] = [],
  ) => {
    const product = await api.products.create(data, images, imageUrls);
    setProducts(prev => [product, ...prev]);
    return product;
  }, []);

  const deleteProduct = useCallback(async (id: string) => {
    await api.products.delete(id);
    setProducts(prev => prev.filter(p => p.id !== id));
  }, []);

  const importProducts = useCallback(async (file: File) => {
    const result = await api.products.importJson(file);
    if (result.items.length > 0) {
      setProducts(prev => {
        const existingIds = new Set(prev.map(p => p.id));
        const newItems = result.items.filter(p => !existingIds.has(p.id));
        return [...newItems, ...prev];
      });
    }
    return result;
  }, []);

  // ── Reviews actions ────────────────────────────────────────────────────────
  const addReview = useCallback(async (data: FormData) => {
    const review = await api.reviews.create(data);
    setReviews(prev => [review, ...prev]);
    return review;
  }, []);

  const importReviews = useCallback(async (file: File) => {
    const result = await api.reviews.importJson(file);
    if (result.items.length > 0) {
      setReviews(prev => {
        const existingIds = new Set(prev.map(r => r.id));
        const newItems = result.items.filter(r => !existingIds.has(r.id));
        return [...newItems, ...prev];
      });
    }
    return result;
  }, []);

  const refreshReviews = useCallback(async () => {
    setLoadingReviews(true);
    try {
      const res = await api.reviews.list({ pageSize: FETCH_ALL_PAGE_SIZE });
      setReviews(res.items);
    } finally {
      setLoadingReviews(false);
    }
  }, []);

  const analyzeAll = useCallback(async () => {
    if (analyzingAll) return;
    // Snapshot reviews at call time so we don't re-close over stale state
    const snapshot = await api.reviews.list({ pageSize: FETCH_ALL_PAGE_SIZE });
    const toAnalyze = snapshot.items.filter((r) => !r.analysis);
    if (toAnalyze.length === 0) return;
    setReviews(snapshot.items);
    setAnalyzingAll(true);
    setAnalyzeProgress({ done: 0, total: toAnalyze.length });
    for (let i = 0; i < toAnalyze.length; i++) {
      try { await api.reviews.analyze(toAnalyze[i].id); } catch { /* skip */ }
      setAnalyzeProgress({ done: i + 1, total: toAnalyze.length });
    }
    // Final refresh so all analysis results appear
    const final = await api.reviews.list({ pageSize: FETCH_ALL_PAGE_SIZE });
    setReviews(final.items);
    setAnalyzingAll(false);
    setAnalyzeProgress(null);
  }, [analyzingAll]);

  // ── Context value ──────────────────────────────────────────────────────────
  return (
    <DataContext.Provider value={{
      products,
      loadingProducts,
      addProduct,
      deleteProduct,
      importProducts,
      reviews,
      loadingReviews,
      addReview,
      importReviews,
      refreshReviews,
      analyzingAll,
      analyzeProgress,
      analyzeAll,
    }}>
      {children}
    </DataContext.Provider>
  );
}

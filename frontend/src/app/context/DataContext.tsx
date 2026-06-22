import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { api } from '../lib/api';
import type { Product, Review, ReviewImportResult, ProductImportResult } from '../lib/api';

export type { Product, Review, ProductImportResult } from '../lib/api';

interface NewProductInput {
  name: string;
  category: string;
  description: string;
}
interface NewReviewInput {
  author: string;
  product: string;
  category: string;
  rating: number;
  date: string;
  text: string;
}

interface DataContextType {
  products: Product[];
  reviews: Review[];
  loadingProducts: boolean;
  loadingReviews: boolean;
  refreshProducts: () => Promise<void>;
  refreshReviews: () => Promise<void>;
  addProduct: (data: NewProductInput, images: File[], imageUrls?: string[]) => Promise<Product>;
  addReview: (data: NewReviewInput, images: File[]) => Promise<Review>;
  importReviews: (file: File) => Promise<ReviewImportResult>;
  importProducts: (file: File) => Promise<ProductImportResult>;
}

const DataContext = createContext<DataContextType | null>(null);

// The backend stores everything in two flat JSON files (no real DB), so
// "fetch everything in one page" is a reasonable stand-in for a dedicated
// list-all endpoint at this scale. Swap this for real server-side paging
// (api.products.list / api.reviews.list already support page/pageSize) if
// the catalog or review volume outgrows that.
const FETCH_ALL_PAGE_SIZE = 1000;

export function DataProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [loadingReviews, setLoadingReviews] = useState(true);

  const refreshProducts = useCallback(async () => {
    setLoadingProducts(true);
    try {
      const res = await api.products.list({ pageSize: FETCH_ALL_PAGE_SIZE });
      setProducts(res.items);
    } finally {
      setLoadingProducts(false);
    }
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

  useEffect(() => {
    void refreshProducts();
    void refreshReviews();
  }, [refreshProducts, refreshReviews]);

  const addProduct = useCallback(async (data: NewProductInput, images: File[], imageUrls: string[] = []) => {
    const product = await api.products.create(data, images, imageUrls);
    setProducts(prev => [product, ...prev]);
    return product;
  }, []);

  const addReview = useCallback(async (data: NewReviewInput, images: File[]) => {
    const review = await api.reviews.create(data, images);
    setReviews(prev => [review, ...prev]);
    return review;
  }, []);

  const importProducts = useCallback(async (file: File) => {
    const result = await api.products.importJson(file);
    if (result.items.length > 0) {
      setProducts(prev => [...result.items, ...prev]);
    }
    return result;
  }, []);

  const importReviews = useCallback(async (file: File) => {
    const result = await api.reviews.importJson(file);
    if (result.items.length > 0) {
      setReviews(prev => [...result.items, ...prev]);
    }
    return result;
  }, []);

  return (
    <DataContext.Provider
      value={{
        products,
        reviews,
        loadingProducts,
        loadingReviews,
        refreshProducts,
        refreshReviews,
        addProduct,
        addReview,
        importReviews,
        importProducts,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used within DataProvider');
  return ctx;
}

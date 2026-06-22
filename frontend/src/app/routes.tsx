import { createBrowserRouter } from "react-router";
import { Layout } from "./components/Layout";
import { Dashboard } from "./pages/Dashboard";
import { ReviewsList } from "./pages/ReviewsList";
import { ReviewDetail } from "./pages/ReviewDetail";
import { Moderation } from "./pages/Moderation";
import { ProductUpload } from './pages/ProductUpload';
import { ProductCatalog } from './pages/ProductCatalog';
import { ReviewUpload } from './pages/ReviewUpload';

export const router = createBrowserRouter([
  {
    path: "/",
    Component: Layout,
    children: [
      { index: true, Component: Dashboard },
      { path: "reviews", Component: ReviewsList },
      { path: "reviews/:id", Component: ReviewDetail },
      { path: 'reviews/upload', Component: ReviewUpload },
      { path: "moderation", Component: Moderation },
      { path: 'products', Component: ProductCatalog },
      { path: 'products/upload', Component: ProductUpload },
    ],
  },
]);

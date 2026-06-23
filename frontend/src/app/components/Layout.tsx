import { useContext } from "react";
import { Outlet, Link, useLocation } from "react-router";
import {
  AlertTriangle,
  FileText,
  Upload,
  Package,
  Settings,
  LayoutDashboard,
  PlusCircle,
  Loader2,
} from "lucide-react";
import { DataContext } from "../context/DataContext";

export function Layout() {
  const location = useLocation();

  const isActive = (path: string) => location.pathname === path;

  const ctx            = useContext(DataContext);
  const analyzingAll   = ctx?.analyzingAll   ?? false;
  const analyzeProgress = ctx?.analyzeProgress ?? null;

  const navItems = [
    { path: "/", icon: LayoutDashboard, label: "Дашборд" },
  ];

  const analysisItems = [
    { path: "/reviews",        label: "Аналіз відгуків",    icon: FileText },
    { path: "/reviews/upload", label: "Завантажити відгуки", icon: Upload },
  ];

  const moderationItems = [
    { path: "/moderation",      label: "Модерація",       icon: Settings },
    { path: "/products",        label: "Каталог товарів", icon: Package },
    { path: "/products/upload", label: "Додати товар",    icon: PlusCircle },
  ];

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar */}
      <aside className="w-64 bg-[#1a1a1a] text-white flex flex-col">
        {/* Logo */}
        <div className="p-6 flex items-center gap-3">
          <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center">
            <AlertTriangle className="w-6 h-6 text-black" />
          </div>
          <div>
            <h1 className="text-sm">Аналіз товарів</h1>
            <p className="text-xs text-gray-400">Система моніторингу</p>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 space-y-6">
          <div>
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.path);
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${
                    active ? "bg-white text-black" : "text-gray-300 hover:bg-gray-800"
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-sm">{item.label}</span>
                </Link>
              );
            })}
          </div>

          <div>
            <button className="flex items-center justify-between w-full px-3 py-2 text-xs text-gray-400 hover:text-white">
              <span>Модуль аналізу</span>
            </button>
            <div className="space-y-1 mt-2">
              {analysisItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.path);
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                      active ? "text-white bg-gray-800" : "text-gray-400 hover:text-white hover:bg-gray-800"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          <div>
            <button className="flex items-center justify-between w-full px-3 py-2 text-xs text-gray-400 hover:text-white">
              <span>Управління</span>
            </button>
            <div className="space-y-1 mt-2">
              {moderationItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.path);
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                      active ? "text-white bg-gray-800" : "text-gray-400 hover:text-white hover:bg-gray-800"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto flex flex-col">
        {/* Persistent analysis progress bar */}
        {analyzingAll && analyzeProgress && (
          <div className="bg-gray-900 px-6 py-2 flex items-center gap-3 shrink-0">
            <Loader2 className="w-4 h-4 text-white animate-spin shrink-0" />
            <div className="flex-1">
              <div className="flex justify-between text-xs text-gray-300 mb-1">
                <span>Аналіз відгуків…</span>
                <span>{analyzeProgress.done} / {analyzeProgress.total}</span>
              </div>
              <div className="h-1 bg-gray-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-white rounded-full transition-all duration-300"
                  style={{ width: `${(analyzeProgress.done / analyzeProgress.total) * 100}%` }}
                />
              </div>
            </div>
          </div>
        )}
        <div className="flex-1 overflow-auto">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

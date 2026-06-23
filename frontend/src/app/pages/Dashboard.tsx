import { useEffect, useState } from "react";
import { Package, AlertTriangle, CheckCircle, MessageSquare, Loader2 } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { api } from "../lib/api";
import type { DashboardStats, ProblemType, WeeklyPoint } from "../lib/api";

// Backend only returns {name, value} for problem types — color is a display
// concern, assigned client-side in the order the backend ranks them (most
// common issue first, per problemTypes.most_common() in dashboard.py).
const PROBLEM_COLORS = [
  '#ef4444', '#8b5cf6', '#f59e0b', '#3b82f6', '#ec4899', '#14b8a6',
  '#10b981', '#f97316', '#6366f1', '#84cc16', '#e11d48', '#0ea5e9',
  '#a855f7', '#d97706',
];

export function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [weeklyData, setWeeklyData] = useState<WeeklyPoint[]>([]);
  const [problemTypes, setProblemTypes] = useState<ProblemType[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [statsRes, weeklyRes, problemsRes] = await Promise.all([
          api.dashboard.stats(),
          api.dashboard.weekly(),
          api.dashboard.problemTypes(),
        ]);
        if (cancelled) return;
        setStats(statsRes);
        setWeeklyData(weeklyRes);
        setProblemTypes(problemsRes);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const statCards = stats
    ? [
        { label: "Всього товарів", value: stats.totalProducts.toLocaleString('uk-UA'), icon: Package, color: "bg-blue-50", iconColor: "text-blue-500" },
        { label: "Невідповідностей", value: stats.mismatches.toLocaleString('uk-UA'), icon: AlertTriangle, color: "bg-red-50", iconColor: "text-red-500" },
        { label: "Перевірено", value: stats.verified.toLocaleString('uk-UA'), icon: CheckCircle, color: "bg-green-50", iconColor: "text-green-500" },
        { label: "Відгуків", value: stats.reviewsCount.toLocaleString('uk-UA'), icon: MessageSquare, color: "bg-purple-50", iconColor: "text-purple-500" },
      ]
    : [];

  const coloredProblemTypes = problemTypes.map((p, i) => ({ ...p, color: PROBLEM_COLORS[i % PROBLEM_COLORS.length] }));

  return (
    <div className="p-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl mb-2">Дашборд</h1>
        <p className="text-gray-500">Огляд системи аналізу товарів та відгуків</p>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl p-12 text-center shadow-sm">
          <Loader2 className="w-8 h-8 text-gray-400 animate-spin mx-auto mb-4" />
          <p className="text-gray-500 text-sm">Завантаження статистики...</p>
        </div>
      ) : (
        <>
          {/* Stats Grid */}
          <div className="grid grid-cols-4 gap-6 mb-8">
            {statCards.map((stat, index) => {
              const Icon = stat.icon;
              return (
                <div key={index} className="bg-white rounded-2xl p-6 shadow-sm">
                  <div className="flex items-start justify-between mb-4">
                    <div>
                      <p className="text-gray-500 text-sm mb-1">{stat.label}</p>
                      <p className="text-3xl">{stat.value}</p>
                    </div>
                    <div className={`${stat.color} w-12 h-12 rounded-xl flex items-center justify-center`}>
                      <Icon className={`w-6 h-6 ${stat.iconColor}`} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Charts */}
          <div className="grid grid-cols-2 gap-6">
            {/* Weekly Analysis */}
            <div className="bg-white rounded-2xl p-6 shadow-sm">
              <h2 className="text-lg mb-6">Тижневий аналіз</h2>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={weeklyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="day" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="verified" fill="#22a039" radius={[8, 8, 0, 0]} />
                  <Bar dataKey="rejected" fill="#ef4444" radius={[8, 8, 0, 0]} />
                  <Bar dataKey="pending"  fill="#f59e0b" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Problem Types */}
            <div className="bg-white rounded-2xl p-6 shadow-sm">
              <h2 className="text-lg mb-6">Типи проблем</h2>
              {coloredProblemTypes.length === 0 ? (
                <p className="text-gray-500 text-sm text-center py-12">Ще немає проаналізованих відгуків з виявленими проблемами</p>
              ) : (
                <>
                  <div className="flex items-center justify-center">
                    <ResponsiveContainer width="100%" height={300}>
                      <PieChart>
                        <Pie
                          data={coloredProblemTypes}
                          cx="50%"
                          cy="50%"
                          outerRadius={100}
                          dataKey="value"
                        >
                          {coloredProblemTypes.map((entry, index) => (
                            <Cell key={`pie-cell-${entry.name}-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="mt-4 space-y-2">
                    {coloredProblemTypes.map((type, index) => (
                      <div key={index} className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full" style={{ backgroundColor: type.color }}></div>
                          <span className="text-sm text-gray-600">{type.name}</span>
                        </div>
                        <span className="text-sm">{type.value}%</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function getCategoryColor(category?: string) {
  if (!category) return "bg-slate-100 text-slate-500 border-slate-200";
  
  const colors: Record<string, string> = {
    "Makanan": "bg-orange-50 text-orange-700 border-orange-200",
    "Minuman": "bg-blue-50 text-blue-700 border-blue-200",
    "Sembako": "bg-emerald-50 text-emerald-700 border-emerald-200",
    "Rokok": "bg-red-50 text-red-700 border-red-200",
    "Perawatan": "bg-purple-50 text-purple-700 border-purple-200",
    "Lainnya": "bg-gray-50 text-gray-700 border-gray-200",
  };
  
  return colors[category] || "bg-slate-100 text-slate-500 border-slate-200";
}

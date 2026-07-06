"use client";

import React from 'react';
import { useAuth, signIn } from '@/lib/firebase';
import { Package } from 'lucide-react';

export default function AuthWrapper({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-md bg-white rounded-3xl p-8 shadow-sm border border-slate-200 text-center">
          <div className="w-16 h-16 bg-indigo-50 rounded-2xl flex items-center justify-center mx-auto mb-6 text-indigo-600 shadow-sm border border-indigo-100">
            <Package className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mb-2 tracking-tight">Kelontong POS</h1>
          <p className="text-slate-500 mb-8 text-sm">Masuk untuk mengelola kasir dan inventaris toko Anda dengan aman (didukung oleh Firebase).</p>
          
          <button 
            onClick={signIn}
            className="w-full bg-slate-900 hover:bg-slate-800 text-white font-medium py-3 px-4 rounded-xl transition-colors shadow-sm text-sm"
          >
            Lanjutkan dengan Google
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

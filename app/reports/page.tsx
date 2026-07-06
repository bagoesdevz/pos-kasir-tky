"use client";

import React, { useState, useMemo } from 'react';
import AppShell from '@/components/AppShell';
import { transactionsRef, Transaction } from '@/lib/db';
import { auth } from '@/lib/firebase';
import { useCollection } from 'react-firebase-hooks/firestore';
import { query, where, orderBy } from 'firebase/firestore';
import { BarChart3, TrendingUp, Package, Calendar } from 'lucide-react';
import { startOfDay, endOfDay, subDays, isWithinInterval, parseISO, format } from 'date-fns';

type DateFilter = 'today' | 'week' | 'month' | 'all' | 'custom';

export default function ReportsPage() {
  const userId = auth.currentUser?.uid;
  const q = userId ? query(transactionsRef, where('userId', '==', userId), orderBy('created_at', 'desc')) : null;
  const [transactionsSnapshot] = useCollection(q);
  const transactions = (transactionsSnapshot?.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Transaction[]) || [];
  
  const [dateFilter, setDateFilter] = useState<DateFilter>('today');
  const [customStartDate, setCustomStartDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [customEndDate, setCustomEndDate] = useState(format(new Date(), 'yyyy-MM-dd'));

  const filteredTransactions = useMemo(() => {
    const today = new Date();
    let start: Date;
    let end: Date = endOfDay(today);

    if (dateFilter === 'today') {
      start = startOfDay(today);
    } else if (dateFilter === 'week') {
      start = startOfDay(subDays(today, 6)); // Last 7 days including today
    } else if (dateFilter === 'month') {
      start = startOfDay(subDays(today, 29)); // Last 30 days including today
    } else if (dateFilter === 'custom') {
      start = startOfDay(parseISO(customStartDate));
      end = endOfDay(parseISO(customEndDate));
    } else {
      // 'all'
      return transactions;
    }

    return transactions.filter(tx => {
      const txDate = new Date(tx.created_at);
      return isWithinInterval(txDate, { start, end });
    });
  }, [transactions, dateFilter, customStartDate, customEndDate]);

  const omzetTotal = filteredTransactions.reduce((sum, tx) => sum + tx.total_amount, 0);
  const totalTxs = filteredTransactions.length;
  
  // Calculate basic COGS (Harga Modal) to get approximate margin
  const estimatedMargin = omzetTotal * 0.15; // 15% estimasi laba

  return (
    <AppShell>
      <div className="p-6 h-full overflow-y-auto">
        <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 space-y-4 md:space-y-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Dashboard & Laporan</h1>
          
          <div className="flex flex-col sm:flex-row items-start sm:items-center space-y-3 sm:space-y-0 sm:space-x-3 bg-white p-3 rounded-2xl shadow-sm border border-slate-200">
            <div className="flex items-center space-x-2">
              <Calendar className="w-5 h-5 text-slate-400" />
              <select 
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value as DateFilter)}
                className="bg-transparent border-none text-sm font-medium text-slate-700 focus:ring-0 cursor-pointer outline-none"
              >
                <option value="today">Hari Ini</option>
                <option value="week">7 Hari Terakhir</option>
                <option value="month">30 Hari Terakhir</option>
                <option value="all">Semua Waktu</option>
                <option value="custom">Kustom</option>
              </select>
            </div>

            {dateFilter === 'custom' && (
              <div className="flex items-center space-x-2 border-t sm:border-t-0 sm:border-l border-slate-200 pt-3 sm:pt-0 sm:pl-3">
                <input 
                  type="date" 
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="text-sm border-slate-200 rounded-lg p-1.5 focus:ring-indigo-500 focus:border-indigo-500 text-slate-600"
                />
                <span className="text-slate-400 text-sm">-</span>
                <input 
                  type="date" 
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="text-sm border-slate-200 rounded-lg p-1.5 focus:ring-indigo-500 focus:border-indigo-500 text-slate-600"
                />
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mb-2">Total Omzet</h3>
              <p className="text-3xl font-light tracking-tight text-slate-900">Rp {omzetTotal.toLocaleString('id-ID')}</p>
            </div>
            <div className="w-12 h-12 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600 shadow-sm">
              <TrendingUp className="w-6 h-6" />
            </div>
          </div>
          
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mb-2">Total Transaksi</h3>
              <p className="text-3xl font-light tracking-tight text-slate-900">{totalTxs}</p>
            </div>
            <div className="w-12 h-12 bg-purple-50 rounded-xl flex items-center justify-center text-purple-600 shadow-sm">
              <BarChart3 className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mb-2">Laba Bersih (Est. 15%)</h3>
              <p className="text-3xl font-light tracking-tight text-emerald-600">Rp {estimatedMargin.toLocaleString('id-ID')}</p>
            </div>
            <div className="w-12 h-12 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-600 shadow-sm">
              <Package className="w-6 h-6" />
            </div>
          </div>
        </div>
        
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 min-h-[400px]">
          <h2 className="text-sm font-semibold mb-6 text-slate-900">Riwayat Transaksi</h2>
          
          {filteredTransactions.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 text-slate-400">
              <BarChart3 className="w-10 h-10 mb-3 text-slate-300" />
              <p className="text-sm">Belum ada data transaksi untuk rentang waktu ini.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead>
                  <tr>
                    <th className="px-4 py-4 text-left text-xs font-bold text-slate-400 uppercase tracking-[0.2em]">No. Nota</th>
                    <th className="px-4 py-4 text-left text-xs font-bold text-slate-400 uppercase tracking-[0.2em]">Waktu</th>
                    <th className="px-4 py-4 text-left text-xs font-bold text-slate-400 uppercase tracking-[0.2em]">Metode</th>
                    <th className="px-4 py-4 text-right text-xs font-bold text-slate-400 uppercase tracking-[0.2em]">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTransactions.slice().reverse().map(tx => (
                    <tr key={tx.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-4 text-sm font-medium text-indigo-600">{tx.invoice_number}</td>
                      <td className="px-4 py-4 text-sm text-slate-500">{format(new Date(tx.created_at), 'dd MMM yyyy HH:mm')}</td>
                      <td className="px-4 py-4 text-[10px] text-slate-500 font-bold uppercase tracking-wider">{tx.payment_method}</td>
                      <td className="px-4 py-4 text-sm font-bold text-slate-900 text-right">Rp {tx.total_amount.toLocaleString('id-ID')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}

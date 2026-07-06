"use client";

import React, { useState, useEffect } from 'react';
import AppShell from '@/components/AppShell';
import { shiftsRef, transactionsRef, Shift, Transaction } from '@/lib/db';
import { auth, handleFirestoreError, OperationType } from '@/lib/firebase';
import { useCollection } from 'react-firebase-hooks/firestore';
import { query, where, orderBy, doc, updateDoc, addDoc, getDocs } from 'firebase/firestore';
import { Clock, Play, Square, AlertCircle, CheckCircle2 } from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';
import { id } from 'date-fns/locale';

export default function ShiftsPage() {
  const [cashStart, setCashStart] = useState('');
  const [cashEndActual, setCashEndActual] = useState('');
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [expectedSystemCash, setExpectedSystemCash] = useState(0);

  const userId = auth.currentUser?.uid;

  const activeShiftQ = userId ? query(shiftsRef, where('userId', '==', userId), where('status', '==', 'open')) : null;
  const [activeShiftsSnapshot] = useCollection(activeShiftQ);
  const activeShift = (activeShiftsSnapshot?.docs.length ? { id: activeShiftsSnapshot.docs[0].id, ...activeShiftsSnapshot.docs[0].data() } as Shift : undefined);

  const pastShiftsQ = userId ? query(shiftsRef, where('userId', '==', userId), where('status', '==', 'closed'), orderBy('start_time', 'desc')) : null;
  const [pastShiftsSnapshot] = useCollection(pastShiftsQ);
  const pastShifts = (pastShiftsSnapshot?.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Shift[]) || [];

  const calculateExpectedCash = async (shift: Shift) => {
    if (!shift.id || !userId) return shift.cash_start;
    try {
      const txsQ = query(transactionsRef, where('shift_id', '==', shift.id), where('userId', '==', userId));
      const txsSnapshot = await getDocs(txsQ);
      const txs = txsSnapshot.docs.map(d => d.data() as Transaction);
      
      const cashTxs = txs.filter(tx => tx.payment_method === 'cash');
      const totalCashIncome = cashTxs.reduce((sum, tx) => sum + tx.total_amount, 0); 
      return shift.cash_start + totalCashIncome;
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, 'transactions');
      return shift.cash_start;
    }
  };

  useEffect(() => {
    if (activeShift && showCloseModal) {
      calculateExpectedCash(activeShift).then(setExpectedSystemCash);
    }
  }, [activeShift, showCloseModal]);

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;
    if (activeShift) {
      alert("Sudah ada shift yang aktif.");
      return;
    }
    try {
      await addDoc(shiftsRef, {
        user_id: userId,
        start_time: new Date().toISOString(),
        cash_start: Number(cashStart) || 0,
        status: 'open',
        userId: userId
      });
      setCashStart('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'shifts');
    }
  };

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShift || !activeShift.id) return;
    try {
      await updateDoc(doc(shiftsRef, activeShift.id), {
        end_time: new Date().toISOString(),
        cash_end_system: expectedSystemCash,
        cash_end_actual: Number(cashEndActual) || 0,
        status: 'closed'
      });
      setShowCloseModal(false);
      setCashEndActual('');
      alert("Shift berhasil ditutup.");
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'shifts');
    }
  };

  return (
    <AppShell>
      <div className="p-6 h-full flex flex-col">
        <h1 className="text-2xl font-bold tracking-tight mb-8 text-slate-900">Manajemen Shift</h1>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1">
          {/* Active Shift Panel */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8 h-full">
              <h2 className="text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mb-6 flex items-center">
                <Clock className="w-4 h-4 mr-2 text-indigo-600" />
                Status Shift Kasir
              </h2>

              {!activeShift ? (
                <div className="text-center py-8">
                  <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-slate-100 shadow-sm">
                    <AlertCircle className="w-8 h-8 text-slate-300" />
                  </div>
                  <h3 className="font-semibold text-slate-900 mb-2">Belum ada shift aktif</h3>
                  <p className="text-sm text-slate-500 mb-8 leading-relaxed">Buka shift terlebih dahulu sebelum mulai melayani pelanggan.</p>
                  
                  <form onSubmit={handleOpenShift} className="text-left space-y-4 bg-slate-50 p-6 rounded-2xl border border-slate-100">
                    <div>
                      <label className="block text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mb-2">Modal Awal Laci</label>
                      <input 
                        required 
                        type="number" 
                        value={cashStart} 
                        onChange={(e) => setCashStart(e.target.value)} 
                        className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 text-sm shadow-sm" 
                        placeholder="Rp 0" 
                      />
                    </div>
                    <button type="submit" className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-3 rounded-xl flex justify-center items-center transition-colors shadow-sm text-sm">
                      <Play className="w-4 h-4 mr-2" />
                      Buka Shift
                    </button>
                  </form>
                </div>
              ) : (
                <div className="text-center py-8">
                  <div className="w-16 h-16 bg-emerald-50 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-emerald-100 shadow-sm">
                    <CheckCircle2 className="w-8 h-8 text-emerald-500" />
                  </div>
                  <h3 className="font-semibold text-slate-900 mb-1">Shift Sedang Berjalan</h3>
                  <p className="text-xs font-mono text-slate-400 mb-8 bg-slate-50 inline-block px-3 py-1 rounded-lg border border-slate-100">
                    Dimulai: {format(new Date(activeShift.start_time), 'HH:mm - dd MMM yyyy', { locale: id })}
                  </p>
                  
                  <div className="bg-slate-50 p-6 rounded-2xl text-left mb-8 border border-slate-100">
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em] mb-2">Modal Awal</div>
                    <div className="text-2xl font-light text-slate-900">Rp {activeShift.cash_start.toLocaleString('id-ID')}</div>
                  </div>

                  <button 
                    onClick={() => setShowCloseModal(true)} 
                    className="w-full bg-slate-900 hover:bg-slate-800 text-white font-medium py-4 rounded-xl flex justify-center items-center shadow-sm text-sm transition-colors"
                  >
                    <Square className="w-4 h-4 mr-2 fill-current" />
                    Tutup Shift Sekarang
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Past Shifts List */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 h-full flex flex-col overflow-hidden">
              <div className="p-6 border-b border-slate-100 bg-white">
                <h2 className="text-xs font-bold text-slate-400 uppercase tracking-[0.2em]">Riwayat Shift Sebelumnya</h2>
              </div>
              <div className="flex-1 overflow-y-auto bg-slate-50/50">
                {pastShifts && pastShifts.length > 0 ? (
                  <ul className="divide-y divide-slate-100">
                    {pastShifts.map((shift) => (
                      <li key={shift.id} className="p-6 hover:bg-white transition-colors">
                        <div className="flex justify-between items-start mb-4">
                          <div>
                            <div className="font-medium text-slate-900 mb-1">
                              {format(new Date(shift.start_time), 'dd MMM yyyy', { locale: id })}
                            </div>
                            <div className="text-xs font-mono text-slate-400">
                              {format(new Date(shift.start_time), 'HH:mm')} - {shift.end_time ? format(new Date(shift.end_time), 'HH:mm') : '?'}
                            </div>
                          </div>
                          <div className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border ${
                            (shift.cash_end_actual || 0) >= (shift.cash_end_system || 0) 
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-100' 
                            : 'bg-rose-50 text-rose-700 border-rose-100'
                          }`}>
                            Selisih: Rp {((shift.cash_end_actual || 0) - (shift.cash_end_system || 0)).toLocaleString('id-ID')}
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-3 text-sm bg-slate-50 p-4 rounded-xl border border-slate-100">
                          <div>
                            <span className="text-slate-400 block text-[10px] font-bold uppercase tracking-[0.2em] mb-1.5">Modal</span>
                            <span className="font-medium text-slate-900">Rp {shift.cash_start.toLocaleString('id-ID')}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px] font-bold uppercase tracking-[0.2em] mb-1.5">Sistem</span>
                            <span className="font-medium text-slate-900">Rp {(shift.cash_end_system || 0).toLocaleString('id-ID')}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px] font-bold uppercase tracking-[0.2em] mb-1.5">Fisik (Kasir)</span>
                            <span className="font-medium text-slate-900">Rp {(shift.cash_end_actual || 0).toLocaleString('id-ID')}</span>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="flex flex-col items-center justify-center h-full text-slate-400 py-10">
                    <Clock className="w-12 h-12 mb-4 text-slate-200" />
                    <p className="text-sm">Belum ada riwayat shift tertutup.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Close Shift Modal */}
      {showCloseModal && activeShift && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl p-8 w-full max-w-md shadow-2xl border border-slate-200">
            <h2 className="text-xl font-semibold text-slate-900 mb-6 tracking-tight">Tutup Shift</h2>
            
            <div className="bg-indigo-50 border border-indigo-100 rounded-2xl p-6 mb-8 text-center">
              <p className="text-[10px] text-indigo-400 font-bold uppercase tracking-[0.2em] mb-2">Total di Laci (Sistem)</p>
              <p className="text-4xl font-light text-indigo-900 tracking-tight">Rp {expectedSystemCash.toLocaleString('id-ID')}</p>
              <p className="text-xs text-indigo-600 mt-3 opacity-80 font-medium">*Termasuk modal awal Rp {activeShift.cash_start.toLocaleString('id-ID')}</p>
            </div>

            <form onSubmit={handleCloseShift} className="space-y-6">
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mb-3">Uang Fisik Sebenarnya</label>
                <input 
                  required 
                  type="number" 
                  value={cashEndActual} 
                  onChange={(e) => setCashEndActual(e.target.value)} 
                  className="w-full p-4 text-2xl font-light border border-slate-200 rounded-2xl focus:ring-2 focus:ring-indigo-500 text-slate-900 shadow-sm" 
                  placeholder="0" 
                />
              </div>
              
              {Number(cashEndActual) > 0 && (
                <div className={`p-4 rounded-xl flex items-center justify-between text-sm font-semibold border shadow-sm ${Number(cashEndActual) === expectedSystemCash ? 'bg-emerald-50 text-emerald-700 border-emerald-100' : Number(cashEndActual) > expectedSystemCash ? 'bg-yellow-50 text-yellow-700 border-yellow-100' : 'bg-rose-50 text-rose-700 border-rose-100'}`}>
                  <span className="uppercase tracking-wider text-[10px]">Selisih:</span>
                  <span>
                    {Number(cashEndActual) === expectedSystemCash ? 'Pas (Rp 0)' : 
                     `${Number(cashEndActual) > expectedSystemCash ? 'Lebih' : 'Kurang'} Rp ${Math.abs(Number(cashEndActual) - expectedSystemCash).toLocaleString('id-ID')}`}
                  </span>
                </div>
              )}

              <div className="flex space-x-3 pt-6 border-t border-slate-100 mt-8">
                <button type="button" onClick={() => setShowCloseModal(false)} className="flex-1 px-4 py-4 border border-slate-200 text-slate-600 text-sm font-medium rounded-xl hover:bg-slate-50 transition-colors">Batal</button>
                <button type="submit" className="flex-1 px-4 py-4 bg-slate-900 text-white text-sm font-medium rounded-xl hover:bg-slate-800 shadow-sm transition-colors">Validasi & Tutup</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}

"use client";

import React, { useState, useRef } from 'react';
import AppShell from '@/components/AppShell';
import { storeProductsRef, globalProductsRef, shiftsRef, transactionsRef, transactionItemsRef, StoreProduct, GlobalProduct, Shift, Transaction } from '@/lib/db';
import { auth, handleFirestoreError, OperationType } from '@/lib/firebase';
import { getCategoryColor } from '@/lib/utils';
import { useCollection } from 'react-firebase-hooks/firestore';
import { query, where, getDocs, doc, addDoc, updateDoc, writeBatch, orderBy, limit } from 'firebase/firestore';
import { Search, Plus, Minus, Trash2, CreditCard, Banknote, ScanLine, X, Package, ShoppingCart, Printer } from 'lucide-react';
import { format } from 'date-fns';

interface CartItem extends StoreProduct {
  cartId: string;
  quantity: number;
}

interface ReceiptData {
  invoiceNumber: string;
  date: string;
  items: { name: string; quantity: number; price: number; subtotal: number }[];
  total: number;
  paymentMethod: string;
  cashGiven: number;
  change: number;
}

export default function KasirPage() {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showNewProductModal, setShowNewProductModal] = useState(false);
  const [scannedGlobalProduct, setScannedGlobalProduct] = useState<GlobalProduct | null>(null);
  
  // Payment state
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'qris'>('cash');
  const [cashGiven, setCashGiven] = useState('');
  
  // New product state
  const [newProdName, setNewProdName] = useState('');
  const [newProdBarcode, setNewProdBarcode] = useState('');
  const [newProdCategory, setNewProdCategory] = useState('');
  const [newProdBuyPrice, setNewProdBuyPrice] = useState('');
  const [newProdSellPrice, setNewProdSellPrice] = useState('');
  const [newProdStock, setNewProdStock] = useState('');

  // Receipt state
  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);

  const userId = auth.currentUser?.uid;
  const q = userId ? query(storeProductsRef, where('userId', '==', userId)) : null;
  const [storeProductsSnapshot] = useCollection(q);
  let storeProducts = (storeProductsSnapshot?.docs.map(doc => ({ id: doc.id, ...doc.data() })) as StoreProduct[]) || [];

  if (searchQuery.trim()) {
    const qStr = searchQuery.toLowerCase();
    storeProducts = storeProducts.filter(p => p.name.toLowerCase().includes(qStr) || p.barcode.includes(qStr) || (p.category?.toLowerCase() || '').includes(qStr));
  }

  const totalAmount = cart.reduce((sum, item) => sum + (item.selling_price * item.quantity), 0);
  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    const qStr = searchQuery.trim();

    // 1. Exact match barcode or name in store
    const storeMatchBarcode = storeProducts.find(p => p.barcode === qStr);
    if (storeMatchBarcode) {
      addToCart(storeMatchBarcode);
      setSearchQuery('');
      return;
    }
    
    const storeMatchName = storeProducts.find(p => p.name.toLowerCase() === qStr.toLowerCase());
    if (storeMatchName) {
      addToCart(storeMatchName);
      setSearchQuery('');
      return;
    }

    // Check if we have partial matches in currently displayed store products
    const partialMatches = storeProducts.filter(p => p.name.toLowerCase().includes(qStr.toLowerCase()) || p.barcode.includes(qStr));
      
    if (partialMatches.length === 1) {
      // If exactly 1 partial match, just add it to cart
      addToCart(partialMatches[0]);
      setSearchQuery('');
      return;
    } else if (partialMatches.length > 1) {
      // If multiple partial matches, just let the user click the card. Do nothing on Enter.
      return;
    }

    // 2. Search in global products if not in store
    setSearchQuery(''); // clear before showing modal
    const globalQ = query(globalProductsRef, where('barcode', '==', qStr), limit(1));
    const globalSnapshot = await getDocs(globalQ);
    const globalMatch = globalSnapshot.empty ? null : (globalSnapshot.docs[0].data() as GlobalProduct);
    
    if (globalMatch) {
      setScannedGlobalProduct(globalMatch);
      setNewProdName(globalMatch.name);
      setNewProdBarcode(globalMatch.barcode);
      setNewProdCategory(globalMatch.category);
      setNewProdBuyPrice('');
      setNewProdSellPrice('');
      setNewProdStock('10'); // Default starting stock suggestion
      setShowNewProductModal(true);
      return;
    }

    // 3. Not found anywhere
    setScannedGlobalProduct(null);
    setNewProdName('');
    setNewProdBarcode(qStr);
    setNewProdCategory('');
    setNewProdBuyPrice('');
    setNewProdSellPrice('');
    setNewProdStock('10');
    setShowNewProductModal(true);
  };

  const addToCart = (product: StoreProduct) => {
    setCart(prev => {
      const existing = prev.find(p => p.id === product.id);
      if (existing) {
        return prev.map(p => p.id === product.id ? { ...p, quantity: p.quantity + 1 } : p);
      }
      return [...prev, { ...product, cartId: Math.random().toString(), quantity: 1 }];
    });
  };

  const updateQuantity = (cartId: string, delta: number) => {
    setCart(prev => prev.map(item => {
      if (item.cartId === cartId) {
        const newQ = Math.max(1, item.quantity + delta);
        return { ...item, quantity: newQ };
      }
      return item;
    }));
  };

  const removeFromCart = (cartId: string) => {
    setCart(prev => prev.filter(item => item.cartId !== cartId));
  };

  const handleAddNewProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;
    try {
      const newProduct: Omit<StoreProduct, 'id'> = {
        barcode: newProdBarcode,
        name: newProdName,
        category: newProdCategory,
        purchase_price: Number(newProdBuyPrice),
        selling_price: Number(newProdSellPrice),
        current_stock: Number(newProdStock),
        min_stock: 5,
        userId: userId,
      };
      
      const docRef = await addDoc(storeProductsRef, newProduct);
      addToCart({ ...newProduct, id: docRef.id });
      setShowNewProductModal(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'store_products');
    }
  };

  const processPayment = async () => {
    if (!userId) return;
    try {
      // 1. Get an active shift
      const shiftQ = query(shiftsRef, where('userId', '==', userId), where('status', '==', 'open'), orderBy('start_time', 'desc'), limit(1));
      const shiftSnapshot = await getDocs(shiftQ);
      let shiftId = '';
      if (shiftSnapshot.empty) {
        const docRef = await addDoc(shiftsRef, {
          user_id: userId,
          start_time: new Date().toISOString(),
          cash_start: 0,
          status: 'open',
          userId: userId
        });
        shiftId = docRef.id;
      } else {
        shiftId = shiftSnapshot.docs[0].id;
      }

      // 2. Create transaction
      const invoiceNum = `INV-${format(new Date(), 'yyyyMMdd-HHmmss')}`;
      const txRef = await addDoc(transactionsRef, {
        shift_id: shiftId,
        invoice_number: invoiceNum,
        total_amount: totalAmount,
        paid_amount: paymentMethod === 'cash' ? Number(cashGiven) : totalAmount,
        payment_method: paymentMethod,
        created_at: new Date().toISOString(),
        userId: userId
      });

      // 3. Add items and reduce stock
      for (const item of cart) {
        await addDoc(transactionItemsRef, {
          transaction_id: txRef.id,
          store_product_id: item.id!,
          name: item.name,
          quantity: item.quantity,
          price_at_transaction: item.selling_price,
          userId: userId
        });
      }

      for (const item of cart) {
        const p = storeProducts.find(sp => sp.id === item.id);
        if (p && p.id) {
          await updateDoc(doc(storeProductsRef, p.id), { current_stock: Math.max(0, p.current_stock - item.quantity) });
        }
      }

      const receiptItems = cart.map(item => ({
        name: item.name,
        quantity: item.quantity,
        price: item.selling_price,
        subtotal: item.selling_price * item.quantity
      }));

      setReceiptData({
        invoiceNumber: invoiceNum,
        date: new Date().toISOString(),
        items: receiptItems,
        total: totalAmount,
        paymentMethod: paymentMethod,
        cashGiven: paymentMethod === 'cash' ? Number(cashGiven) : totalAmount,
        change: paymentMethod === 'cash' ? Number(cashGiven) - totalAmount : 0
      });

      setCart([]);
      setShowPaymentModal(false);
      setCashGiven('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'transactions');
    }
  };

  return (
    <AppShell>
      <div className="flex h-full flex-col lg:flex-row">
        {/* Left Side: Product Selection & Search */}
        <div className="flex-1 flex flex-col p-4 lg:p-8 bg-slate-50 lg:border-r border-slate-200">
          <div className="mb-6">
            <h2 className="text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mb-4">Product Search</h2>
            <form onSubmit={handleSearch} className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <ScanLine className="h-5 w-5 text-slate-400" />
              </div>
              <input
                ref={searchInputRef}
                type="text"
                className="block w-full pl-10 pr-3 py-4 border border-slate-200 rounded-2xl leading-5 bg-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm shadow-sm transition-all text-slate-900"
                placeholder="Scan barcode atau cari nama produk... (Tekan Enter)"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                autoFocus
              />
              <button type="submit" className="hidden">Submit</button>
            </form>
          </div>

          <div className="flex-1 overflow-y-auto">
            <h2 className="text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mb-4">Akses Cepat</h2>
            {storeProducts.length === 0 ? (
              <div className="text-center py-10 text-slate-400 bg-white rounded-2xl border border-slate-200 shadow-sm">
                <Package className="mx-auto h-12 w-12 text-slate-300 mb-3" />
                <p>Belum ada produk di etalase Anda.</p>
                <p className="text-sm mt-1 text-slate-400">Scan produk baru untuk mulai menambahkan.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4 gap-4 pb-12">
                {storeProducts.map(product => (
                  <button
                    key={product.id}
                    onClick={() => addToCart(product)}
                    className="flex flex-col text-left bg-white border border-slate-200 rounded-2xl p-5 hover:border-indigo-500 hover:shadow-md transition-all group shadow-sm"
                  >
                    {product.category && <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border uppercase tracking-wider mb-2 w-fit ${getCategoryColor(product.category)}`}>{product.category}</span>}
                    <div className="font-semibold text-slate-900 line-clamp-2 leading-tight mb-2 group-hover:text-indigo-700">{product.name}</div>
                    <div className="mt-auto pt-2 flex justify-between items-end w-full">
                      <span className="text-indigo-600 font-bold">Rp {product.selling_price.toLocaleString('id-ID')}</span>
                      <span className="text-[10px] font-bold bg-slate-100 text-slate-500 px-2 py-1 rounded-lg uppercase tracking-wider">Sisa: {product.current_stock}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Side: Cart */}
        <div className="w-full lg:w-96 flex flex-col bg-white flex-shrink-0 h-[50vh] lg:h-auto border-t lg:border-t-0 border-slate-200">
          <div className="p-6 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-xs font-bold text-slate-400 uppercase tracking-[0.2em]">Keranjang</h2>
            <span className="bg-indigo-50 text-indigo-700 text-[10px] font-bold px-2.5 py-1 rounded-full border border-indigo-100">{totalItems} Item</span>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-slate-50">
            {cart.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-slate-400">
                <ShoppingCart className="w-12 h-12 mb-3 text-slate-200" />
                <p className="text-sm">Keranjang masih kosong</p>
              </div>
            ) : (
              cart.map(item => (
                <div key={item.cartId} className="flex flex-col bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex flex-col">
                      {item.category && <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase tracking-wider mb-1 w-fit ${getCategoryColor(item.category)}`}>{item.category}</span>}
                      <span className="font-medium text-slate-900 line-clamp-2 leading-tight">{item.name}</span>
                    </div>
                    <button onClick={() => removeFromCart(item.cartId)} className="text-slate-400 hover:text-rose-500 p-1 transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-indigo-600 font-bold text-sm">Rp {(item.selling_price * item.quantity).toLocaleString('id-ID')}</span>
                    <div className="flex items-center space-x-2 bg-slate-50 rounded-lg p-1 border border-slate-100">
                      <button onClick={() => updateQuantity(item.cartId, -1)} className="p-1.5 text-slate-600 hover:bg-white hover:shadow-sm rounded-md transition-all"><Minus className="w-3 h-3" /></button>
                      <span className="w-6 text-center text-sm font-semibold text-slate-900">{item.quantity}</span>
                      <button onClick={() => updateQuantity(item.cartId, 1)} className="p-1.5 text-slate-600 hover:bg-white hover:shadow-sm rounded-md transition-all"><Plus className="w-3 h-3" /></button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="bg-white p-6 border-t border-slate-100 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.02)]">
            <div className="flex justify-between items-center mb-6">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">Total Harga</span>
              <span className="text-3xl font-light text-slate-900 tracking-tight">Rp {totalAmount.toLocaleString('id-ID')}</span>
            </div>
            <button
              onClick={() => setShowPaymentModal(true)}
              disabled={cart.length === 0}
              className="w-full bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-medium py-4 rounded-xl text-sm transition-colors shadow-sm flex items-center justify-center space-x-2"
            >
              <span>Bayar Transaksi</span>
            </button>
          </div>
        </div>
      </div>

      {/* Payment Modal */}
      {showPaymentModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl p-8 w-full max-w-md shadow-2xl border border-slate-200">
            <div className="flex justify-between items-center mb-8">
              <h2 className="text-xl font-semibold text-slate-900 tracking-tight">Checkout</h2>
              <button onClick={() => setShowPaymentModal(false)} className="text-slate-400 hover:text-slate-600 p-2 rounded-full hover:bg-slate-50 transition-colors"><X className="w-5 h-5"/></button>
            </div>
            
            <div className="bg-slate-50 text-slate-900 p-6 rounded-2xl text-center mb-8 border border-slate-100">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em] mb-2">Total Tagihan</p>
              <p className="text-4xl font-light tracking-tight">Rp {totalAmount.toLocaleString('id-ID')}</p>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-8">
              <button 
                onClick={() => setPaymentMethod('cash')}
                className={`p-4 rounded-2xl border flex flex-col items-center justify-center transition-all ${paymentMethod === 'cash' ? 'border-indigo-600 bg-indigo-50 text-indigo-700 shadow-sm' : 'border-slate-200 text-slate-500 hover:bg-slate-50'}`}
              >
                <Banknote className="w-6 h-6 mb-3" />
                <span className="font-medium text-sm">Tunai</span>
              </button>
              <button 
                onClick={() => setPaymentMethod('qris')}
                className={`p-4 rounded-2xl border flex flex-col items-center justify-center transition-all ${paymentMethod === 'qris' ? 'border-indigo-600 bg-indigo-50 text-indigo-700 shadow-sm' : 'border-slate-200 text-slate-500 hover:bg-slate-50'}`}
              >
                <ScanLine className="w-6 h-6 mb-3" />
                <span className="font-medium text-sm">QRIS</span>
              </button>
            </div>

            {paymentMethod === 'cash' && (
              <div className="mb-8">
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mb-3">Uang Diterima (Rp)</label>
                <input
                  type="number"
                  autoFocus
                  className="w-full text-2xl font-light p-4 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all text-slate-900 bg-white shadow-sm"
                  value={cashGiven}
                  onChange={(e) => setCashGiven(e.target.value)}
                  placeholder="0"
                />
                {Number(cashGiven) > 0 && (
                  <div className="mt-4 flex justify-between items-center text-sm px-2">
                    <span className="text-slate-500 font-medium">Kembalian</span>
                    <span className={`font-semibold text-lg ${Number(cashGiven) >= totalAmount ? 'text-emerald-600' : 'text-rose-500'}`}>
                      Rp {(Number(cashGiven) - totalAmount).toLocaleString('id-ID')}
                    </span>
                  </div>
                )}
              </div>
            )}

            <button
              onClick={processPayment}
              disabled={paymentMethod === 'cash' && Number(cashGiven) < totalAmount}
              className="w-full bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-medium py-4 rounded-xl text-sm transition-colors shadow-sm"
            >
              Konfirmasi & Cetak Struk
            </button>
          </div>
        </div>
      )}

      {/* New Product Modal (When barcode not found in store) */}
      {showNewProductModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl p-8 w-full max-w-md shadow-2xl border border-slate-200">
            <h2 className="text-xl font-semibold text-slate-900 mb-2 tracking-tight">Produk Baru Terdeteksi</h2>
            <p className="text-slate-500 text-sm mb-8 leading-relaxed">Barcode ini belum ada di etalase toko Anda. Silakan lengkapi data untuk mulai menjualnya.</p>
            
            <form onSubmit={handleAddNewProduct} className="space-y-5">
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mb-2">Barcode</label>
                <input type="text" readOnly value={newProdBarcode} className="w-full p-3 border border-slate-200 bg-slate-50 rounded-xl text-slate-500 font-mono text-sm shadow-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mb-2">Nama Produk</label>
                <input required type="text" value={newProdName} onChange={(e) => setNewProdName(e.target.value)} className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 shadow-sm text-sm" placeholder="Cth: Indomie Goreng" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mb-2">Kategori (Opsional)</label>
                <select value={newProdCategory} onChange={(e) => setNewProdCategory(e.target.value)} className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 shadow-sm text-sm bg-white">
                  <option value="">Pilih Kategori...</option>
                  <option value="Makanan">Makanan</option>
                  <option value="Minuman">Minuman</option>
                  <option value="Sembako">Sembako</option>
                  <option value="Rokok">Rokok</option>
                  <option value="Perawatan">Perawatan</option>
                  <option value="Lainnya">Lainnya</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mb-2">Harga Beli</label>
                  <input required type="number" value={newProdBuyPrice} onChange={(e) => setNewProdBuyPrice(e.target.value)} className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 shadow-sm text-sm" placeholder="0" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mb-2">Harga Jual</label>
                  <input required type="number" value={newProdSellPrice} onChange={(e) => setNewProdSellPrice(e.target.value)} className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 shadow-sm text-sm" placeholder="0" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mb-2">Stok Awal</label>
                <input required type="number" value={newProdStock} onChange={(e) => setNewProdStock(e.target.value)} className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 shadow-sm text-sm" placeholder="0" />
              </div>
              
              <div className="flex space-x-3 pt-6 border-t border-slate-100 mt-8">
                <button type="button" onClick={() => setShowNewProductModal(false)} className="flex-1 px-4 py-3 border border-slate-200 text-slate-600 text-sm font-medium rounded-xl hover:bg-slate-50 transition-colors">Batal</button>
                <button type="submit" className="flex-1 px-4 py-3 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors shadow-sm">Simpan & Jual</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Receipt Modal */}
      {receiptData && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl p-8 w-full max-w-md shadow-2xl border border-slate-200">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-semibold text-slate-900 tracking-tight flex items-center">
                <Printer className="w-5 h-5 mr-2 text-indigo-600" />
                Cetak Struk
              </h2>
              <button 
                onClick={() => {
                  setReceiptData(null);
                  searchInputRef.current?.focus();
                }} 
                className="text-slate-400 hover:text-slate-600 p-2 rounded-full hover:bg-slate-50 transition-colors"
              >
                <X className="w-5 h-5"/>
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-100 rounded-xl p-6 font-mono text-sm text-slate-700 mb-6 mx-auto w-full max-w-sm shadow-inner relative overflow-hidden">
              <div className="text-center mb-4 border-b border-slate-200 pb-4 border-dashed">
                <h3 className="font-bold text-lg text-slate-900 uppercase tracking-widest">TokoKu POS</h3>
                <p className="text-xs text-slate-500 mt-1">{format(new Date(receiptData.date), 'dd MMM yyyy HH:mm')}</p>
                <p className="text-xs text-slate-500">{receiptData.invoiceNumber}</p>
              </div>

              <div className="space-y-3 mb-4 border-b border-slate-200 pb-4 border-dashed">
                {receiptData.items.map((item, idx) => (
                  <div key={idx} className="flex flex-col">
                    <span className="font-medium text-slate-800 line-clamp-1">{item.name}</span>
                    <div className="flex justify-between text-slate-500 text-xs mt-0.5">
                      <span>{item.quantity} x {item.price.toLocaleString('id-ID')}</span>
                      <span>{item.subtotal.toLocaleString('id-ID')}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <div className="flex justify-between font-bold text-slate-900 text-base">
                  <span>Total</span>
                  <span>Rp {receiptData.total.toLocaleString('id-ID')}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Tunai ({receiptData.paymentMethod.toUpperCase()})</span>
                  <span>Rp {receiptData.cashGiven.toLocaleString('id-ID')}</span>
                </div>
                {receiptData.change > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Kembali</span>
                    <span>Rp {receiptData.change.toLocaleString('id-ID')}</span>
                  </div>
                )}
              </div>

              <div className="text-center mt-6 pt-4 border-t border-slate-200 border-dashed text-xs text-slate-500">
                <p>Terima kasih atas kunjungan Anda!</p>
              </div>
            </div>

            <button
              onClick={() => {
                alert('Mencetak struk ke printer kasir...');
                setReceiptData(null);
                searchInputRef.current?.focus();
              }}
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-4 rounded-xl text-sm transition-colors shadow-sm flex items-center justify-center space-x-2"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Sekarang</span>
            </button>
          </div>
        </div>
      )}
    </AppShell>
  );
}

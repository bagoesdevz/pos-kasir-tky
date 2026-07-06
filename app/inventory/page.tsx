"use client";

import React, { useState } from 'react';
import AppShell from '@/components/AppShell';
import { storeProductsRef, StoreProduct } from '@/lib/db';
import { auth, handleFirestoreError, OperationType } from '@/lib/firebase';
import { getCategoryColor } from '@/lib/utils';
import { useCollection } from 'react-firebase-hooks/firestore';
import { query, where, doc, updateDoc, addDoc } from 'firebase/firestore';
import { Search, Plus, Edit, AlertTriangle, AlertCircle } from 'lucide-react';

export default function InventoryPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<StoreProduct | null>(null);
  const [stockAdd, setStockAdd] = useState('');

  const [showAddModal, setShowAddModal] = useState(false);
  const [newProdName, setNewProdName] = useState('');
  const [newProdBarcode, setNewProdBarcode] = useState('');
  const [newProdCategory, setNewProdCategory] = useState('');
  const [newProdBuyPrice, setNewProdBuyPrice] = useState('');
  const [newProdSellPrice, setNewProdSellPrice] = useState('');
  const [newProdStock, setNewProdStock] = useState('');
  const [newProdMinStock, setNewProdMinStock] = useState('5');

  const userId = auth.currentUser?.uid;
  const q = userId ? query(storeProductsRef, where('userId', '==', userId)) : null;
  const [storeProductsSnapshot] = useCollection(q);
  
  const storeProducts = (storeProductsSnapshot?.docs.map(doc => ({ id: doc.id, ...doc.data() })) as StoreProduct[]) || [];

  const filteredProducts = storeProducts.filter(p => 
    p.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    p.barcode.includes(searchQuery)
  );

  const lowStockProducts = storeProducts.filter(p => p.current_stock <= p.min_stock);

  const handleEdit = (product: StoreProduct) => {
    setEditingProduct(product);
    setStockAdd('0');
    setShowEditModal(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingProduct && editingProduct.id) {
      try {
        const addedStock = Number(stockAdd) || 0;
        await updateDoc(doc(storeProductsRef, editingProduct.id), {
          name: editingProduct.name,
          category: editingProduct.category || null,
          selling_price: editingProduct.selling_price,
          purchase_price: editingProduct.purchase_price,
          min_stock: editingProduct.min_stock,
          current_stock: editingProduct.current_stock + addedStock
        });
        setShowEditModal(false);
        setEditingProduct(null);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, 'store_products');
      }
    }
  };

  const handleAddNewProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;
    try {
      const newProduct: Omit<StoreProduct, 'id'> = {
        barcode: newProdBarcode || `MANUAL-${Date.now()}`,
        name: newProdName,
        category: newProdCategory || undefined,
        purchase_price: Number(newProdBuyPrice),
        selling_price: Number(newProdSellPrice),
        current_stock: Number(newProdStock),
        min_stock: Number(newProdMinStock),
        userId: userId,
      };
      
      await addDoc(storeProductsRef, newProduct);
      setShowAddModal(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'store_products');
    }
  };

  return (
    <AppShell>
      <div className="p-6 h-full flex flex-col">
        <h1 className="text-2xl font-bold tracking-tight mb-8 text-slate-900">Manajemen Inventaris</h1>
        
        {/* Low stock alert */}
        {lowStockProducts.length > 0 && (
          <div className="mb-8 bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-start shadow-sm">
            <AlertTriangle className="w-5 h-5 text-rose-500 mr-3 mt-0.5" />
            <div>
              <h3 className="text-rose-800 font-semibold text-sm">Peringatan Stok Menipis</h3>
              <p className="text-rose-600 text-sm mt-1">
                Ada {lowStockProducts.length} produk yang stoknya sudah mencapai batas minimum. Segera lakukan restock.
              </p>
            </div>
          </div>
        )}

        <div className="flex justify-between items-center mb-6">
          <div className="relative w-full max-w-md">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search className="h-5 w-5 text-slate-400" />
            </div>
            <input
              type="text"
              className="block w-full pl-10 pr-3 py-2 border border-slate-200 rounded-lg leading-5 bg-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm shadow-sm transition-colors text-slate-900"
              placeholder="Cari nama produk atau barcode..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <button 
            onClick={() => {
              setNewProdName('');
              setNewProdBarcode('');
              setNewProdCategory('');
              setNewProdBuyPrice('');
              setNewProdSellPrice('');
              setNewProdStock('');
              setNewProdMinStock('5');
              setShowAddModal(true);
            }}
            className="bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center shadow-sm"
          >
            <Plus className="w-4 h-4 mr-2" />
            Tambah Manual
          </button>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 flex-1 overflow-hidden flex flex-col">
          <div className="overflow-x-auto flex-1">
            <table className="min-w-full divide-y divide-slate-100">
              <thead className="bg-slate-50 sticky top-0">
                <tr>
                  <th scope="col" className="px-6 py-4 text-left text-xs font-bold text-slate-400 uppercase tracking-[0.2em]">Info Produk</th>
                  <th scope="col" className="px-6 py-4 text-left text-xs font-bold text-slate-400 uppercase tracking-[0.2em]">Harga Modal</th>
                  <th scope="col" className="px-6 py-4 text-left text-xs font-bold text-slate-400 uppercase tracking-[0.2em]">Harga Jual</th>
                  <th scope="col" className="px-6 py-4 text-left text-xs font-bold text-slate-400 uppercase tracking-[0.2em]">Sisa Stok</th>
                  <th scope="col" className="px-6 py-4 text-right text-xs font-bold text-slate-400 uppercase tracking-[0.2em]">Aksi</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-100">
                {filteredProducts.map((product) => (
                  <tr key={product.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <div className="ml-0">
                          <div className="text-sm font-medium text-slate-900">{product.name}</div>
                          <div className="text-xs font-mono text-slate-400 mt-0.5">{product.barcode} {product.category && <span className={`ml-2 font-sans px-1.5 py-0.5 rounded-md border ${getCategoryColor(product.category)}`}>{product.category}</span>}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                      Rp {product.purchase_price.toLocaleString('id-ID')}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-slate-900">
                      Rp {product.selling_price.toLocaleString('id-ID')}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2.5 py-1 inline-flex text-[10px] uppercase tracking-wider font-bold rounded-md ${
                        product.current_stock <= product.min_stock 
                          ? 'bg-rose-100 text-rose-700 border border-rose-200' 
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                      }`}>
                        {product.current_stock}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <button 
                        onClick={() => handleEdit(product)}
                        className="text-indigo-600 hover:text-indigo-900 flex items-center justify-end w-full transition-colors"
                      >
                        <Edit className="w-4 h-4 mr-1" /> Edit
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredProducts.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center text-slate-400">
                      <AlertCircle className="w-8 h-8 mx-auto text-slate-300 mb-3" />
                      <span className="text-sm">Belum ada data produk.</span>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Edit/Restock Modal */}
      {showEditModal && editingProduct && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl p-8 w-full max-w-md shadow-2xl border border-slate-200">
            <h2 className="text-xl font-semibold text-slate-900 mb-6 tracking-tight">Edit & Restock</h2>
            
            <form onSubmit={handleSaveEdit} className="space-y-5">
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mb-2">Nama Produk</label>
                <input required type="text" value={editingProduct.name} onChange={(e) => setEditingProduct({...editingProduct, name: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 shadow-sm text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mb-2">Kategori (Opsional)</label>
                <select value={editingProduct.category || ''} onChange={(e) => setEditingProduct({...editingProduct, category: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 shadow-sm text-sm bg-white">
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
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mb-2">Harga Modal</label>
                  <input required type="number" value={editingProduct.purchase_price} onChange={(e) => setEditingProduct({...editingProduct, purchase_price: Number(e.target.value)})} className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 shadow-sm text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mb-2">Harga Jual</label>
                  <input required type="number" value={editingProduct.selling_price} onChange={(e) => setEditingProduct({...editingProduct, selling_price: Number(e.target.value)})} className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 shadow-sm text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mb-2">Min. Stok</label>
                  <input required type="number" value={editingProduct.min_stock} onChange={(e) => setEditingProduct({...editingProduct, min_stock: Number(e.target.value)})} className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 shadow-sm text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-indigo-600 uppercase tracking-[0.2em] mb-2">Tambah Stok</label>
                  <input type="number" value={stockAdd} onChange={(e) => setStockAdd(e.target.value)} className="w-full p-3 border border-indigo-200 bg-indigo-50 text-indigo-900 rounded-xl focus:ring-2 focus:ring-indigo-500 shadow-sm text-sm" placeholder="+0" />
                </div>
              </div>
              
              <div className="flex space-x-3 pt-6 border-t border-slate-100 mt-6">
                <button type="button" onClick={() => setShowEditModal(false)} className="flex-1 px-4 py-3 border border-slate-200 text-slate-600 text-sm font-medium rounded-xl hover:bg-slate-50 transition-colors">Batal</button>
                <button type="submit" className="flex-1 px-4 py-3 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors shadow-sm">Simpan</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add New Product Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl p-8 w-full max-w-md shadow-2xl border border-slate-200">
            <h2 className="text-xl font-semibold text-slate-900 mb-6 tracking-tight">Tambah Produk Manual</h2>
            
            <form onSubmit={handleAddNewProduct} className="space-y-5">
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mb-2">Barcode (Opsional)</label>
                <input type="text" value={newProdBarcode} onChange={(e) => setNewProdBarcode(e.target.value)} className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 shadow-sm text-sm" placeholder="Otomatis jika kosong" />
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
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mb-2">Harga Modal</label>
                  <input required type="number" value={newProdBuyPrice} onChange={(e) => setNewProdBuyPrice(e.target.value)} className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 shadow-sm text-sm" placeholder="0" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mb-2">Harga Jual</label>
                  <input required type="number" value={newProdSellPrice} onChange={(e) => setNewProdSellPrice(e.target.value)} className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 shadow-sm text-sm" placeholder="0" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mb-2">Stok Awal</label>
                  <input required type="number" value={newProdStock} onChange={(e) => setNewProdStock(e.target.value)} className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 shadow-sm text-sm" placeholder="0" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mb-2">Min. Stok</label>
                  <input required type="number" value={newProdMinStock} onChange={(e) => setNewProdMinStock(e.target.value)} className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 shadow-sm text-sm" placeholder="5" />
                </div>
              </div>
              
              <div className="flex space-x-3 pt-6 border-t border-slate-100 mt-6">
                <button type="button" onClick={() => setShowAddModal(false)} className="flex-1 px-4 py-3 border border-slate-200 text-slate-600 text-sm font-medium rounded-xl hover:bg-slate-50 transition-colors">Batal</button>
                <button type="submit" className="flex-1 px-4 py-3 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors shadow-sm">Simpan</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}

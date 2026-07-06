import { collection } from 'firebase/firestore';
import { db } from './firebase';

export interface GlobalProduct {
  id?: string;
  barcode: string;
  name: string;
  category: string;
}

export interface StoreProduct {
  id?: string;
  barcode: string;
  name: string;
  category?: string;
  purchase_price: number;
  selling_price: number;
  current_stock: number;
  min_stock: number;
  userId: string;
}

export interface Shift {
  id?: string;
  user_id: string;
  start_time: string;
  end_time?: string;
  cash_start: number;
  cash_end_system?: number;
  cash_end_actual?: number;
  status: 'open' | 'closed';
  userId: string;
}

export interface Transaction {
  id?: string;
  shift_id: string;
  invoice_number: string;
  total_amount: number;
  paid_amount: number;
  payment_method: 'cash' | 'qris';
  created_at: string;
  userId: string;
}

export interface TransactionItem {
  id?: string;
  transaction_id: string;
  store_product_id: string;
  name: string;
  quantity: number;
  price_at_transaction: number;
  userId: string;
}

export const globalProductsRef = collection(db, 'global_products');
export const storeProductsRef = collection(db, 'store_products');
export const shiftsRef = collection(db, 'shifts');
export const transactionsRef = collection(db, 'transactions');
export const transactionItemsRef = collection(db, 'transaction_items');

import {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowRight,
  Lock,
  PackageSearch,
  Phone,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import {AdminAuthModal} from './components/AdminAuthModal';
import {AdminPanel} from './components/AdminPanel';
import {CartDrawer} from './components/CartDrawer';
import {CustomItemBox} from './components/CustomItemBox';
import {OrderTrackerModal} from './components/OrderTrackerModal';
import {ProductCard} from './components/ProductCard';
import {OfflineIndicator, PWAInstallButton} from './components/PWAInstallButton';
import {SplashScreen} from './components/SplashScreen';
import {DEFAULT_CATALOG} from './data/defaultCatalog';
import {checkFirestoreConnection} from './firebase';
import {
  createOrderInFirestore,
  deleteProductFromFirestore,
  getCachedAdminPin,
  getCachedOrders,
  getCachedProducts,
  getCachedStoreConfig,
  replaceCatalogInFirestore,
  subscribeToAdminPin,
  subscribeToOrders,
  subscribeToProducts,
  subscribeToStoreConfig,
  toggleProductStockInFirestore,
  updateAdminPinInFirestore,
  updateOrderInFirestore,
  updateProductPriceInFirestore,
  updateStoreConfigInFirestore,
  upsertProductToFirestore,
} from './services/firestoreStore';
import {
  CATEGORIES,
  CartItem,
  CategoryId,
  CustomCartItem,
  CustomerInfo,
  OrderStatus,
  PaymentStatus,
  Product,
  STORE_INFO,
  StoreConfig,
  StoreOrder,
} from './types/store';
import {
  formatINR,
  loadSavedOrders,
  loadStoredCart,
  loadStoredCustomItems,
  loadStoredCustomer,
  playNewOrderChime,
  resolvePackPricing,
  saveCustomerOrderRef,
  SavedOrderRef,
  saveStoredCart,
  saveStoredCustomItems,
  saveStoredCustomer,
} from './utils/storage';

export default function App() {
  const [products, setProducts] = useState<Product[]>(() => getCachedProducts());
  const [storeConfig, setStoreConfig] = useState<StoreConfig>(() =>
    getCachedStoreConfig()
  );
  const [orders, setOrders] = useState<StoreOrder[]>(() => getCachedOrders());
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);
  const [adminPin, setAdminPin] = useState<string>(() => getCachedAdminPin());

  const [cartItems, setCartItems] = useState<CartItem[]>(() =>
    loadStoredCart()
  );
  const [customItems, setCustomItems] = useState<CustomCartItem[]>(() =>
    loadStoredCustomItems()
  );
  const [customer, setCustomer] = useState<CustomerInfo>(() =>
    loadStoredCustomer()
  );

  const [activeCategory, setActiveCategory] = useState<CategoryId>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [savedOrders, setSavedOrders] = useState<SavedOrderRef[]>(() =>
    loadSavedOrders()
  );
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isTrackOrderOpen, setIsTrackOrderOpen] = useState(false);
  const [isAdminAuthOpen, setIsAdminAuthOpen] = useState(false);
  const [isAdminOpen, setIsAdminOpen] = useState(false);

  const seenOrderIdsRef = useRef<Set<string> | null>(null);

  // Subscribe to real-time Firestore catalog, store config & Admin PIN updates across all devices
  useEffect(() => {
    let active = true;

    checkFirestoreConnection().then((res) => {
      if (!active) return;
      if (!res.ok) {
        if (res.reason === 'permission') {
          setSyncWarning(
            'Firestore rules blocked access in tk-kirana-store. Publish firestore.rules in Firebase Console → Firestore Database → Rules.'
          );
        } else if (res.reason === 'offline') {
          setSyncWarning(
            'Cloud Firestore is not yet enabled or reachable for tk-kirana-store. Click "Create database" in Firebase Console → Firestore Database.'
          );
        }
      }
    });

    const unsubProducts = subscribeToProducts(
      (liveProducts, isFromServer) => {
        setProducts(liveProducts);
        if (isFromServer) {
          setSyncWarning(null);
        }
      },
      (errMessage) => {
        setSyncWarning(errMessage);
      }
    );

    const unsubPin = subscribeToAdminPin((livePin) => {
      setAdminPin(livePin);
    });

    const unsubConfig = subscribeToStoreConfig((liveConfig) => {
      setStoreConfig(liveConfig);
    });

    return () => {
      active = false;
      unsubProducts();
      unsubPin();
      unsubConfig();
    };
  }, []);

  // Subscribe to real-time incoming orders only when Store Admin Panel is unlocked & open
  useEffect(() => {
    if (!isAdminOpen) {
      seenOrderIdsRef.current = null;
      return;
    }

    const unsubOrders = subscribeToOrders(
      (liveOrders, isFromServer) => {
        if (isFromServer) {
          setOrdersError(null);
        }

        if (seenOrderIdsRef.current === null) {
          seenOrderIdsRef.current = new Set(liveOrders.map((o) => o.id));
        } else {
          const hasBrandNewOrder = liveOrders.some(
            (o) =>
              o.orderStatus === 'New' && !seenOrderIdsRef.current?.has(o.id)
          );
          if (hasBrandNewOrder) {
            playNewOrderChime();
          }
          liveOrders.forEach((o) => seenOrderIdsRef.current?.add(o.id));
        }

        setOrders(liveOrders);
      },
      (errMsg) => {
        setOrdersError(errMsg);
      }
    );

    return () => {
      unsubOrders();
    };
  }, [isAdminOpen]);

  // Keep existing cart item prices, MRPs & names synced live when Firestore catalog updates
  useEffect(() => {
    setCartItems((prev) => {
      if (prev.length === 0) return prev;
      let changed = false;
      const next = prev.map((item) => {
        const liveProduct = products.find((p) => p.id === item.productId);
        if (!liveProduct) return item;
        const matchedOpt = liveProduct.weightOptions?.find(
          (w) => w.label === item.optionLabel
        );
        const {sellingPrice, mrp} = resolvePackPricing(liveProduct, matchedOpt);
        if (
          sellingPrice !== item.unitPrice ||
          mrp !== item.mrp ||
          liveProduct.teName !== item.teName ||
          liveProduct.enName !== item.enName ||
          liveProduct.image !== item.image
        ) {
          changed = true;
          return {
            ...item,
            unitPrice: sellingPrice,
            mrp,
            teName: liveProduct.teName,
            enName: liveProduct.enName,
            image: liveProduct.image,
          };
        }
        return item;
      });
      return changed ? next : prev;
    });
  }, [products]);

  // Persist customer's own local shopping cart & details per device
  useEffect(() => {
    saveStoredCart(cartItems);
  }, [cartItems]);

  useEffect(() => {
    saveStoredCustomItems(customItems);
  }, [customItems]);

  useEffect(() => {
    saveStoredCustomer(customer);
  }, [customer]);

  // Filter catalog instantaneously by category + Telugu/English/phonetic keywords
  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((item) => {
      if (activeCategory !== 'all' && item.category !== activeCategory) {
        return false;
      }
      if (!q) return true;
      const haystack = `${item.teName} ${item.enName} ${item.keywords || ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [products, activeCategory, searchQuery]);

  // Cart totals
  const {totalItemCount, estimatedTotal} = useMemo(() => {
    const qtySum = cartItems.reduce((sum, item) => sum + item.quantity, 0);
    const priceSum = cartItems.reduce(
      (sum, item) => sum + item.unitPrice * item.quantity,
      0
    );
    return {
      totalItemCount: qtySum + customItems.length,
      estimatedTotal: priceSum,
    };
  }, [cartItems, customItems]);

  const handleAddToCart = (
    product: Product,
    optionLabel: string,
    unitPrice: number,
    mrp?: number
  ) => {
    const key = `${product.id}__${optionLabel}`;
    setCartItems((prev) => {
      const existing = prev.find((i) => i.key === key);
      if (existing) {
        return prev.map((i) =>
          i.key === key ? {...i, quantity: i.quantity + 1, unitPrice, mrp} : i
        );
      }
      return [
        ...prev,
        {
          key,
          productId: product.id,
          teName: product.teName,
          enName: product.enName,
          optionLabel,
          unitPrice,
          mrp,
          quantity: 1,
          image: product.image,
        },
      ];
    });
  };

  const handleUpdateQty = (cartKey: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((item) =>
          item.key === cartKey
            ? {...item, quantity: item.quantity + delta}
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleAddCustomItem = (name: string, quantityText: string) => {
    setCustomItems((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        quantityText,
      },
    ]);
  };

  const handleRemoveCustomItem = (id: string) => {
    setCustomItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearCart = () => {
    setCartItems([]);
    setCustomItems([]);
  };

  const handlePlaceOrder = async (order: StoreOrder) => {
    const nextSaved = saveCustomerOrderRef(order);
    setSavedOrders(nextSaved);
    await createOrderInFirestore(order);
  };

  const handleUpsertProduct = async (product: Product, isNew: boolean) => {
    const existingIdx = products.findIndex((p) => p.id === product.id);
    const sortOrder = isNew
      ? -Date.now()
      : existingIdx >= 0
      ? existingIdx
      : products.length;
    await upsertProductToFirestore(product, sortOrder);
  };

  const handleUpdatePrice = async (productId: string, newBasePrice: number) => {
    const idx = products.findIndex((p) => p.id === productId);
    if (idx < 0) return;
    await updateProductPriceInFirestore(products[idx], newBasePrice, idx);
  };

  const handleToggleStock = async (productId: string, nextInStock: boolean) => {
    const idx = products.findIndex((p) => p.id === productId);
    if (idx < 0) return;
    await toggleProductStockInFirestore(products[idx], nextInStock, idx);
  };

  const handleDeleteProduct = async (productId: string) => {
    await deleteProductFromFirestore(productId);
  };

  const handleImportCatalog = async (nextProducts: Product[]) => {
    await replaceCatalogInFirestore(
      nextProducts,
      products.map((p) => p.id)
    );
  };

  const handleResetDefaultCatalog = async () => {
    await replaceCatalogInFirestore(
      DEFAULT_CATALOG,
      products.map((p) => p.id)
    );
  };

  const handleUpdateAdminPin = async (newPin: string) => {
    await updateAdminPinInFirestore(newPin);
  };

  const handleUpdateStoreConfig = async (nextConfig: StoreConfig) => {
    const saved = await updateStoreConfigInFirestore(nextConfig);
    setStoreConfig(saved);
  };

  const handleUpdateOrder = async (
    order: StoreOrder,
    updates: {orderStatus?: OrderStatus; paymentStatus?: PaymentStatus}
  ) => {
    await updateOrderInFirestore(order, updates);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8F6] text-stone-900">
      <SplashScreen />
      <OfflineIndicator />

      {/* Compact Sticky Top Navigation Bar (56px height) */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-stone-200/90">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
          {/* Brand Zone */}
          <a
            href="#top"
            className="flex items-center gap-2.5 min-w-0 focus-visible:outline-2 focus-visible:outline-emerald-700 rounded-lg"
          >
            <span className="w-9 h-9 rounded-xl bg-[#15803D] text-white font-extrabold text-sm tracking-tight flex items-center justify-center shrink-0">
              TK
            </span>
            <div className="min-w-0 leading-tight">
              <span className="block text-xs sm:text-sm font-extrabold text-stone-900 truncate max-w-[165px] sm:max-w-[280px] lg:max-w-md">
                {STORE_INFO.teName}
              </span>
              <span className="block text-[10px] sm:text-xs font-semibold text-[#15803D] truncate max-w-[165px] sm:max-w-[280px] lg:max-w-md">
                {STORE_INFO.enName}
              </span>
            </div>
          </a>

          {/* Navigation Links (Desktop) */}
          <nav
            aria-label="Store sections"
            className="hidden md:flex items-center gap-6 text-sm font-semibold text-stone-600"
          >
            <a
              href="#catalog"
              className="hover:text-[#15803D] transition-colors whitespace-nowrap shrink-0"
            >
              Groceries
            </a>
            <a
              href="#custom-item-box"
              className="hover:text-[#15803D] transition-colors whitespace-nowrap shrink-0"
            >
              Custom Item
            </a>
            <button
              type="button"
              onClick={() => setIsTrackOrderOpen(true)}
              className="hover:text-[#15803D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Track Order
            </button>
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="hover:text-[#15803D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cart ({totalItemCount})
            </button>
          </nav>

          {/* Primary Action Zone */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              aria-label="Open Order Cart"
              className="inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded-xl bg-[#15803D] text-white text-xs sm:text-sm font-bold hover:bg-[#166534] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span className="tabular-nums">
                {totalItemCount > 0
                  ? `${totalItemCount} · ${formatINR(estimatedTotal)}`
                  : 'Cart'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="top" className="flex-1">
        {/* Bilingual Storefront Identity & Instant Search Band */}
        <section className="bg-white border-b border-stone-200/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-5 sm:pt-8 sm:pb-6">
            <div className="max-w-3xl">
              <h1 className="text-xl sm:text-3xl font-extrabold text-stone-900 leading-snug tracking-tight [text-wrap:balance]">
                {STORE_INFO.teName}
              </h1>
              <p className="text-sm sm:text-base font-semibold text-[#15803D] mt-1">
                {STORE_INFO.enName}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-stone-500 font-medium">
                <span>Fresh Daily Stock</span>
                <span aria-hidden="true">·</span>
                <span>
                  Store Pickup (Free) &amp; Home Delivery (
                  {formatINR(storeConfig.deliveryFee)})
                </span>
                <span aria-hidden="true">·</span>
                <span>UPI &amp; COD Available</span>
              </div>
            </div>

            {/* Instant Bilingual Search Bar + Track My Order Action */}
            <div className="mt-5 flex flex-col sm:flex-row sm:items-center gap-2.5 max-w-3xl">
              <div className="flex-1">
                <label htmlFor="store-search" className="sr-only">
                  Search groceries in Telugu or English
                </label>
                <div className="relative flex items-center">
                  <Search className="w-5 h-5 text-stone-400 absolute left-4 pointer-events-none" />
                  <input
                    id="store-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search in Telugu or English · ఉదా: బియ్యం, కందిపప్పు, Rice, Dal, Sugar..."
                    className="w-full min-h-[48px] pl-11 pr-11 rounded-2xl bg-stone-50 border border-stone-300/90 text-sm sm:text-base text-stone-900 placeholder:text-stone-400 focus:outline-none focus:bg-white focus:border-[#15803D] focus:ring-2 focus:ring-emerald-700/20 transition-all"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2 min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-stone-500 hover:bg-stone-200/70 hover:text-stone-900 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsTrackOrderOpen(true)}
                className="min-h-[48px] px-4 rounded-2xl border border-emerald-700/25 bg-emerald-50/90 text-[#15803D] hover:bg-emerald-100 active:scale-[0.98] transition-all text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <PackageSearch className="w-4 h-4 shrink-0" />
                <span>Track My Order · ఆర్డర్ ట్రాక్</span>
              </button>
            </div>

            {/* Quick Live Order Tracking Strip when Customer has Placed Order(s) */}
            {savedOrders.length > 0 && (
              <div className="mt-3 max-w-3xl rounded-xl border border-emerald-700/20 bg-emerald-50/55 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-stone-700 min-w-0">
                  <span className="font-bold text-emerald-950">
                    Latest Order:
                  </span>{' '}
                  <span className="font-extrabold text-[#15803D] tabular-nums">
                    {savedOrders[0].orderId}
                  </span>{' '}
                  <span className="text-stone-500 tabular-nums">
                    · {formatINR(savedOrders[0].grandTotal)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsTrackOrderOpen(true)}
                  className="text-xs font-extrabold text-[#15803D] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Check Live Status · లైవ్ స్టేటస్</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Scrollable Category Tabs */}
            <div
              className="mt-5 -mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto no-scrollbar"
              role="tablist"
              aria-label="Grocery Categories"
            >
              <div className="inline-flex items-center gap-2 pb-1">
                {CATEGORIES.map((cat) => {
                  const isActive = activeCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveCategory(cat.id)}
                      className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer border ${
                        isActive
                          ? 'bg-[#15803D] text-white border-[#15803D] shadow-xs'
                          : 'bg-stone-100/90 text-stone-700 border-transparent hover:bg-stone-200/80 hover:text-stone-900'
                      }`}
                    >
                      <span>{cat.en}</span>{' '}
                      <span
                        className={
                          isActive ? 'text-emerald-100' : 'text-stone-500'
                        }
                      >
                        ({cat.te})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Product Catalog Grid */}
        <section
          id="catalog"
          className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-28"
        >
          <div className="flex items-baseline justify-between gap-4 mb-4">
            <h2 className="text-base sm:text-lg font-bold text-stone-900">
              {CATEGORIES.find((c) => c.id === activeCategory)?.en} ·{' '}
              <span className="text-stone-600 font-semibold">
                {CATEGORIES.find((c) => c.id === activeCategory)?.te}
              </span>
            </h2>
            <p className="text-xs sm:text-sm font-medium text-stone-500 tabular-nums whitespace-nowrap">
              {filteredProducts.length}{' '}
              {filteredProducts.length === 1 ? 'item' : 'items'}
            </p>
          </div>

          {filteredProducts.length > 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
              {filteredProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  cartItems={cartItems}
                  onAddToCart={handleAddToCart}
                  onUpdateQty={handleUpdateQty}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-stone-200 p-8 sm:p-12 text-center">
              <p className="text-base font-bold text-stone-900">
                No items found for “{searchQuery}”
              </p>
              <p className="text-sm text-stone-600 mt-1">
                మీరు వెతికిన సరుకు జాబితాలో లేదు. కింద ఉన్న “ఇతర సరుకులు (Custom Item)” బాక్స్‌లో నేరుగా చేర్చవచ్చు.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveCategory('all');
                  }}
                  className="min-h-[44px] px-4 rounded-xl border border-stone-300 bg-white text-stone-800 text-sm font-semibold hover:bg-stone-50 cursor-pointer"
                >
                  Show All Items
                </button>
                <a
                  href="#custom-item-box"
                  className="min-h-[44px] px-4 rounded-xl bg-[#15803D] text-white text-sm font-bold hover:bg-[#166534] inline-flex items-center gap-1.5"
                >
                  <span>Add as Custom Item</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>
          )}

          {/* Custom Item / ఇతర సరుకులు Box */}
          <CustomItemBox onAddCustomItem={handleAddCustomItem} />
        </section>
      </main>

      {/* Quiet Store Footer with Store Admin Access */}
      <footer
        className={`bg-white border-t border-stone-200 ${
          totalItemCount > 0 ? 'pb-20 sm:pb-20' : 'pb-8'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-stone-900">
              {STORE_INFO.teName}
            </p>
            <p className="text-xs text-stone-500 mt-0.5">
              {STORE_INFO.enName} · WhatsApp Orders:{' '}
              <a
                href={`https://wa.me/${STORE_INFO.whatsappNumber}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-emerald-800 hover:underline inline-flex items-center gap-1 tabular-nums"
              >
                <Phone className="w-3 h-3 inline" />
                {STORE_INFO.displayPhone}
              </a>
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsAdminAuthOpen(true)}
            className="min-h-[40px] px-3.5 rounded-xl border border-stone-200 bg-stone-50 text-stone-600 hover:text-stone-900 hover:bg-stone-100 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Store Admin</span>
          </button>
        </div>
      </footer>

      {/* Sticky Bottom Cart Bar (appears when items are added) */}
      {totalItemCount > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-30 p-3 pb-safe pointer-events-none">
          <div className="max-w-3xl mx-auto pointer-events-auto">
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="w-full min-h-[54px] px-4 sm:px-5 rounded-2xl bg-[#15803D] text-white shadow-xl shadow-emerald-950/25 hover:bg-[#166534] active:scale-[0.99] transition-all flex items-center justify-between gap-4 cursor-pointer"
            >
              <div className="flex items-center gap-3 text-left">
                <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-medium text-emerald-100 leading-tight tabular-nums">
                    {totalItemCount}{' '}
                    {totalItemCount === 1 ? 'Item' : 'Items'} Selected
                  </p>
                  <p className="text-base sm:text-lg font-extrabold leading-tight tabular-nums">
                    {formatINR(estimatedTotal)}
                    {customItems.length > 0 && (
                      <span className="text-xs font-medium text-emerald-100 ml-1.5">
                        + {customItems.length} custom
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 text-sm font-bold whitespace-nowrap shrink-0">
                <span>View Cart · కార్ట్ చూడండి</span>
                <ArrowRight className="w-4 h-4" />
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Slide-Over Cart, Delivery, UPI QR & Order Placement Drawer */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cartItems={cartItems}
        customItems={customItems}
        customer={customer}
        storeConfig={storeConfig}
        onUpdateCustomer={setCustomer}
        onUpdateQty={handleUpdateQty}
        onRemoveCustomItem={handleRemoveCustomItem}
        onClearCart={handleClearCart}
        onPlaceOrder={handlePlaceOrder}
      />

      {/* Admin 4-Digit PIN Login & 2-Option Forgot PIN Recovery Modal */}
      <AdminAuthModal
        isOpen={isAdminAuthOpen}
        onClose={() => setIsAdminAuthOpen(false)}
        adminPin={adminPin}
        onUpdateAdminPin={handleUpdateAdminPin}
        onAuthenticated={() => {
          setIsAdminAuthOpen(false);
          setIsAdminOpen(true);
        }}
      />

      {/* Customer Live Order Status Tracker Modal */}
      <OrderTrackerModal
        isOpen={isTrackOrderOpen}
        onClose={() => setIsTrackOrderOpen(false)}
        savedOrders={savedOrders}
      />

      {/* Full Store Admin Panel (Live Orders, Products & Per-Variant Stock, Store Settings, Backup) */}
      <AdminPanel
        isOpen={isAdminOpen}
        onClose={() => setIsAdminOpen(false)}
        products={products}
        orders={orders}
        ordersError={ordersError}
        storeConfig={storeConfig}
        adminPin={adminPin}
        syncWarning={syncWarning}
        onUpsertProduct={handleUpsertProduct}
        onUpdatePrice={handleUpdatePrice}
        onToggleStock={handleToggleStock}
        onDeleteProduct={handleDeleteProduct}
        onImportCatalog={handleImportCatalog}
        onResetDefaultCatalog={handleResetDefaultCatalog}
        onUpdateAdminPin={handleUpdateAdminPin}
        onUpdateStoreConfig={handleUpdateStoreConfig}
        onUpdateOrder={handleUpdateOrder}
      />
    </div>
  );
}

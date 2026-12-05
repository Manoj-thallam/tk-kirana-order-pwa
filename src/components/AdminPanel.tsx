import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Camera,
  Check,
  ClipboardList,
  DatabaseBackup,
  Download,
  Edit3,
  Image as ImageIcon,
  KeyRound,
  Package,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CATEGORIES,
  CategoryId,
  OrderStatus,
  PaymentStatus,
  Product,
  STANDARD_WEIGHT_PRESETS,
  StoreConfig,
  StoreOrder,
  WeightOption,
} from '../types/store';
import {
  compressImageToDataUrl,
  formatINR,
  inferMultiplierFromLabel,
  parsePincodeList,
  resolvePackPricing,
} from '../utils/storage';
import {AdminOrdersTab} from './AdminOrdersTab';
import {ProductImage} from './ProductImage';

interface AdminPanelProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  orders: StoreOrder[];
  ordersError: string | null;
  storeConfig: StoreConfig;
  adminPin: string;
  syncWarning?: string | null;
  onUpsertProduct: (product: Product, isNew: boolean) => Promise<void>;
  onUpdatePrice: (productId: string, newBasePrice: number) => Promise<void>;
  onToggleStock: (productId: string, nextInStock: boolean) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onImportCatalog: (products: Product[]) => Promise<void>;
  onResetDefaultCatalog: () => Promise<void>;
  onUpdateAdminPin: (newPin: string) => Promise<void>;
  onUpdateStoreConfig: (config: StoreConfig) => Promise<void>;
  onUpdateOrder: (
    order: StoreOrder,
    updates: {orderStatus?: OrderStatus; paymentStatus?: PaymentStatus}
  ) => Promise<void>;
}

type AdminTab = 'orders' | 'products' | 'backup' | 'settings';

interface PackDraftRow {
  rowId: string;
  label: string;
  mrp: string;
  sellingPrice: string;
  inStock: boolean;
}

interface ProductDraft {
  id: string;
  teName: string;
  enName: string;
  keywords: string;
  category: Exclude<CategoryId, 'all'>;
  packs: PackDraftRow[];
  image: string;
  inStock: boolean;
}

function makeRowId(): string {
  return `pack-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

const EMPTY_DRAFT = (): ProductDraft => ({
  id: `item-${Date.now()}`,
  teName: '',
  enName: '',
  keywords: '',
  category: 'rice_grains',
  packs: [
    {rowId: makeRowId(), label: '500g', mrp: '', sellingPrice: '', inStock: true},
    {rowId: makeRowId(), label: '1 Kg', mrp: '', sellingPrice: '', inStock: true},
  ],
  image: '',
  inStock: true,
});

export const AdminPanel: React.FC<AdminPanelProps> = ({
  isOpen,
  onClose,
  products,
  orders,
  ordersError,
  storeConfig,
  adminPin,
  syncWarning,
  onUpsertProduct,
  onUpdatePrice,
  onToggleStock,
  onDeleteProduct,
  onImportCatalog,
  onResetDefaultCatalog,
  onUpdateAdminPin,
  onUpdateStoreConfig,
  onUpdateOrder,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('orders');
  const [adminSearch, setAdminSearch] = useState('');
  const [editingDraft, setEditingDraft] = useState<ProductDraft | null>(null);
  const [isNewProduct, setIsNewProduct] = useState(false);
  const [photoInputTab, setPhotoInputTab] = useState<'upload' | 'url'>('upload');
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [photoInfo, setPhotoInfo] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [resetConfirm, setResetConfirm] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [quickPriceEdits, setQuickPriceEdits] = useState<Record<string, string>>(
    {}
  );
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Store Settings (Delivery Pincodes, Fee & Business UPI)
  const [pincodesInput, setPincodesInput] = useState(
    storeConfig.allowedPincodes.join(', ')
  );
  const [deliveryFeeInput, setDeliveryFeeInput] = useState(
    String(storeConfig.deliveryFee)
  );
  const [merchantUpiInput, setMerchantUpiInput] = useState(
    storeConfig.merchantUpiId
  );
  const [merchantNameInput, setMerchantNameInput] = useState(
    storeConfig.merchantName
  );
  const [configStatus, setConfigStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // PIN change form state
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinStatus, setPinStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  // Sync local Store Settings inputs when Firestore storeConfig updates
  useEffect(() => {
    setPincodesInput(storeConfig.allowedPincodes.join(', '));
    setDeliveryFeeInput(String(storeConfig.deliveryFee));
    setMerchantUpiInput(storeConfig.merchantUpiId);
    setMerchantNameInput(storeConfig.merchantName);
  }, [storeConfig]);

  const newOrdersCount = useMemo(
    () => orders.filter((o) => o.orderStatus === 'New').length,
    [orders]
  );

  const filteredProducts = useMemo(() => {
    const q = adminSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.teName.toLowerCase().includes(q) ||
        p.enName.toLowerCase().includes(q) ||
        (p.keywords || '').toLowerCase().includes(q)
    );
  }, [products, adminSearch]);

  if (!isOpen) return null;

  const showStatus = (type: 'success' | 'error', text: string) => {
    setStatusBanner({type, text});
    window.setTimeout(() => setStatusBanner(null), 4000);
  };

  const openAddForm = () => {
    setIsNewProduct(true);
    setEditingDraft(EMPTY_DRAFT());
    setPhotoInfo(null);
    setPhotoInputTab('upload');
  };

  const openEditForm = (p: Product) => {
    setIsNewProduct(false);
    const existingPacks: PackDraftRow[] =
      p.weightOptions && p.weightOptions.length > 0
        ? p.weightOptions.map((opt) => {
            const resolved = resolvePackPricing(p, opt);
            return {
              rowId: makeRowId(),
              label: opt.label,
              mrp:
                typeof opt.mrp === 'number' && opt.mrp > 0
                  ? String(opt.mrp)
                  : '',
              sellingPrice: String(resolved.sellingPrice),
              inStock: p.inStock && opt.inStock !== false,
            };
          })
        : [
            {
              rowId: makeRowId(),
              label: p.unitLabel || '1 Pack',
              mrp: typeof p.mrp === 'number' && p.mrp > 0 ? String(p.mrp) : '',
              sellingPrice: String(p.basePrice),
              inStock: p.inStock,
            },
          ];

    setEditingDraft({
      id: p.id,
      teName: p.teName,
      enName: p.enName,
      keywords: p.keywords || '',
      category: p.category,
      packs: existingPacks,
      image: p.image,
      inStock: p.inStock,
    });
    setPhotoInfo(null);
    setPhotoInputTab(p.image.startsWith('http') ? 'url' : 'upload');
  };

  const handleAddPresetPack = (
    presetLabel: string,
    presetMultiplier: number
  ) => {
    if (!editingDraft) return;
    if (editingDraft.packs.length >= 12) {
      showStatus('error', 'Maximum 12 pack sizes per product.');
      return;
    }
    const alreadyExists = editingDraft.packs.some(
      (p) => p.label.trim().toLowerCase() === presetLabel.toLowerCase()
    );
    if (alreadyExists) return;

    const oneKgRow = editingDraft.packs.find(
      (r) =>
        r.label.trim().toLowerCase() === '1 kg' ||
        inferMultiplierFromLabel(r.label) === 1
    );
    const baseSelling = oneKgRow ? Number(oneKgRow.sellingPrice) : 0;
    const baseMrp = oneKgRow ? Number(oneKgRow.mrp) : 0;

    const suggestedSelling =
      Number.isFinite(baseSelling) && baseSelling > 0
        ? String(Math.max(1, Math.round(baseSelling * presetMultiplier)))
        : '';
    const suggestedMrp =
      Number.isFinite(baseMrp) && baseMrp > 0
        ? String(Math.max(1, Math.round(baseMrp * presetMultiplier)))
        : '';

    setEditingDraft({
      ...editingDraft,
      packs: [
        ...editingDraft.packs,
        {
          rowId: makeRowId(),
          label: presetLabel,
          mrp: suggestedMrp,
          sellingPrice: suggestedSelling,
          inStock: true,
        },
      ],
    });
  };

  const handleAddCustomPack = () => {
    if (!editingDraft) return;
    if (editingDraft.packs.length >= 12) {
      showStatus('error', 'Maximum 12 pack sizes per product.');
      return;
    }
    setEditingDraft({
      ...editingDraft,
      packs: [
        ...editingDraft.packs,
        {
          rowId: makeRowId(),
          label: '',
          mrp: '',
          sellingPrice: '',
          inStock: true,
        },
      ],
    });
  };

  const handleUpdatePackRow = (
    rowId: string,
    field: 'label' | 'mrp' | 'sellingPrice',
    value: string
  ) => {
    if (!editingDraft) return;
    setEditingDraft({
      ...editingDraft,
      packs: editingDraft.packs.map((row) =>
        row.rowId === rowId ? {...row, [field]: value} : row
      ),
    });
  };

  const handleTogglePackStock = (rowId: string) => {
    if (!editingDraft) return;
    const nextPacks = editingDraft.packs.map((row) =>
      row.rowId === rowId ? {...row, inStock: !row.inStock} : row
    );
    const anyPackInStock = nextPacks.some((row) => row.inStock);
    setEditingDraft({
      ...editingDraft,
      packs: nextPacks,
      inStock: anyPackInStock,
    });
  };

  const handleRemovePackRow = (rowId: string) => {
    if (!editingDraft || editingDraft.packs.length <= 1) return;
    setEditingDraft({
      ...editingDraft,
      packs: editingDraft.packs.filter((row) => row.rowId !== rowId),
    });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingDraft) return;
    setCompressingPhoto(true);
    setPhotoInfo(null);
    try {
      const {dataUrl, sizeKb} = await compressImageToDataUrl(file, 360, 0.72);
      setEditingDraft({...editingDraft, image: dataUrl});
      setPhotoInfo(`Compressed square photo ready (${sizeKb} KB).`);
    } catch (err) {
      setPhotoInfo(
        err instanceof Error ? err.message : 'Could not process image.'
      );
    } finally {
      setCompressingPhoto(false);
      e.target.value = '';
    }
  };

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDraft) return;

    if (!editingDraft.teName.trim() || !editingDraft.enName.trim()) {
      showStatus('error', 'Both Telugu and English product names are required.');
      return;
    }

    if (editingDraft.packs.length === 0) {
      showStatus(
        'error',
        'Please add at least one pack size with a selling price.'
      );
      return;
    }

    const builtOptions: WeightOption[] = [];
    for (let i = 0; i < editingDraft.packs.length; i++) {
      const row = editingDraft.packs[i];
      const label = row.label.trim();
      const selling = Number(row.sellingPrice);
      const mrpNum = row.mrp.trim() ? Number(row.mrp) : undefined;

      if (!label) {
        showStatus(
          'error',
          `Pack #${i + 1} needs a Pack Size / Weight label (e.g. 500g, 1 Kg).`
        );
        return;
      }
      if (!Number.isFinite(selling) || selling <= 0) {
        showStatus(
          'error',
          `Please enter a valid Selling Price (₹) for "${label}".`
        );
        return;
      }
      if (mrpNum !== undefined && (!Number.isFinite(mrpNum) || mrpNum <= 0)) {
        showStatus(
          'error',
          `Invalid MRP entered for "${label}". Leave blank or enter a positive ₹ amount.`
        );
        return;
      }

      const opt: WeightOption = {
        label,
        multiplier: inferMultiplierFromLabel(label),
        sellingPrice: Math.round(selling),
        inStock: row.inStock,
      };
      if (mrpNum && mrpNum > 0) {
        opt.mrp = Math.round(mrpNum);
      }
      builtOptions.push(opt);
    }

    const primaryOption =
      builtOptions.find(
        (o) => o.label.toLowerCase() === '1 kg' || o.multiplier === 1
      ) || builtOptions[0];

    const anyVariantInStock = builtOptions.some((o) => o.inStock !== false);

    const updatedProduct: Product = {
      id: editingDraft.id || `item-${Date.now()}`,
      teName: editingDraft.teName.trim(),
      enName: editingDraft.enName.trim(),
      keywords: editingDraft.keywords.trim(),
      category: editingDraft.category,
      pricingMode: builtOptions.length > 1 ? 'weight' : 'unit',
      basePrice: primaryOption.sellingPrice || 1,
      mrp: primaryOption.mrp,
      unitLabel: primaryOption.label,
      weightOptions: builtOptions,
      image: editingDraft.image.trim(),
      inStock: editingDraft.inStock && anyVariantInStock,
    };

    setIsSaving(true);
    try {
      await onUpsertProduct(updatedProduct, isNewProduct);
      setEditingDraft(null);
      showStatus(
        'success',
        isNewProduct
          ? 'New product, pack prices & stock synced live to Firestore.'
          : 'Pack prices, MRPs & variant stock synced live to Firestore.'
      );
    } catch (err) {
      showStatus(
        'error',
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'Could not save product to Firestore. Check connection & Firestore rules.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleQuickPriceSave = async (item: Product) => {
    const raw = quickPriceEdits[item.id];
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      showStatus('error', 'Please enter a valid price greater than ₹0.');
      return;
    }
    setBusyProductId(item.id);
    try {
      await onUpdatePrice(item.id, parsed);
      setQuickPriceEdits((prev) => {
        const next = {...prev};
        delete next[item.id];
        return next;
      });
      showStatus(
        'success',
        `${item.enName} price updated to ${formatINR(parsed)} live across all devices!`
      );
    } catch {
      showStatus(
        'error',
        'Could not update price in Firestore. Check internet connection & Firestore rules.'
      );
    } finally {
      setBusyProductId(null);
    }
  };

  const handleToggleStock = async (productId: string) => {
    const target = products.find((p) => p.id === productId);
    if (!target) return;
    setBusyProductId(productId);
    try {
      await onToggleStock(productId, !target.inStock);
      showStatus('success', 'Stock status synced live.');
    } catch {
      showStatus(
        'error',
        'Could not update stock in Firestore. Check connection & rules.'
      );
    } finally {
      setBusyProductId(null);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    setBusyProductId(productId);
    try {
      await onDeleteProduct(productId);
      setDeleteConfirmId(null);
      showStatus('success', 'Product deleted from Firestore catalog.');
    } catch {
      showStatus(
        'error',
        'Could not delete product from Firestore. Check connection & rules.'
      );
    } finally {
      setBusyProductId(null);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(products, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tk-kirana-catalog-${dateStamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showStatus('success', `Exported ${products.length} products as JSON.`);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!Array.isArray(parsed) || parsed.length === 0) {
          showStatus(
            'error',
            'Backup file must contain a non-empty product list.'
          );
          return;
        }
        const valid = parsed.every(
          (item) =>
            item &&
            typeof item.id === 'string' &&
            typeof item.teName === 'string' &&
            typeof item.enName === 'string' &&
            typeof item.basePrice === 'number'
        );
        if (!valid) {
          showStatus('error', 'Invalid catalog JSON structure.');
          return;
        }
        setIsSaving(true);
        await onImportCatalog(parsed as Product[]);
        showStatus(
          'success',
          `Imported & synced ${parsed.length} products to Firestore.`
        );
      } catch {
        showStatus(
          'error',
          'Could not import JSON backup to Firestore. Check file format and connection.'
        );
      } finally {
        setIsSaving(false);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSaveStoreConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setConfigStatus(null);

    const parsedPins = parsePincodeList(pincodesInput);
    if (parsedPins.length === 0) {
      setConfigStatus({
        type: 'error',
        text: 'Please enter at least one valid 6-digit delivery pincode (e.g. 518122).',
      });
      return;
    }

    const parsedFee = Number(deliveryFeeInput);
    if (!Number.isFinite(parsedFee) || parsedFee < 0 || parsedFee > 1000) {
      setConfigStatus({
        type: 'error',
        text: 'Home Delivery Fee must be between ₹0 and ₹1,000.',
      });
      return;
    }

    if (!merchantUpiInput.trim() || !merchantUpiInput.includes('@')) {
      setConfigStatus({
        type: 'error',
        text: 'Please enter a valid Business UPI ID (e.g. BHARATPE.90061640212@fbpe).',
      });
      return;
    }

    if (!merchantNameInput.trim()) {
      setConfigStatus({
        type: 'error',
        text: 'Merchant Name is required for UPI payments.',
      });
      return;
    }

    setIsSaving(true);
    try {
      await onUpdateStoreConfig({
        allowedPincodes: parsedPins,
        deliveryFee: Math.round(parsedFee),
        merchantUpiId: merchantUpiInput.trim(),
        merchantName: merchantNameInput.trim(),
      });
      setConfigStatus({
        type: 'success',
        text: 'Delivery pincodes, fee & Business UPI settings synced live to Firestore!',
      });
    } catch {
      setConfigStatus({
        type: 'error',
        text: 'Could not save Store Settings. Publish updated firestore.rules in Firebase Console.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinStatus(null);

    if (currentPin !== adminPin) {
      setPinStatus({type: 'error', text: 'Current PIN is incorrect.'});
      return;
    }
    if (!/^\d{4}$/.test(newPin)) {
      setPinStatus({type: 'error', text: 'New PIN must be exactly 4 digits.'});
      return;
    }
    if (newPin !== confirmPin) {
      setPinStatus({
        type: 'error',
        text: 'New PIN and Confirm PIN do not match.',
      });
      return;
    }

    setIsSaving(true);
    try {
      await onUpdateAdminPin(newPin);
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setPinStatus({
        type: 'success',
        text: 'Admin PIN updated live across all devices!',
      });
    } catch {
      setPinStatus({
        type: 'error',
        text: 'Could not save PIN to Firestore. Check your internet connection & rules.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Store Admin Panel"
    >
      <div className="flex h-full sm:h-[92vh] w-full max-w-4xl flex-col bg-[#F7F8F6] sm:rounded-2xl shadow-2xl overflow-hidden border border-stone-200">
        {/* Top Admin Header */}
        <div className="flex items-center justify-between gap-4 bg-white border-b border-stone-200 px-5 py-4 shrink-0">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-stone-900">
              Store Admin Panel · స్టోర్ అడ్మిన్
            </h2>
            <p className="text-xs text-stone-500">
              Manage live orders, pack prices, per-size stock, delivery pincodes &amp; Business UPI
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-3.5 rounded-xl border border-stone-200 text-xs font-bold text-stone-700 hover:bg-stone-100 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Close</span>
          </button>
        </div>

        {/* Admin Tabs */}
        <div className="flex items-center gap-1.5 bg-white border-b border-stone-200 px-5 py-2 shrink-0 overflow-x-auto no-scrollbar">
          {(
            [
              {
                id: 'orders',
                label: 'Orders',
                badge: newOrdersCount > 0 ? `${newOrdersCount} New` : `${orders.length}`,
                highlightBadge: newOrdersCount > 0,
                icon: ClipboardList,
              },
              {
                id: 'products',
                label: `Products (${products.length})`,
                badge: null,
                highlightBadge: false,
                icon: Package,
              },
              {
                id: 'settings',
                label: 'Store Settings & PIN',
                badge: null,
                highlightBadge: false,
                icon: KeyRound,
              },
              {
                id: 'backup',
                label: 'Backup & Export',
                badge: null,
                highlightBadge: false,
                icon: DatabaseBackup,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setEditingDraft(null);
                }}
                className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#15803D] text-white'
                    : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[11px] font-bold tabular-nums ${
                      tab.highlightBadge
                        ? active
                          ? 'bg-amber-400 text-stone-950'
                          : 'bg-amber-100 text-amber-900'
                        : active
                        ? 'bg-white/20 text-white'
                        : 'bg-stone-100 text-stone-600'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Firestore Setup Notice */}
        {syncWarning && (
          <div className="px-5 py-3 text-xs font-medium bg-amber-50 text-amber-950 border-b border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>{syncWarning}</span>
            <a
              href="https://console.firebase.google.com/project/tk-kirana-store/firestore"
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-[#15803D] underline underline-offset-2 whitespace-nowrap shrink-0"
            >
              Open Firebase Console →
            </a>
          </div>
        )}

        {/* Status Toast Banner */}
        {statusBanner && (
          <div
            role="status"
            className={`px-5 py-2.5 text-xs font-semibold flex items-center justify-between ${
              statusBanner.type === 'success'
                ? 'bg-emerald-50 text-emerald-900 border-b border-emerald-200'
                : 'bg-red-50 text-red-800 border-b border-red-200'
            }`}
          >
            <span>{statusBanner.text}</span>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="p-1 cursor-pointer"
              aria-label="Dismiss message"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Main Scrollable Admin Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {/* TAB 1: LIVE ORDERS DASHBOARD */}
          {activeTab === 'orders' && (
            <AdminOrdersTab
              orders={orders}
              ordersError={ordersError}
              onUpdateOrder={onUpdateOrder}
              onNotify={showStatus}
            />
          )}

          {/* TAB 2: PRODUCTS CRUD */}
          {activeTab === 'products' && (
            <>
              {editingDraft ? (
                <form
                  onSubmit={handleSaveDraft}
                  className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-5 space-y-6"
                >
                  <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                    <h3 className="text-base font-bold text-stone-900">
                      {isNewProduct
                        ? 'Add New Product'
                        : 'Edit Product, Pack Prices & Variant Stock'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setEditingDraft(null)}
                      className="text-xs font-semibold text-stone-500 hover:text-stone-900 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>

                  {/* Basic Info + Photo */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                    {/* Photo Editor Column */}
                    <div className="md:col-span-4 space-y-3">
                      <label className="block text-xs font-bold text-stone-700">
                        Product Photo
                      </label>
                      <div className="w-40 h-40 mx-auto md:w-full md:h-auto rounded-2xl overflow-hidden border border-stone-200">
                        <ProductImage
                          src={editingDraft.image}
                          alt={editingDraft.enName || 'Preview'}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-stone-100">
                        <button
                          type="button"
                          onClick={() => setPhotoInputTab('upload')}
                          className={`py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                            photoInputTab === 'upload'
                              ? 'bg-white text-stone-900 shadow-xs'
                              : 'text-stone-600'
                          }`}
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>Upload / Cam</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPhotoInputTab('url')}
                          className={`py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                            photoInputTab === 'url'
                              ? 'bg-white text-stone-900 shadow-xs'
                              : 'text-stone-600'
                          }`}
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>Image URL</span>
                        </button>
                      </div>

                      {photoInputTab === 'upload' ? (
                        <div className="space-y-2">
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handlePhotoUpload}
                            className="hidden"
                          />
                          <button
                            type="button"
                            disabled={compressingPhoto}
                            onClick={() => fileInputRef.current?.click()}
                            className="w-full min-h-[42px] px-3 rounded-xl border border-dashed border-emerald-700/40 bg-emerald-50/50 text-emerald-900 text-xs font-bold hover:bg-emerald-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Camera className="w-4 h-4" />
                            <span>
                              {compressingPhoto
                                ? 'Compressing photo...'
                                : 'Take Photo / Choose Image'}
                            </span>
                          </button>
                          {photoInfo && (
                            <p className="text-[11px] font-medium text-emerald-800">
                              {photoInfo}
                            </p>
                          )}
                        </div>
                      ) : (
                        <input
                          type="url"
                          value={
                            editingDraft.image.startsWith('data:')
                              ? ''
                              : editingDraft.image
                          }
                          onChange={(e) =>
                            setEditingDraft({
                              ...editingDraft,
                              image: e.target.value,
                            })
                          }
                          placeholder="https://example.com/product.jpg"
                          className="w-full min-h-[42px] px-3 rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-900 focus:outline-none focus:bg-white focus:border-[#15803D]"
                        />
                      )}
                    </div>

                    {/* Product Details Column */}
                    <div className="md:col-span-8 space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-stone-700 mb-1">
                            Telugu Name (తెలుగు పేరు) *
                          </label>
                          <input
                            type="text"
                            required
                            value={editingDraft.teName}
                            onChange={(e) =>
                              setEditingDraft({
                                ...editingDraft,
                                teName: e.target.value,
                              })
                            }
                            placeholder="ఉదా: సోనా మసూరి బియ్యం"
                            className="w-full min-h-[44px] px-3.5 rounded-xl bg-stone-50 border border-stone-200 text-sm focus:outline-none focus:bg-white focus:border-[#15803D]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-stone-700 mb-1">
                            English Name *
                          </label>
                          <input
                            type="text"
                            required
                            value={editingDraft.enName}
                            onChange={(e) =>
                              setEditingDraft({
                                ...editingDraft,
                                enName: e.target.value,
                              })
                            }
                            placeholder="e.g. Sona Masoori Rice"
                            className="w-full min-h-[44px] px-3.5 rounded-xl bg-stone-50 border border-stone-200 text-sm focus:outline-none focus:bg-white focus:border-[#15803D]"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-stone-700 mb-1">
                            Category
                          </label>
                          <select
                            value={editingDraft.category}
                            onChange={(e) =>
                              setEditingDraft({
                                ...editingDraft,
                                category: e.target.value as Exclude<
                                  CategoryId,
                                  'all'
                                >,
                              })
                            }
                            className="w-full min-h-[44px] px-3 rounded-xl bg-stone-50 border border-stone-200 text-sm focus:outline-none focus:bg-white focus:border-[#15803D]"
                          >
                            {CATEGORIES.filter((c) => c.id !== 'all').map(
                              (cat) => (
                                <option key={cat.id} value={cat.id}>
                                  {cat.en} ({cat.te})
                                </option>
                              )
                            )}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-stone-700 mb-1">
                            Search Keywords (Optional)
                          </label>
                          <input
                            type="text"
                            value={editingDraft.keywords}
                            onChange={(e) =>
                              setEditingDraft({
                                ...editingDraft,
                                keywords: e.target.value,
                              })
                            }
                            placeholder="e.g. biyyam sona masoori rice"
                            className="w-full min-h-[44px] px-3.5 rounded-xl bg-stone-50 border border-stone-200 text-sm focus:outline-none focus:bg-white focus:border-[#15803D]"
                          />
                        </div>
                      </div>

                      <label className="inline-flex items-center gap-2.5 cursor-pointer select-none pt-1">
                        <input
                          type="checkbox"
                          checked={editingDraft.inStock}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setEditingDraft({
                              ...editingDraft,
                              inStock: checked,
                              packs: editingDraft.packs.map((p) => ({
                                ...p,
                                inStock: checked
                                  ? editingDraft.packs.every((x) => !x.inStock)
                                    ? true
                                    : p.inStock
                                  : false,
                              })),
                            });
                          }}
                          className="w-4 h-4 accent-[#15803D] rounded"
                        />
                        <span className="text-sm font-semibold text-stone-800">
                          Product is In Stock (అందుబాటులో ఉంది)
                        </span>
                      </label>
                    </div>
                  </div>

                  {/* Multi-Pack Sizes, MRP, Selling Price & Per-Variant Stock Section */}
                  <div className="border-t border-stone-200 pt-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-extrabold text-stone-900">
                          Pack Sizes, Pricing &amp; Per-Size Stock · ప్యాక్ సైజులు, ధరలు &amp; స్టాక్
                        </h4>
                        <p className="text-xs text-stone-500 mt-0.5">
                          Set MRP, discounted Selling Price, and individual In Stock / Out of Stock status for each pack size (e.g., 1L In Stock, 5L Out of Stock).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleAddCustomPack}
                        className="min-h-[38px] px-3 rounded-xl border border-[#15803D] bg-emerald-50 text-[#15803D] text-xs font-bold hover:bg-emerald-100 inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" strokeWidth={2.5} />
                        <span>Add Custom Pack</span>
                      </button>
                    </div>

                    {/* Quick-Add Common Weight Presets */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-stone-500 mr-1">
                        Quick add:
                      </span>
                      {STANDARD_WEIGHT_PRESETS.map((preset) => {
                        const exists = editingDraft.packs.some(
                          (p) =>
                            p.label.trim().toLowerCase() ===
                            preset.label.toLowerCase()
                        );
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            disabled={exists}
                            onClick={() =>
                              handleAddPresetPack(preset.label, preset.multiplier)
                            }
                            className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold border transition-colors ${
                              exists
                                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-700 cursor-default'
                                : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100 hover:border-stone-300 cursor-pointer'
                            }`}
                          >
                            {exists ? `✓ ${preset.label}` : `+ ${preset.label}`}
                          </button>
                        );
                      })}
                    </div>

                    {/* Editable Pack Rows */}
                    <div className="space-y-2.5">
                      {editingDraft.packs.map((row, index) => {
                        const mrpNum = Number(row.mrp);
                        const sellNum = Number(row.sellingPrice);
                        const hasDiscount =
                          row.mrp.trim() !== '' &&
                          Number.isFinite(mrpNum) &&
                          Number.isFinite(sellNum) &&
                          sellNum > 0 &&
                          mrpNum > sellNum;
                        const mult = inferMultiplierFromLabel(row.label);
                        const showBulkRate =
                          mult > 1 &&
                          Number.isFinite(sellNum) &&
                          sellNum > 0 &&
                          /(kg|kilo|litre|liter|\bl\b|\bltr\b)/i.test(row.label);

                        return (
                          <div
                            key={row.rowId}
                            className={`rounded-xl border p-3 space-y-2 transition-colors ${
                              row.inStock
                                ? 'border-stone-200 bg-stone-50/70'
                                : 'border-amber-300/70 bg-amber-50/40'
                            }`}
                          >
                            <div className="grid grid-cols-12 gap-2.5 items-end">
                              <div className="col-span-12 sm:col-span-3">
                                <label className="block text-[11px] font-bold text-stone-600 mb-1">
                                  Pack Size #{index + 1} *
                                </label>
                                <input
                                  type="text"
                                  required
                                  value={row.label}
                                  onChange={(e) =>
                                    handleUpdatePackRow(
                                      row.rowId,
                                      'label',
                                      e.target.value
                                    )
                                  }
                                  placeholder="e.g. 500g, 1 Kg, 1L"
                                  className="w-full min-h-[42px] px-3 rounded-lg bg-white border border-stone-300 text-sm font-semibold text-stone-900 focus:outline-none focus:border-[#15803D]"
                                />
                              </div>

                              <div className="col-span-6 sm:col-span-2">
                                <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                                  MRP (₹)
                                </label>
                                <input
                                  type="number"
                                  min="1"
                                  step="1"
                                  value={row.mrp}
                                  onChange={(e) =>
                                    handleUpdatePackRow(
                                      row.rowId,
                                      'mrp',
                                      e.target.value
                                    )
                                  }
                                  placeholder="Optional"
                                  className="w-full min-h-[42px] px-2.5 rounded-lg bg-white border border-stone-300 text-sm tabular-nums text-stone-700 focus:outline-none focus:border-[#15803D]"
                                />
                              </div>

                              <div className="col-span-6 sm:col-span-3">
                                <label className="block text-[11px] font-bold text-emerald-900 mb-1">
                                  Our Price (₹) *
                                </label>
                                <input
                                  type="number"
                                  min="1"
                                  step="1"
                                  required
                                  value={row.sellingPrice}
                                  onChange={(e) =>
                                    handleUpdatePackRow(
                                      row.rowId,
                                      'sellingPrice',
                                      e.target.value
                                    )
                                  }
                                  placeholder="e.g. 60"
                                  className="w-full min-h-[42px] px-2.5 rounded-lg bg-white border border-emerald-700/40 text-sm font-bold tabular-nums text-stone-900 focus:outline-none focus:border-[#15803D] focus:ring-2 focus:ring-emerald-700/15"
                                />
                              </div>

                              {/* Per-Variant Stock Toggle */}
                              <div className="col-span-9 sm:col-span-3">
                                <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                                  Variant Stock
                                </label>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleTogglePackStock(row.rowId)
                                  }
                                  className={`w-full min-h-[42px] px-2.5 rounded-lg text-xs font-bold border transition-colors whitespace-nowrap cursor-pointer ${
                                    row.inStock
                                      ? 'bg-emerald-50 border-emerald-700/30 text-[#15803D] hover:bg-emerald-100'
                                      : 'bg-amber-100/80 border-amber-500/40 text-amber-900 hover:bg-amber-100'
                                  }`}
                                >
                                  {row.inStock ? 'In Stock' : 'Out of Stock'}
                                </button>
                              </div>

                              <div className="col-span-3 sm:col-span-1 flex justify-end">
                                <button
                                  type="button"
                                  disabled={editingDraft.packs.length <= 1}
                                  onClick={() => handleRemovePackRow(row.rowId)}
                                  className="min-w-[40px] min-h-[42px] flex items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-400 hover:text-red-600 hover:border-red-200 hover:bg-red-50 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                                  aria-label={`Remove pack ${row.label || index + 1}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>

                            {/* Live inline preview of discount & per-kg/per-L bulk rate */}
                            {(hasDiscount || showBulkRate || !row.inStock) && (
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] tabular-nums pl-0.5">
                                {!row.inStock && (
                                  <span className="font-bold text-amber-800">
                                    Greyed out &amp; disabled on storefront
                                  </span>
                                )}
                                {hasDiscount && (
                                  <span className="font-bold text-[#15803D]">
                                    Customer sees:{' '}
                                    <span className="line-through text-stone-400 font-medium">
                                      {formatINR(mrpNum)}
                                    </span>{' '}
                                    {formatINR(sellNum)} · Save{' '}
                                    {formatINR(mrpNum - sellNum)}
                                  </span>
                                )}
                                {showBulkRate && (
                                  <span className="font-semibold text-stone-600">
                                    Effective rate: ₹
                                    {Math.round((sellNum / mult) * 10) / 10}/
                                    {/litre|liter|\bl\b|\bltr\b/i.test(row.label)
                                      ? 'L'
                                      : 'kg'}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-100">
                    <button
                      type="button"
                      onClick={() => setEditingDraft(null)}
                      className="min-h-[44px] px-4 rounded-xl border border-stone-300 text-sm font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="min-h-[44px] px-6 rounded-xl bg-[#15803D] text-white text-sm font-bold hover:bg-[#166534] disabled:bg-stone-300 disabled:text-stone-500 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>
                        {isSaving
                          ? 'Syncing to Firestore...'
                          : isNewProduct
                          ? 'Add Product'
                          : 'Save Changes'}
                      </span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-4">
                  {/* Search + Add New Product toolbar */}
                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={adminSearch}
                        onChange={(e) => setAdminSearch(e.target.value)}
                        placeholder="Search products in admin..."
                        className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-white border border-stone-200 text-sm focus:outline-none focus:border-[#15803D]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={openAddForm}
                      className="min-h-[44px] px-4 rounded-xl bg-[#15803D] text-white text-sm font-bold hover:bg-[#166534] inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" strokeWidth={2.5} />
                      <span>Add Product (+ కొత్త సరుకు)</span>
                    </button>
                  </div>

                  {/* Product Inventory List */}
                  <div className="bg-white rounded-2xl border border-stone-200 divide-y divide-stone-100 overflow-hidden">
                    {filteredProducts.map((item) => {
                      const draftPrice =
                        quickPriceEdits[item.id] !== undefined
                          ? quickPriceEdits[item.id]
                          : String(item.basePrice);
                      const isPriceDirty =
                        quickPriceEdits[item.id] !== undefined &&
                        Number(quickPriceEdits[item.id]) !== item.basePrice;
                      const packCount = item.weightOptions?.length ?? 1;
                      const outOfStockPackCount =
                        item.weightOptions?.filter((w) => w.inStock === false)
                          .length ?? 0;

                      return (
                        <div
                          key={item.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 hover:bg-stone-50/70 transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-14 h-14 rounded-xl overflow-hidden shrink-0 border border-stone-200/80">
                              <ProductImage
                                src={item.image}
                                alt={item.enName}
                                outOfStock={!item.inStock}
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-stone-900 truncate">
                                {item.teName}
                              </p>
                              <p className="text-xs text-stone-600 truncate">
                                {item.enName}
                              </p>
                              <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                                <div className="inline-flex items-center rounded-lg border border-stone-300 bg-white overflow-hidden focus-within:border-[#15803D] focus-within:ring-1 focus-within:ring-emerald-700/20">
                                  <span className="pl-2 pr-1 text-xs font-bold text-stone-500">
                                    ₹
                                  </span>
                                  <input
                                    type="number"
                                    min="1"
                                    step="1"
                                    aria-label={`Price for ${item.enName}`}
                                    value={draftPrice}
                                    onChange={(e) =>
                                      setQuickPriceEdits((prev) => ({
                                        ...prev,
                                        [item.id]: e.target.value,
                                      }))
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' && isPriceDirty) {
                                        e.preventDefault();
                                        void handleQuickPriceSave(item);
                                      }
                                    }}
                                    className="w-16 py-1 pr-1.5 text-xs font-bold text-stone-900 tabular-nums focus:outline-none"
                                  />
                                </div>
                                {item.mrp && item.mrp > item.basePrice && (
                                  <span className="text-[11px] font-medium text-stone-400 line-through tabular-nums">
                                    {formatINR(item.mrp)}
                                  </span>
                                )}
                                <span className="text-[11px] text-stone-500">
                                  / {item.unitLabel}
                                  {packCount > 1 ? ` · ${packCount} packs` : ''}
                                </span>
                                {outOfStockPackCount > 0 && item.inStock && (
                                  <span className="text-[11px] font-bold text-amber-700 tabular-nums">
                                    · {outOfStockPackCount} pack
                                    {outOfStockPackCount > 1 ? 's' : ''} out of
                                    stock
                                  </span>
                                )}
                                {isPriceDirty && (
                                  <button
                                    type="button"
                                    disabled={busyProductId === item.id}
                                    onClick={() => handleQuickPriceSave(item)}
                                    className="min-h-[28px] px-2.5 rounded-lg bg-[#15803D] text-white text-[11px] font-bold hover:bg-[#166534] disabled:opacity-60 cursor-pointer"
                                  >
                                    {busyProductId === item.id
                                      ? 'Saving...'
                                      : 'Save ₹'}
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                            <button
                              type="button"
                              disabled={busyProductId === item.id}
                              onClick={() => handleToggleStock(item.id)}
                              className={`min-h-[38px] px-3 rounded-lg text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                                item.inStock
                                  ? 'border-emerald-700/25 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                  : 'border-amber-600/30 bg-amber-50 text-amber-800 hover:bg-amber-100'
                              }`}
                            >
                              {busyProductId === item.id
                                ? 'Syncing...'
                                : item.inStock
                                ? 'In Stock'
                                : 'Out of Stock'}
                            </button>

                            <button
                              type="button"
                              onClick={() => openEditForm(item)}
                              className="min-h-[38px] px-3 rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-100 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit Packs</span>
                            </button>

                            {deleteConfirmId === item.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteProduct(item.id)}
                                  className="min-h-[38px] px-2.5 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700 cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteConfirmId(null)}
                                  className="min-h-[38px] px-2 rounded-lg border border-stone-200 text-xs text-stone-600 cursor-pointer"
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmId(item.id)}
                                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-stone-200 text-stone-500 hover:text-red-600 hover:border-red-200 hover:bg-red-50 cursor-pointer"
                                aria-label={`Delete ${item.enName}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {filteredProducts.length === 0 && (
                      <div className="p-8 text-center text-sm text-stone-500">
                        No matching products found.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {/* TAB 3: STORE DELIVERY, UPI SETTINGS & ADMIN PIN */}
          {activeTab === 'settings' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              {/* Delivery Pincodes, Delivery Fee & Business UPI Settings */}
              <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
                <div>
                  <h3 className="text-base font-bold text-stone-900">
                    Delivery &amp; Business UPI Settings · డెలివరీ &amp; UPI సెట్టింగ్స్
                  </h3>
                  <p className="text-xs text-stone-600 mt-0.5">
                    Configure serviceable delivery pincodes, Home Delivery charge, and your BharatPe / Business UPI VPA synced live to Cloud Firestore.
                  </p>
                </div>

                <form onSubmit={handleSaveStoreConfig} className="space-y-4">
                  <div>
                    <label
                      htmlFor="settings-pincodes"
                      className="block text-xs font-semibold text-stone-700 mb-1"
                    >
                      Allowed Delivery Pincodes (comma-separated) *
                    </label>
                    <input
                      id="settings-pincodes"
                      type="text"
                      required
                      value={pincodesInput}
                      onChange={(e) => {
                        setPincodesInput(e.target.value);
                        setConfigStatus(null);
                      }}
                      placeholder="518122, 518123"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-stone-50 border border-stone-200 text-sm font-semibold tabular-nums focus:outline-none focus:bg-white focus:border-[#15803D]"
                    />
                    <p className="text-[11px] text-stone-500 mt-1">
                      Customers outside these 6-digit pincodes will be guided to choose Store Pickup.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="settings-delivery-fee"
                      className="block text-xs font-semibold text-stone-700 mb-1"
                    >
                      Home Delivery Fee (₹) *
                    </label>
                    <input
                      id="settings-delivery-fee"
                      type="number"
                      min="0"
                      max="1000"
                      step="1"
                      required
                      value={deliveryFeeInput}
                      onChange={(e) => {
                        setDeliveryFeeInput(e.target.value);
                        setConfigStatus(null);
                      }}
                      placeholder="30"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-stone-50 border border-stone-200 text-sm font-bold tabular-nums focus:outline-none focus:bg-white focus:border-[#15803D]"
                    />
                  </div>

                  <div className="border-t border-stone-100 pt-3 space-y-3.5">
                    <div>
                      <label
                        htmlFor="settings-upi-id"
                        className="block text-xs font-semibold text-stone-700 mb-1"
                      >
                        Business / Merchant UPI ID (BharatPe VPA) *
                      </label>
                      <input
                        id="settings-upi-id"
                        type="text"
                        required
                        value={merchantUpiInput}
                        onChange={(e) => {
                          setMerchantUpiInput(e.target.value);
                          setConfigStatus(null);
                        }}
                        placeholder="BHARATPE.90061640212@fbpe"
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-stone-50 border border-stone-200 text-sm font-semibold focus:outline-none focus:bg-white focus:border-[#15803D]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="settings-merchant-name"
                        className="block text-xs font-semibold text-stone-700 mb-1"
                      >
                        Merchant Name (shown in UPI apps) *
                      </label>
                      <input
                        id="settings-merchant-name"
                        type="text"
                        required
                        value={merchantNameInput}
                        onChange={(e) => {
                          setMerchantNameInput(e.target.value);
                          setConfigStatus(null);
                        }}
                        placeholder="Sri Thallam Krishnaiah Kirana Store"
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-stone-50 border border-stone-200 text-sm focus:outline-none focus:bg-white focus:border-[#15803D]"
                      />
                    </div>
                  </div>

                  {configStatus && (
                    <p
                      role="status"
                      className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold border ${
                        configStatus.type === 'success'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-red-50 border-red-200 text-red-700'
                      }`}
                    >
                      {configStatus.text}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={isSaving}
                    className="w-full min-h-[46px] rounded-xl bg-[#15803D] text-white text-sm font-bold hover:bg-[#166534] disabled:bg-stone-300 disabled:text-stone-500 cursor-pointer"
                  >
                    {isSaving ? 'Saving Settings...' : 'Save Delivery & UPI Settings'}
                  </button>
                </form>
              </div>

              {/* Change Admin PIN */}
              <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
                <div>
                  <h3 className="text-base font-bold text-stone-900">
                    Change Admin PIN · అడ్మిన్ పిన్ మార్చండి
                  </h3>
                  <p className="text-xs text-stone-600 mt-0.5">
                    Update your 4-digit store admin PIN. Syncs live via Firebase Firestore across all devices.
                  </p>
                </div>

                <form onSubmit={handleChangePin} className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="settings-current-pin"
                      className="block text-xs font-semibold text-stone-700 mb-1"
                    >
                      Current 4-Digit PIN
                    </label>
                    <input
                      id="settings-current-pin"
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      required
                      value={currentPin}
                      onChange={(e) => {
                        setCurrentPin(
                          e.target.value.replace(/\D/g, '').slice(0, 4)
                        );
                        setPinStatus(null);
                      }}
                      placeholder="••••"
                      className="w-full min-h-[46px] px-3.5 tracking-[0.4em] text-lg font-bold rounded-xl bg-stone-50 border border-stone-200 focus:outline-none focus:bg-white focus:border-[#15803D] tabular-nums"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="settings-new-pin"
                      className="block text-xs font-semibold text-stone-700 mb-1"
                    >
                      New 4-Digit PIN
                    </label>
                    <input
                      id="settings-new-pin"
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      required
                      value={newPin}
                      onChange={(e) => {
                        setNewPin(
                          e.target.value.replace(/\D/g, '').slice(0, 4)
                        );
                        setPinStatus(null);
                      }}
                      placeholder="••••"
                      className="w-full min-h-[46px] px-3.5 tracking-[0.4em] text-lg font-bold rounded-xl bg-stone-50 border border-stone-200 focus:outline-none focus:bg-white focus:border-[#15803D] tabular-nums"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="settings-confirm-pin"
                      className="block text-xs font-semibold text-stone-700 mb-1"
                    >
                      Confirm New 4-Digit PIN
                    </label>
                    <input
                      id="settings-confirm-pin"
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      required
                      value={confirmPin}
                      onChange={(e) => {
                        setConfirmPin(
                          e.target.value.replace(/\D/g, '').slice(0, 4)
                        );
                        setPinStatus(null);
                      }}
                      placeholder="••••"
                      className="w-full min-h-[46px] px-3.5 tracking-[0.4em] text-lg font-bold rounded-xl bg-stone-50 border border-stone-200 focus:outline-none focus:bg-white focus:border-[#15803D] tabular-nums"
                    />
                  </div>

                  {pinStatus && (
                    <p
                      role="status"
                      className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold border ${
                        pinStatus.type === 'success'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-red-50 border-red-200 text-red-700'
                      }`}
                    >
                      {pinStatus.text}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={isSaving}
                    className="w-full min-h-[46px] rounded-xl bg-stone-900 text-white text-sm font-bold hover:bg-stone-800 disabled:bg-stone-300 disabled:text-stone-500 cursor-pointer"
                  >
                    {isSaving ? 'Updating PIN...' : 'Update Admin PIN'}
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* TAB 4: JSON BACKUP & RESTORE */}
          {activeTab === 'backup' && (
            <div className="max-w-xl space-y-4">
              <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
                <h3 className="text-base font-bold text-stone-900">
                  Export Catalog Backup (JSON)
                </h3>
                <p className="text-xs text-stone-600 leading-relaxed">
                  Download your entire store catalog ({products.length} items, including pack sizes, MRPs, selling prices, variant stock, and uploaded photos) as a JSON backup file.
                </p>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="min-h-[44px] px-4 rounded-xl bg-[#15803D] text-white text-sm font-bold hover:bg-[#166534] inline-flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Export Catalog JSON</span>
                </button>
              </div>

              <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
                <h3 className="text-base font-bold text-stone-900">
                  Import Catalog Backup (JSON)
                </h3>
                <p className="text-xs text-stone-600 leading-relaxed">
                  Restore a previously exported <code>.json</code> catalog file directly into Cloud Firestore.
                </p>
                <input
                  ref={importInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportJson}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => importInputRef.current?.click()}
                  className="min-h-[44px] px-4 rounded-xl border border-stone-300 bg-white text-stone-800 text-sm font-bold hover:bg-stone-50 disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>Choose JSON Backup File</span>
                </button>
              </div>

              <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
                <h3 className="text-base font-bold text-stone-900">
                  Reset to Default Catalog (with MRP &amp; Bulk Discounts)
                </h3>
                <p className="text-xs text-stone-600 leading-relaxed">
                  Restore all 26 pre-loaded Indian grocery items with default pack sizes, MRP strikethroughs, and bulk pack discounts synced to Cloud Firestore.
                </p>
                {resetConfirm ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={async () => {
                        setIsSaving(true);
                        try {
                          await onResetDefaultCatalog();
                          setResetConfirm(false);
                          showStatus(
                            'success',
                            'Catalog restored & synced to default 26 items with MRP & bulk discounts.'
                          );
                        } catch {
                          showStatus(
                            'error',
                            'Could not reset catalog in Firestore.'
                          );
                        } finally {
                          setIsSaving(false);
                        }
                      }}
                      className="min-h-[42px] px-4 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                    >
                      {isSaving ? 'Resetting...' : 'Yes, Reset Catalog'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setResetConfirm(false)}
                      className="min-h-[42px] px-4 rounded-xl border border-stone-300 text-xs font-semibold text-stone-700 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setResetConfirm(true)}
                    className="min-h-[42px] px-4 rounded-xl border border-red-200 text-red-700 bg-red-50/50 hover:bg-red-50 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Reset Default Catalog</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

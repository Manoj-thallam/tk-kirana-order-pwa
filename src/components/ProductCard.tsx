import React, {useEffect, useMemo, useState} from 'react';
import {Minus, Plus} from 'lucide-react';
import {CartItem, Product, WeightOption} from '../types/store';
import {
  formatINR,
  hasAnyAvailableVariant,
  isVariantInStock,
  resolvePackPricing,
} from '../utils/storage';
import {ProductImage} from './ProductImage';

interface ProductCardProps {
  product: Product;
  cartItems: CartItem[];
  onAddToCart: (
    product: Product,
    optionLabel: string,
    unitPrice: number,
    mrp?: number
  ) => void;
  onUpdateQty: (cartKey: string, delta: number) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  cartItems,
  onAddToCart,
  onUpdateQty,
}) => {
  const options = useMemo<WeightOption[]>(() => {
    if (product.weightOptions && product.weightOptions.length > 0) {
      return product.weightOptions;
    }
    return [
      {
        label: product.unitLabel || '1 Pack',
        multiplier: 1,
        sellingPrice: product.basePrice,
        mrp: product.mrp,
        inStock: product.inStock,
      },
    ];
  }, [product]);

  const anyAvailable = useMemo(() => hasAnyAvailableVariant(product), [product]);

  // Prefer an in-stock "1 Kg" / multiplier 1 pack, else first in-stock pack, else index 0
  const preferredIdx = useMemo(() => {
    const kgAvailableIdx = options.findIndex(
      (o) =>
        isVariantInStock(product, o) &&
        (o.label.toLowerCase() === '1 kg' || o.multiplier === 1)
    );
    if (kgAvailableIdx >= 0) return kgAvailableIdx;

    const firstAvailableIdx = options.findIndex((o) =>
      isVariantInStock(product, o)
    );
    if (firstAvailableIdx >= 0) return firstAvailableIdx;

    return 0;
  }, [options, product]);

  const [selectedIdx, setSelectedIdx] = useState(preferredIdx);

  // If the currently selected pack goes Out of Stock live via Firestore, auto-select an available pack
  useEffect(() => {
    const current = options[selectedIdx];
    if (!current || (!isVariantInStock(product, current) && anyAvailable)) {
      setSelectedIdx(preferredIdx);
    }
  }, [options, selectedIdx, product, anyAvailable, preferredIdx]);

  const safeIdx = selectedIdx < options.length ? selectedIdx : 0;
  const activeOption = options[safeIdx];
  const activeAvailable = isVariantInStock(product, activeOption);

  const {sellingPrice, mrp, savings, effectiveUnitRateText} = useMemo(
    () => resolvePackPricing(product, activeOption),
    [product, activeOption]
  );

  const cartKey = `${product.id}__${activeOption.label}`;
  const currentCartItem = cartItems.find((item) => item.key === cartKey);
  const quantityInCart = currentCartItem?.quantity ?? 0;

  return (
    <article
      className={`group flex flex-col rounded-2xl bg-white border border-stone-200/90 overflow-hidden transition-all duration-150 ${
        anyAvailable
          ? 'hover:border-emerald-700/35 hover:shadow-md hover:-translate-y-0.5'
          : 'opacity-80'
      }`}
    >
      {/* Square Product Photo */}
      <div className="relative">
        <ProductImage
          src={product.image}
          alt={`${product.teName} (${product.enName})`}
          outOfStock={!anyAvailable}
        />
        {!anyAvailable && (
          <div className="absolute inset-x-0 bottom-0 bg-stone-900/85 text-white text-center py-1.5 text-xs font-semibold tracking-wide">
            Out of Stock · స్టాక్ లేదు
          </div>
        )}
      </div>

      {/* Product Info */}
      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <div className="min-h-[44px]">
          <h3 className="text-[15px] sm:text-base font-bold text-stone-900 leading-snug line-clamp-2">
            {product.teName}
          </h3>
          <p className="text-xs sm:text-[13px] font-medium text-stone-600 mt-0.5 line-clamp-1">
            {product.enName}
          </p>
        </div>

        {/* Selectable Pack Size / Weight Buttons with per-variant Out of Stock state */}
        <div className="mt-2.5">
          {options.length > 1 ? (
            <div
              className="flex flex-wrap gap-1.5"
              role="radiogroup"
              aria-label={`Select pack size for ${product.enName}`}
            >
              {options.map((opt, idx) => {
                const variantAvailable = isVariantInStock(product, opt);
                const isSelected = idx === safeIdx && variantAvailable;
                return (
                  <button
                    key={`${opt.label}-${idx}`}
                    type="button"
                    disabled={!variantAvailable}
                    onClick={() => {
                      if (variantAvailable) setSelectedIdx(idx);
                    }}
                    aria-checked={isSelected}
                    aria-label={
                      variantAvailable
                        ? opt.label
                        : `${opt.label} Out of Stock`
                    }
                    role="radio"
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
                      !variantAvailable
                        ? 'bg-stone-100 text-stone-400 border border-dashed border-stone-200 cursor-not-allowed'
                        : isSelected
                        ? 'bg-emerald-50 text-[#15803D] border border-[#15803D] cursor-pointer'
                        : 'bg-stone-100 text-stone-700 border border-transparent hover:bg-stone-200/80 cursor-pointer'
                    }`}
                  >
                    <span className={!variantAvailable ? 'line-through' : ''}>
                      {opt.label}
                    </span>
                    {!variantAvailable && (
                      <span className="text-[10px] font-medium text-stone-400">
                        Out of Stock
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-xs font-medium text-stone-500 min-h-[26px] flex items-center gap-1.5">
              <span>Pack: {activeOption.label}</span>
              {!activeAvailable && (
                <span className="text-[11px] font-semibold text-stone-400">
                  · Out of Stock
                </span>
              )}
            </p>
          )}
        </div>

        {/* Savings & Bulk Rate Highlight Line */}
        {activeAvailable && (savings > 0 || effectiveUnitRateText) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            {savings > 0 && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 text-[#15803D] text-[11px] font-bold tabular-nums whitespace-nowrap">
                Save {formatINR(savings)} · {formatINR(savings)} ఆదా
              </span>
            )}
            {effectiveUnitRateText && (
              <span className="text-[11px] font-semibold text-stone-600 tabular-nums whitespace-nowrap">
                {effectiveUnitRateText}
              </span>
            )}
          </div>
        )}

        {/* Price & Action Footer */}
        <div className="mt-auto pt-3 flex items-end justify-between gap-2 border-t border-stone-100">
          <div className="flex flex-col min-w-0">
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span
                className={`text-lg font-extrabold tabular-nums leading-none ${
                  activeAvailable ? 'text-stone-900' : 'text-stone-400'
                }`}
              >
                {formatINR(sellingPrice)}
              </span>
              {mrp && mrp > sellingPrice && (
                <span
                  className="text-xs sm:text-[13px] font-semibold text-stone-400 line-through tabular-nums leading-none"
                  aria-label={`MRP ${formatINR(mrp)}`}
                >
                  {formatINR(mrp)}
                </span>
              )}
            </div>
            <span className="text-[11px] font-medium text-stone-500 mt-1 truncate">
              {activeOption.label}
            </span>
          </div>

          {!activeAvailable ? (
            <span className="text-xs font-semibold text-stone-400 whitespace-nowrap">
              Out of Stock
            </span>
          ) : quantityInCart === 0 ? (
            <button
              type="button"
              onClick={() =>
                onAddToCart(product, activeOption.label, sellingPrice, mrp)
              }
              className="min-h-[44px] min-w-[82px] px-3.5 rounded-xl bg-[#15803D] text-white text-sm font-bold hover:bg-[#166534] active:scale-[0.97] transition-all inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" strokeWidth={2.5} />
              <span>Add</span>
            </button>
          ) : (
            <div className="inline-flex items-center rounded-xl bg-[#15803D] text-white overflow-hidden shadow-xs shrink-0">
              <button
                type="button"
                onClick={() => onUpdateQty(cartKey, -1)}
                className="min-h-[44px] min-w-[38px] flex items-center justify-center hover:bg-[#166534] active:bg-emerald-900 transition-colors cursor-pointer"
                aria-label={`Decrease quantity of ${product.enName}`}
              >
                <Minus className="w-4 h-4" strokeWidth={2.5} />
              </button>
              <span className="min-w-[24px] text-center text-sm font-bold tabular-nums select-none">
                {quantityInCart}
              </span>
              <button
                type="button"
                onClick={() => onUpdateQty(cartKey, 1)}
                className="min-h-[44px] min-w-[38px] flex items-center justify-center hover:bg-[#166534] active:bg-emerald-900 transition-colors cursor-pointer"
                aria-label={`Increase quantity of ${product.enName}`}
              >
                <Plus className="w-4 h-4" strokeWidth={2.5} />
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
};

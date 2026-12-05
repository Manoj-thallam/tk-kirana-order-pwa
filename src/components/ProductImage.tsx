import React, {useEffect, useState} from 'react';
import {ShoppingBasket} from 'lucide-react';

interface ProductImageProps {
  src: string;
  alt: string;
  outOfStock?: boolean;
  className?: string;
}

export const ProductImage: React.FC<ProductImageProps> = ({
  src,
  alt,
  outOfStock = false,
  className = '',
}) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  if (!src || hasError) {
    return (
      <div
        className={`relative aspect-square w-full overflow-hidden bg-gradient-to-br from-stone-100 to-emerald-50/60 flex flex-col items-center justify-center p-4 text-center ${className}`}
        aria-label={alt}
      >
        <div className="w-12 h-12 rounded-2xl bg-white/90 border border-stone-200/80 flex items-center justify-center text-emerald-700 mb-2">
          <ShoppingBasket className="w-6 h-6" strokeWidth={1.75} />
        </div>
        <span className="text-xs font-medium text-stone-600 line-clamp-2 max-w-[140px]">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`relative aspect-square w-full overflow-hidden bg-[#F5F3EE] ${className}`}
    >
      <img
        src={src}
        alt={alt}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setHasError(true)}
        className={`h-full w-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.03] ${
          outOfStock ? 'grayscale opacity-55' : ''
        }`}
      />
    </div>
  );
};

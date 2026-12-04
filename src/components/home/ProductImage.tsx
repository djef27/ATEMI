import Image from 'next/image';
import { GENERIC_PRODUCT_IMAGE } from '@/lib/category-imagery';

interface ProductImageProps {
  src: string | null;
  alt: string;
  sizes?: string;
  className?: string;
}

const DEFAULT_SIZES = '(max-width: 639px) 260px, (max-width: 1023px) 50vw, 25vw';

export default function ProductImage({ src, alt, sizes = DEFAULT_SIZES, className = '' }: ProductImageProps) {
  const resolvedSrc = src || GENERIC_PRODUCT_IMAGE;

  return (
    <Image
      src={resolvedSrc}
      alt={alt}
      fill
      unoptimized={resolvedSrc.toLowerCase().endsWith('.svg')}
      sizes={sizes}
      className={`object-cover ${className}`}
    />
  );
}
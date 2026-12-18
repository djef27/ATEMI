import Image from 'next/image';
import Link from 'next/link';
import { getCategoryImage } from '@/lib/category-imagery';

interface CategoryCardProps {
  name: string;
  slug: string;
  imageUrl: string | null;
}

export default function CategoryCard({ name, slug, imageUrl }: CategoryCardProps) {
  const finalImage = imageUrl || getCategoryImage(slug);

  return (
    <Link href={`/products?category=${slug}`} className="group block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-charcoal focus-visible:ring-offset-2">
      <div className="relative aspect-[3/4] overflow-hidden rounded-[1.25rem] bg-atemi-sand shadow-atemi-card transition-transform duration-300 motion-reduce:transition-none group-hover:-translate-y-1 group-hover:shadow-atemi-card">
        <Image
          src={finalImage}
          alt={name}
          fill
          unoptimized={finalImage.toLowerCase().endsWith('.svg')}
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
          className="object-cover transition-transform duration-700 ease-out group-hover:scale-105 motion-reduce:transition-none"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-atemi-charcoal/75 via-atemi-charcoal/5 to-transparent" />
        <div className="absolute bottom-0 left-0 right-0 p-4 sm:p-6">
          <span className="font-atemiSerif text-xl font-medium text-white sm:text-2xl transition-colors group-hover:text-atemi-terracotta-text">{name}</span>
        </div>
      </div>
    </Link>
  );
}
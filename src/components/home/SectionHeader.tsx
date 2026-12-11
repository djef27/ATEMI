interface SectionHeaderProps {
  tagline: string;
  title: string;
  description?: string;
  align?: 'left' | 'center';
  light?: boolean;
}

export default function SectionHeader({ tagline, title, description, align = 'left', light = false }: SectionHeaderProps) {
  return (
    <div className={`mb-8 sm:mb-12 ${align === 'center' ? 'text-center' : ''}`}>
      <p className={`mb-3 text-[10px] font-semibold uppercase tracking-[0.28em] ${light ? 'text-atemi-terracotta' : 'text-atemi-terracotta-text'}`}>
        {tagline}
      </p>
      <h2 className={`font-atemiSerif text-3xl font-medium leading-tight tracking-tight sm:text-4xl ${light ? 'text-atemi-ivory' : 'text-atemi-charcoal'}`}>
        {title}
      </h2>
      {description && (
        <p className={`mt-3 max-w-2xl text-sm leading-relaxed sm:text-base ${align === 'center' ? 'mx-auto' : ''} ${light ? 'text-atemi-ivory/75' : 'text-atemi-muted'}`}>
          {description}
        </p>
      )}
    </div>
  );
}

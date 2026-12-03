import Image from 'next/image';
import Link from 'next/link';
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from 'react';
import { formatPrice } from '@/lib/utils';

type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger';

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    'bg-atemi-forest text-white hover:brightness-90 focus-visible:ring-atemi-forest',
  secondary:
    'border border-atemi-forest text-atemi-forest hover:bg-atemi-sand focus-visible:ring-atemi-forest',
  quiet:
    'text-atemi-forest hover:bg-atemi-sand focus-visible:ring-atemi-forest',
  danger:
    'bg-red-700 text-white hover:bg-red-800 focus-visible:ring-red-700',
};

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'size'> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  const sizeClasses = {
    sm: 'min-h-10 px-3 text-sm',
    md: 'min-h-11 px-4 text-sm',
    lg: 'min-h-12 px-6 text-base',
  };

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-atemi-md font-atemiBody font-semibold transition-colors duration-atemi-fast motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-atemi-ivory disabled:cursor-not-allowed disabled:opacity-50 ${sizeClasses[size]} ${buttonVariants[variant]} ${className}`}
      {...props}
    />
  );
}

interface FieldFeedbackProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
}

function FieldFeedback({ id, label, hint, error }: FieldFeedbackProps) {
  return (
    <>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-atemi-charcoal">
        {label}
      </label>
      {hint && !error && (
        <p id={`${id}-hint`} className="mb-1.5 text-sm text-atemi-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mb-1.5 text-sm font-medium text-red-800">
          {error}
        </p>
      )}
    </>
  );
}

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  hint?: string;
  error?: string;
}

export function TextField({
  id,
  label,
  hint,
  error,
  className = '',
  ...props
}: TextFieldProps) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <div>
      <FieldFeedback id={id} label={label} hint={hint} error={error} />
      <input
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={`min-h-11 w-full rounded-atemi-md border border-atemi-sand bg-white px-3 py-2.5 font-atemiBody text-base text-atemi-charcoal placeholder:text-atemi-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest disabled:cursor-not-allowed disabled:bg-atemi-sand ${className}`}
        {...props}
      />
    </div>
  );
}

export interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}

export function SelectField({
  id,
  label,
  hint,
  error,
  className = '',
  children,
  ...props
}: SelectFieldProps) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <div>
      <FieldFeedback id={id} label={label} hint={hint} error={error} />
      <select
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={`min-h-11 w-full rounded-atemi-md border border-atemi-sand bg-white px-3 py-2.5 font-atemiBody text-base text-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest disabled:cursor-not-allowed disabled:bg-atemi-sand ${className}`}
        {...props}
      >
        {children}
      </select>
    </div>
  );
}

export interface CheckboxFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  id: string;
  label: string;
  hint?: string;
  error?: string;
}

export function CheckboxField({
  id,
  label,
  hint,
  error,
  className = '',
  ...props
}: CheckboxFieldProps) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <div>
      <div className="flex items-start gap-3">
        <input
          id={id}
          type="checkbox"
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={`mt-0.5 size-5 rounded border-atemi-sand text-atemi-forest focus-visible:ring-2 focus-visible:ring-atemi-forest ${className}`}
          {...props}
        />
        <label htmlFor={id} className="text-sm font-medium text-atemi-charcoal">
          {label}
        </label>
      </div>
      {(hint || error) && (
        <p id={describedBy} className={`ml-8 mt-1 text-sm ${error ? 'text-red-800' : 'text-atemi-muted'}`}>
          {error || hint}
        </p>
      )}
    </div>
  );
}

export type BadgeVariant = 'neutral' | 'sale' | 'new' | 'inStock' | 'outOfStock';

const badgeVariants: Record<BadgeVariant, string> = {
  neutral: 'bg-atemi-sand text-atemi-charcoal',
  sale: 'bg-atemi-terracotta text-atemi-charcoal',
  new: 'bg-atemi-forest text-white',
  inStock: 'bg-atemi-status-success-surface text-atemi-status-success',
  outOfStock: 'bg-atemi-status-error-surface text-atemi-status-error',
};

export function Badge({
  variant = 'neutral',
  className = '',
  children,
}: {
  variant?: BadgeVariant;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span className={`inline-flex items-center rounded-atemi-pill px-2.5 py-1 text-xs font-semibold ${badgeVariants[variant]} ${className}`}>
      {children}
    </span>
  );
}

export function Price({
  amount,
  compareAt,
  className = '',
}: {
  amount: number;
  compareAt?: number | null;
  className?: string;
}) {
  const hasValidComparison = typeof compareAt === 'number' && compareAt > amount;

  return (
    <div className={`flex flex-wrap items-baseline gap-2 ${className}`}>
      <span className="font-atemiBody text-lg font-bold text-atemi-charcoal">
        {formatPrice(amount)}
      </span>
      {hasValidComparison && (
        <>
          <del className="text-sm text-atemi-muted">{formatPrice(compareAt)}</del>
          <span className="sr-only">Prix réduit</span>
        </>
      )}
    </div>
  );
}

export function QuantityStepper({
  value,
  min = 1,
  max,
  onChange,
  label = 'Quantité',
}: {
  value: number;
  min?: number;
  max: number;
  onChange: (value: number) => void;
  label?: string;
}) {
  const upperBound = Math.max(min, max);
  const safeValue = Math.min(upperBound, Math.max(min, value));

  return (
    <div className="inline-flex min-h-11 items-center rounded-atemi-md border border-atemi-sand" role="group" aria-label={label}>
      <Button
        variant="quiet"
        size="sm"
        className="h-10 min-h-10 w-10 px-0"
        disabled={safeValue <= min}
        aria-label="Diminuer la quantité"
        onClick={() => onChange(Math.max(min, safeValue - 1))}
      >
        <span aria-hidden="true">−</span>
      </Button>
      <output className="min-w-10 text-center font-atemiBody text-sm font-semibold text-atemi-charcoal" aria-live="polite">
        {safeValue}
      </output>
      <Button
        variant="quiet"
        size="sm"
        className="h-10 min-h-10 w-10 px-0"
        disabled={safeValue >= upperBound}
        aria-label="Augmenter la quantité"
        onClick={() => onChange(Math.min(upperBound, safeValue + 1))}
      >
        <span aria-hidden="true">+</span>
      </Button>
    </div>
  );
}

export function Rating({
  value,
  count,
}: {
  value: number | null | undefined;
  count: number | null | undefined;
}) {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    typeof count !== 'number' ||
    !Number.isInteger(count) ||
    count <= 0
  ) {
    return null;
  }

  const safeValue = Math.min(5, Math.max(0, value));
  const formattedValue = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(safeValue);

  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-atemi-charcoal" aria-label={`${formattedValue} sur 5, ${count} avis`}>
      <span aria-hidden="true" className="text-amber-700">★</span>
      <span>{formattedValue} / 5</span>
      <span className="text-atemi-muted">({count})</span>
    </span>
  );
}

export function ProductCard({
  href,
  name,
  imageUrl,
  price,
  compareAt,
  category,
  vendor,
  available = true,
}: {
  href: string;
  name: string;
  imageUrl: string | null;
  price: number;
  compareAt?: number | null;
  category?: string | null;
  vendor?: string | null;
  available?: boolean;
}) {
  return (
    <article className="group overflow-hidden rounded-atemi-lg border border-atemi-sand bg-white shadow-atemi-card transition-shadow duration-atemi-base hover:shadow-atemi-overlay motion-reduce:transition-none">
      <Link href={href} className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-atemi-forest">
        <div className="relative aspect-[4/5] overflow-hidden bg-atemi-sand">
          {imageUrl ? (
            <Image
              src={imageUrl}
              alt={name}
              fill
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              className="object-cover transition-transform duration-atemi-base group-hover:scale-[1.02] motion-reduce:transition-none"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center px-4 text-center text-sm text-atemi-muted" role="img" aria-label={`Image indisponible pour ${name}`}>
              Image indisponible
            </div>
          )}
          {!available && (
            <Badge variant="outOfStock" className="absolute left-3 top-3">
              Indisponible
            </Badge>
          )}
        </div>
        <div className="space-y-1.5 p-3 sm:p-4">
          {(category || vendor) && (
            <p className="text-xs text-atemi-muted">
              {[category, vendor].filter(Boolean).join(' · ')}
            </p>
          )}
          <h3 className="line-clamp-2 font-atemiDisplay text-sm font-semibold text-atemi-charcoal sm:text-base">
            {name}
          </h3>
          <Price amount={price} compareAt={compareAt} />
        </div>
      </Link>
    </article>
  );
}

export function AccordionItem({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <details className="group border-b border-atemi-sand py-3">
      <summary className="cursor-pointer list-none rounded-sm font-atemiBody font-semibold text-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest [&::-webkit-details-marker]:hidden">
        {title}
      </summary>
      <div className="pt-3 text-sm leading-6 text-atemi-muted">{children}</div>
    </details>
  );
}

type BannerVariant = 'info' | 'success' | 'warning' | 'error';

const bannerVariants: Record<BannerVariant, string> = {
  info: 'border-atemi-status-info bg-atemi-status-info-surface text-atemi-status-info',
  success: 'border-atemi-status-success bg-atemi-status-success-surface text-atemi-status-success',
  warning: 'border-atemi-status-warning bg-atemi-status-warning-surface text-atemi-status-warning',
  error: 'border-atemi-status-error bg-atemi-status-error-surface text-atemi-status-error',
};

export function Banner({
  variant = 'info',
  title,
  children,
}: {
  variant?: BannerVariant;
  title?: string;
  children: ReactNode;
}) {
  return (
    <div role={variant === 'error' ? 'alert' : 'status'} className={`rounded-atemi-md border px-4 py-3 text-sm ${bannerVariants[variant]}`}>
      {title && <p className="mb-1 font-semibold">{title}</p>}
      <div>{children}</div>
    </div>
  );
}

export function Skeleton({
  className = '',
  label = 'Chargement',
}: {
  className?: string;
  label?: string;
}) {
  return (
    <div
      className={`animate-pulse rounded-atemi-md bg-atemi-sand motion-reduce:animate-none ${className}`}
      role="status"
      aria-label={label}
    />
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-atemi-lg border border-atemi-sand bg-white px-6 py-10 text-center">
      <h2 className="font-atemiDisplay text-lg font-semibold text-atemi-charcoal">{title}</h2>
      <p className="mx-auto mt-2 max-w-prose text-sm leading-6 text-atemi-muted">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'Une erreur est survenue',
  description,
  action,
}: {
  title?: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div role="alert" className="rounded-atemi-lg border border-red-300 bg-red-50 px-6 py-5 text-red-950">
      <h2 className="font-atemiDisplay font-semibold">{title}</h2>
      <p className="mt-1 text-sm leading-6">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function TrustBar({
  items,
}: {
  items: Array<{ label: string; detail: string }>;
}) {
  if (items.length === 0) return null;

  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((item) => (
        <li key={item.label} className="rounded-atemi-md border border-atemi-sand bg-white p-4">
          <p className="font-atemiBody text-sm font-semibold text-atemi-charcoal">{item.label}</p>
          <p className="mt-1 text-sm leading-5 text-atemi-muted">{item.detail}</p>
        </li>
      ))}
    </ul>
  );
}

export function Section({
  id,
  title,
  description,
  children,
  className = '',
}: {
  id?: string;
  title?: string;
  description?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section id={id} className={`py-8 sm:py-12 ${className}`}>
      <Container>
        {(title || description) && (
          <header className="mb-6">
            {title && <h2 className="font-atemiDisplay text-2xl font-semibold text-atemi-charcoal">{title}</h2>}
            {description && <p className="mt-2 max-w-2xl text-sm leading-6 text-atemi-muted">{description}</p>}
          </header>
        )}
        {children}
      </Container>
    </section>
  );
}

export function Container({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 ${className}`}>{children}</div>;
}

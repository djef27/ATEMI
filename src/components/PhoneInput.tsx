'use client';

import { useState, useMemo, useEffect, useCallback } from 'react';
import { ChevronDown, Search, Flag, Globe } from 'lucide-react';

export interface PhoneCountry {
  code: string;           // ISO 3166-1 alpha-2 (e.g., 'BJ')
  name: string;           // Display name (e.g., 'Bénin')
  callingCode: string;    // International calling code without + (e.g., '229')
  flag: string;           // Emoji flag
  mask?: string;          // Optional input mask pattern
  internationalName?: string;
}

export interface PhoneInputProps {
  /** Field label */
  label?: string;
  /** Current phone value (without country code) */
  value: string;
  /** Callback when phone value changes */
  onChange: (phone: string, country: PhoneCountry) => void;
  /** Current selected country code (ISO alpha-2) */
  country?: string;
  /** Callback when country changes */
  onCountryChange?: (country: PhoneCountry) => void;
  /** Input placeholder */
  placeholder?: string;
  /** Whether the field is required */
  required?: boolean;
  /** Explanatory text shown below the input */
  helperText?: string;
  /** Disabled state */
  disabled?: boolean;
  /** Error message to display */
  error?: string;
  /** Additional CSS classes */
  className?: string;
  /** Input name attribute */
  name?: string;
  /** Input id attribute */
  id?: string;
  /** Auto-complete attribute */
  autoComplete?: string;
  /** Whether to show country selector dropdown */
  showCountrySelector?: boolean;
  /** Custom countries list (defaults to African countries) */
  countries?: PhoneCountry[];
}

// Default African countries with calling codes
export const AFRICAN_COUNTRIES: PhoneCountry[] = [
  { code: 'BJ', name: 'Bénin', callingCode: '229', flag: '🇧🇯', mask: '## ## ## ##' },
  { code: 'CI', name: "Côte d'Ivoire", callingCode: '225', flag: '🇨🇮', mask: '## ## ## ##' },
  { code: 'TG', name: 'Togo', callingCode: '228', flag: '🇹🇬', mask: '## ## ## ##' },
  { code: 'SN', name: 'Sénégal', callingCode: '221', flag: '🇸🇳', mask: '## ## ## ##' },
  { code: 'GH', name: 'Ghana', callingCode: '233', flag: '🇬🇭', mask: '## ## ## ##' },
  { code: 'NG', name: 'Nigeria', callingCode: '234', flag: '🇳🇬', mask: '## ### ####' },
];

// Helper to find country by code
export function getCountryByCode(code: string, countries: PhoneCountry[] = AFRICAN_COUNTRIES): PhoneCountry | undefined {
  return countries.find((c) => c.code.toUpperCase() === code.toUpperCase());
}

// Helper to format phone number for display
export function formatPhoneForDisplay(phone: string, country: PhoneCountry): string {
  const digits = phone.replace(/\D/g, '');
  if (!country.mask) return digits;
  
  let formatted = '';
  let digitIndex = 0;
  
  for (const char of country.mask) {
    if (char === '#') {
      if (digitIndex < digits.length) {
        formatted += digits[digitIndex];
        digitIndex++;
      } else {
        break;
      }
    } else {
      formatted += char;
    }
  }
  
  // Append remaining digits if any
  if (digitIndex < digits.length) {
    formatted += ' ' + digits.slice(digitIndex);
  }
  
  return formatted;
}

// Helper to parse phone number (extract digits only)
export function parsePhoneNumber(phone: string): string {
  return phone.replace(/\D/g, '');
}

// Helper to get full international format
export function getFullPhoneNumber(phone: string, country: PhoneCountry): string {
  const digits = parsePhoneNumber(phone);
  if (!digits) return '';
  return `+${country.callingCode} ${formatPhoneForDisplay(digits, country)}`;
}

export default function PhoneInput({
  label,
  value,
  onChange,
  country: controlledCountry,
  onCountryChange,
  placeholder,
  required = false,
  helperText,
  disabled = false,
  error,
  className = '',
  name,
  id,
  autoComplete = 'tel',
  showCountrySelector = true,
  countries = AFRICAN_COUNTRIES,
}: PhoneInputProps) {
  // Internal state for uncontrolled country
  const [internalCountry, setInternalCountry] = useState<PhoneCountry>(
    () => getCountryByCode(controlledCountry || 'BJ', countries) || countries[0]
  );
  
  // Determine active country (controlled or internal)
  const activeCountry = controlledCountry
    ? getCountryByCode(controlledCountry, countries) || internalCountry
    : internalCountry;
  
  // Sync internal state when controlled country changes
  useEffect(() => {
    if (controlledCountry) {
      const found = getCountryByCode(controlledCountry, countries);
      if (found && found.code !== internalCountry.code) {
        setInternalCountry(found);
      }
    }
  }, [controlledCountry, countries, internalCountry]);

  // Handle phone input change - strip non-digits
  const handlePhoneChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const rawValue = e.currentTarget.value.trim();
    const digits = parsePhoneNumber(rawValue);
    const internationalDigits = rawValue.startsWith('+')
      ? digits
      : rawValue.startsWith('00')
        ? digits.slice(2)
        : '';
    const pastedCountry = internationalDigits
      ? countries
        .filter((candidate) => internationalDigits.startsWith(candidate.callingCode))
        .sort((left, right) => right.callingCode.length - left.callingCode.length)[0]
      : undefined;

    if (pastedCountry) {
      const nationalNumber = internationalDigits.slice(pastedCountry.callingCode.length);
      setInternalCountry(pastedCountry);
      onCountryChange?.(pastedCountry);
      onChange(nationalNumber, pastedCountry);
      return;
    }

    onChange(digits, activeCountry);
  }, [activeCountry, countries, onChange, onCountryChange]);

  // Handle country selector
  const [countryDropdownOpen, setCountryDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  
  const filteredCountries = useMemo(() => {
    if (!searchQuery) return countries;
    const query = searchQuery.toLowerCase();
    return countries.filter(
      (c) => c.name.toLowerCase().includes(query) ||
        c.internationalName?.toLowerCase().includes(query) ||
        c.callingCode.includes(query)
    );
  }, [countries, searchQuery]);

  const handleCountrySelect = useCallback((country: PhoneCountry) => {
    setInternalCountry(country);
    onCountryChange?.(country);
    setCountryDropdownOpen(false);
    setSearchQuery('');
  }, [onCountryChange]);

  // Format value for display in input (with spacing)
  const displayValue = formatPhoneForDisplay(value, activeCountry);
  const helperId = `${id || 'phone'}-hint`;
  const errorId = `${id || 'phone'}-error`;
  const describedBy = [
    helperText ? helperId : null,
    error ? errorId : null,
  ].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`w-full ${className}`}>
      {label && (
        <label htmlFor={id} className="mb-1 block text-sm font-medium text-atemi-charcoal">
          {label} {required && <span className="text-rose-500" aria-hidden="true">*</span>}
        </label>
      )}
      
      <div className="relative">
        {/* Country selector button */}
        {showCountrySelector && (
          <div className="absolute bottom-0 left-0 top-0 z-10 flex items-center rounded-l-atemi-md border-r border-atemi-sand bg-atemi-ivory">
            <button
              type="button"
              onClick={() => setCountryDropdownOpen(!countryDropdownOpen)}
              disabled={disabled}
              className="flex min-h-12 items-center gap-1.5 rounded-l-atemi-md px-3 text-sm text-atemi-charcoal transition-colors hover:bg-atemi-sand/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-atemi-charcoal disabled:cursor-not-allowed"
              aria-label="Sélectionner le pays"
              aria-expanded={countryDropdownOpen}
              aria-haspopup="listbox"
              aria-controls={countryDropdownOpen ? `${id || 'phone'}-country-list` : undefined}
              title={`${activeCountry.name} (+${activeCountry.callingCode})`}
            >
              <span className="text-base" aria-hidden="true">{activeCountry.flag}</span>
              <span className="font-semibold">+{activeCountry.callingCode}</span>
              <ChevronDown className={`size-4 text-atemi-muted transition-transform ${countryDropdownOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            
            {/* Country dropdown */}
            {countryDropdownOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setCountryDropdownOpen(false)}
                  aria-hidden="true"
                />
                <div className="absolute left-0 top-full z-50 mt-1 w-64 overflow-hidden rounded-atemi-lg border border-atemi-sand bg-white py-2 shadow-xl">
                  <div className="border-b border-atemi-sand p-2">
                    <label htmlFor={`${id || 'phone'}-country-search`} className="sr-only">Rechercher un pays</label>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-atemi-muted" aria-hidden="true" />
                      <input
                        id={`${id || 'phone'}-country-search`}
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Rechercher…"
                        autoFocus
                        className="w-full rounded-atemi-md border border-atemi-sand bg-atemi-ivory py-2 pl-9 pr-3 text-sm text-atemi-charcoal placeholder:text-atemi-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-charcoal"
                      />
                    </div>
                  </div>
                  <div id={`${id || 'phone'}-country-list`} role="listbox" aria-label="Pays et indicatifs" className="max-h-60 overflow-y-auto">
                    {filteredCountries.map((c) => (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() => handleCountrySelect(c)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm transition-colors ${
                          c.code === activeCountry.code
                            ? 'bg-atemi-sand/60 font-medium text-atemi-charcoal'
                            : 'text-atemi-charcoal hover:bg-atemi-ivory'
                        }`}
                        role="option"
                        aria-selected={c.code === activeCountry.code}
                      >
                        <span aria-hidden="true">{c.flag}</span>
                        <span className="flex-1">{c.name}</span>
                        <span className="font-mono text-atemi-muted">+{c.callingCode}</span>
                      </button>
                    ))}
                    {filteredCountries.length === 0 && (
                      <p role="status" className="px-3 py-4 text-sm text-atemi-muted">Aucun pays correspondant.</p>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
        
        {/* Phone input */}
        <input
          id={id}
          name={name}
          type="tel"
          inputMode="tel"
          autoComplete={autoComplete}
          required={required}
          disabled={disabled}
          value={displayValue}
          onChange={handlePhoneChange}
          onFocus={(e) => {
            const input = e.currentTarget;
            const cursorPosition = displayValue.length;
            setTimeout(() => {
              if (input.isConnected) {
                input.setSelectionRange(cursorPosition, cursorPosition);
              }
            }, 0);
          }}
          placeholder={placeholder || (activeCountry.mask ? activeCountry.mask.replace(/#/g, '0') : '')}
          className={`w-full min-h-12 ${
            showCountrySelector ? 'pl-[7.5rem]' : 'pl-[4.5rem]'
          } rounded-atemi-md border border-atemi-sand bg-white py-3 pr-4 text-atemi-charcoal placeholder:text-atemi-muted
          transition-colors focus-visible:border-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-charcoal
          ${error ? 'border-rose-300 focus-visible:ring-rose-300' : ''}
          ${disabled ? 'cursor-not-allowed bg-atemi-ivory' : ''}`}
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={describedBy}
        />
        
        {/* Country code prefix display when selector is hidden */}
        {!showCountrySelector && (
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-atemi-muted" aria-hidden="true">
            +{activeCountry.callingCode}
          </span>
        )}
      </div>
      
      {error && (
        <p id={errorId} className="mt-1.5 text-sm text-rose-600" role="alert">
          {error}
        </p>
      )}
      {helperText && <p id={helperId} className="mt-1.5 text-xs leading-5 text-atemi-muted">{helperText}</p>}
    </div>
  );
}

// Re-export helpers (already exported above, this line removed to avoid duplicate exports)
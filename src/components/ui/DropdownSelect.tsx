import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export interface DropdownOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface DropdownSelectProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: DropdownOption[];
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  title?: string;
  className?: string;
  menuClassName?: string;
  align?: 'left' | 'right';
  leadingIcon?: React.ReactNode;
}

interface MenuCoords {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
  placement: 'top' | 'bottom';
}

export const DropdownSelect: React.FC<DropdownSelectProps> = ({
  id,
  value,
  onChange,
  options,
  placeholder,
  disabled = false,
  ariaLabel,
  title,
  className = 'w-full px-3.5 py-2 text-sm',
  menuClassName = '',
  align = 'left',
  leadingIcon,
}) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) || null,
    [options, value]
  );

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const margin = 8;
    const gap = 6;

    const measuredH = menuRef.current ? menuRef.current.scrollHeight + 12 : 0;
    const estimatedH = measuredH > 0 ? Math.min(measuredH, 272) : Math.min(options.length * 40 + 16, 272);

    const spaceBelow = viewportH - rect.bottom - margin - gap;
    const spaceAbove = rect.top - margin - gap;
    const openUpward = spaceBelow < Math.min(estimatedH, 200) && spaceAbove > spaceBelow;

    const maxHeight = Math.max(120, Math.min(272, openUpward ? spaceAbove : spaceBelow));
    const minMenuW = Math.min(180, viewportW - margin * 2);
    const width = Math.min(Math.max(rect.width, minMenuW), viewportW - margin * 2);

    let left = align === 'right' ? rect.right - width : rect.left;
    if (left + width > viewportW - margin) {
      left = viewportW - margin - width;
    }
    if (left < margin) {
      left = margin;
    }

    if (openUpward) {
      setCoords({
        bottom: Math.max(margin, viewportH - rect.top + gap),
        left,
        width,
        maxHeight,
        placement: 'top',
      });
    } else {
      setCoords({
        top: Math.max(margin, rect.bottom + gap),
        left,
        width,
        maxHeight,
        placement: 'bottom',
      });
    }
  }, [align, options.length]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition, options.length]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleScroll = (e: Event) => {
      const target = e.target as Node | null;
      if (target && menuRef.current?.contains(target)) {
        return;
      }
      updatePosition();
    };

    const handleResize = () => updatePosition();

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [open, updatePosition]);

  // Scroll active item into view when opening
  useEffect(() => {
    if (!open || !menuRef.current) return;
    const activeEl = menuRef.current.querySelector('[aria-selected="true"]') as HTMLElement | null;
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [open]);

  const handleSelect = (opt: DropdownOption) => {
    if (opt.disabled) return;
    if (opt.value !== value) {
      onChange(opt.value);
    }
    setOpen(false);
  };

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        title={title}
        className={`editorial-input inline-flex items-center justify-between gap-2 text-left select-none cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
          open ? 'border-[#746DF0] dark:border-[#827BF5] bg-white dark:bg-[#161A2E]' : ''
        } ${className}`}
      >
        <span className="flex items-center gap-1.5 min-w-0 flex-1">
          {leadingIcon && <span className="shrink-0 flex items-center">{leadingIcon}</span>}
          <span
            className={`truncate ${
              selectedOption ? '' : 'text-[#7C82A6] dark:text-[#858CB2]'
            }`}
          >
            {selectedOption ? selectedOption.label : placeholder || ''}
          </span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 opacity-70 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open &&
        coords &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label={ariaLabel}
            style={{
              position: 'fixed',
              top: coords.top,
              bottom: coords.bottom,
              left: coords.left,
              width: coords.width,
              maxHeight: coords.maxHeight,
              zIndex: 130,
            }}
            className={`overflow-y-auto overscroll-contain rounded-2xl border border-[#DCE1F7] dark:border-[#293052] bg-white dark:bg-[#161A2E] text-[#14162D] dark:text-[#F0F2FF] shadow-[0_18px_40px_-12px_rgba(82,92,168,0.24)] dark:shadow-[0_20px_44px_-12px_rgba(0,0,0,0.68)] p-1.5 space-y-0.5 ${menuClassName}`}
          >
            {options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={`${opt.value}-${opt.label}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  onClick={() => handleSelect(opt)}
                  className={`w-full min-h-[38px] sm:min-h-[34px] px-3 py-2 rounded-xl text-left text-xs sm:text-[13px] flex items-center justify-between gap-2 transition-colors ${
                    opt.disabled
                      ? 'opacity-45 cursor-not-allowed'
                      : isSelected
                      ? 'bg-[#ECEBFF] dark:bg-[#242454] text-[#4E46C8] dark:text-[#A59FFB] font-semibold cursor-pointer'
                      : 'text-[#14162D] dark:text-[#E2E5F8] hover:bg-[#F3F5FF] dark:hover:bg-[#1D223B] font-medium cursor-pointer'
                  }`}
                >
                  <span className="truncate leading-snug">{opt.label}</span>
                  {isSelected && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </>
  );
};

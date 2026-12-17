"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

export interface CustomSelectOption {
  value: string;
  label: string;
}

interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: CustomSelectOption[];
  placeholder?: string;
  className?: string;
  id?: string;
  maxDropdownHeight?: number;
}

interface DropdownCoords {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
}

/**
 * Theme-aware dropdown replacement for native <select>, rendered in a portal so modal overflow never clips it.
 */
export default function CustomSelect({
  value,
  onChange,
  options,
  placeholder = "",
  className = "",
  id,
  maxDropdownHeight = 460,
}: CustomSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<DropdownCoords | null>(null);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((opt) => opt.value === value);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const gap = 6;
    const viewportPadding = 12;
    const spaceBelow = window.innerHeight - rect.bottom - gap - viewportPadding;
    const spaceAbove = rect.top - gap - viewportPadding;
    const openUpward = spaceBelow < 200 && spaceAbove > spaceBelow;

    setCoords({
      left: rect.left,
      width: rect.width,
      ...(openUpward
        ? {
            bottom: window.innerHeight - rect.top + gap,
            maxHeight: Math.min(maxDropdownHeight, Math.max(140, spaceAbove)),
          }
        : {
            top: rect.bottom + gap,
            maxHeight: Math.min(maxDropdownHeight, Math.max(140, spaceBelow)),
          }),
    });
  }, [maxDropdownHeight]);

  useEffect(() => {
    if (!isOpen) return;

    updatePosition();

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        listRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setIsOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlightedIndex((prev) =>
          options.length === 0 ? -1 : (prev + 1) % options.length
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlightedIndex((prev) =>
          options.length === 0 ? -1 : (prev - 1 + options.length) % options.length
        );
      } else if (e.key === "Enter" && highlightedIndex >= 0 && options[highlightedIndex]) {
        e.preventDefault();
        onChange(options[highlightedIndex].value);
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [isOpen, updatePosition, options, highlightedIndex, onChange]);

  const toggleOpen = () => {
    if (!isOpen) {
      updatePosition();
      const idx = options.findIndex((o) => o.value === value);
      setHighlightedIndex(idx >= 0 ? idx : 0);
      setIsOpen(true);
    } else {
      setIsOpen(false);
    }
  };

  useEffect(() => {
    if (!isOpen || highlightedIndex < 0 || !listRef.current) return;
    const optionEl = listRef.current.querySelector<HTMLElement>(
      `[data-index="${highlightedIndex}"]`
    );
    optionEl?.scrollIntoView({ block: "nearest" });
  }, [isOpen, highlightedIndex]);

  const handleSelect = (val: string) => {
    onChange(val);
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div className="relative w-full">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        onClick={toggleOpen}
        className={`w-full rounded-xl border bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm text-left outline-none flex items-center justify-between gap-2 transition-all cursor-pointer ${
          isOpen
            ? "border-[hsl(var(--primary))] ring-2 ring-[hsl(var(--primary))]/15"
            : "border-[hsl(var(--border))] hover:border-[hsl(var(--primary))]/55"
        } ${className}`}
      >
        <span
          className={`truncate font-medium ${
            selectedOption
              ? "text-[hsl(var(--foreground))]"
              : "text-[hsl(var(--muted-foreground))]"
          }`}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
            isOpen
              ? "rotate-180 text-[hsl(var(--primary))]"
              : "text-[hsl(var(--muted-foreground))]"
          }`}
        />
      </button>

      {isOpen &&
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={listRef}
            role="listbox"
            className="fixed z-[10050] rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-[0_18px_42px_-12px_rgba(0,0,0,0.28)] overflow-hidden"
            style={{
              left: coords.left,
              width: coords.width,
              top: coords.top,
              bottom: coords.bottom,
            }}
          >
            <div
              data-select-scroll="true"
              className="overflow-y-auto overscroll-contain p-1.5 space-y-0.5 custom-scrollbar"
              style={{ maxHeight: coords.maxHeight }}
            >
              {options.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <button
                    key={opt.value}
                    data-index={idx}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => handleSelect(opt.value)}
                    className={`w-full px-3 py-2 rounded-xl text-left text-sm flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-[hsl(var(--primary))]/12 text-[hsl(var(--primary))] font-semibold"
                        : isHighlighted
                          ? "bg-[hsl(var(--muted))] text-[hsl(var(--foreground))] font-medium"
                          : "text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))]/75 font-medium"
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && (
                      <Check className="w-4 h-4 shrink-0 text-[hsl(var(--primary))]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

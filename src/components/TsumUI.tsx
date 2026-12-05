import React, { useState, useEffect, useRef, useCallback } from 'react';
import { soundEngine } from '../utils/soundEngine';

export function triggerHaptic(playSound = true) {
  if (typeof navigator !== 'undefined' && navigator.vibrate) {
    navigator.vibrate(8);
  }
  if (playSound) {
    soundEngine.playBeep();
  }
}

type TsumButtonProps = {
  children: React.ReactNode;
  onClick?: () => void;
  selected?: boolean;
  pressedOverride?: boolean;
  variant?: 'orange' | 'dark' | 'blue';
  disabled?: boolean;
  style?: React.CSSProperties;
  slideId?: string;
};

export function TsumButton({
  children,
  onClick,
  selected = false,
  pressedOverride = false,
  variant = 'dark',
  disabled = false,
  style,
  slideId,
}: TsumButtonProps) {
  const [isPressed, setIsPressed] = useState(false);
  const activePress = !disabled && (isPressed || pressedOverride);

  const palette =
    variant === 'orange' || selected
      ? {
          bg: 'linear-gradient(180deg, #FFC34D 0%, #FF9F1C 52%, #E67E00 100%)',
          shadowColor: '#9E4700',
          borderColor: '#FFE099',
          textColor: '#1C1305',
        }
      : variant === 'blue'
        ? {
            bg: 'linear-gradient(180deg, #56CFE1 0%, #3A86FF 55%, #2563EB 100%)',
            shadowColor: '#1E3A8A',
            borderColor: '#90E0EF',
            textColor: '#FFFFFF',
          }
        : {
            bg: 'linear-gradient(180deg, #4A4A50 0%, #323236 52%, #222225 100%)',
            shadowColor: '#111113',
            borderColor: '#636368',
            textColor: '#F5F5F7',
          };

  return (
    <button
      type="button"
      data-slide-id={slideId}
      disabled={disabled}
      onPointerDown={() => {
        if (!disabled) {
          setIsPressed(true);
          triggerHaptic(true);
        }
      }}
      onPointerUp={() => setIsPressed(false)}
      onPointerLeave={() => setIsPressed(false)}
      onPointerCancel={() => setIsPressed(false)}
      onClick={onClick}
      style={{
        position: 'relative',
        minWidth: 0,
        boxSizing: 'border-box',
        background: palette.bg,
        color: palette.textColor,
        border: `1.5px solid ${palette.borderColor}`,
        borderRadius: '14px',
        fontFamily: '"DotGothic16", sans-serif',
        fontWeight: 'bold',
        cursor: disabled ? 'default' : 'pointer',
        userSelect: 'none',
        WebkitTapHighlightColor: 'transparent',
        transform: activePress ? 'translateY(3px) scale(0.96)' : 'translateY(0px) scale(1)',
        boxShadow: activePress
          ? `0 1px 0 ${palette.shadowColor}, inset 0 2px 4px rgba(0,0,0,0.35)`
          : `0 4px 0 ${palette.shadowColor}, 0 6px 12px rgba(0,0,0,0.4), inset 0 2px 2px rgba(255,255,255,0.45)`,
        transition: 'transform 0.08s cubic-bezier(0.2, 0.8, 0.4, 1), box-shadow 0.08s ease',
        overflow: 'hidden',
        ...style,
      }}
    >
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: '2px',
          left: '6%',
          right: '6%',
          height: '38%',
          borderRadius: '10px 10px 50% 50%',
          background: 'linear-gradient(180deg, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0.04) 100%)',
          pointerEvents: 'none',
        }}
      />
      <span
        style={{
          position: 'relative',
          zIndex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          width: '100%',
          minWidth: 0,
          overflow: 'hidden',
        }}
      >
        {children}
      </span>
    </button>
  );
}

type SlideOptionGroupProps<T extends string> = {
  items: { id: T; label: string; icon?: string; colorDot?: string }[];
  value: T;
  onChange: (val: T) => void;
  columns: number;
  compact?: boolean;
};

export function SlideOptionGroup<T extends string>({
  items,
  value,
  onChange,
  columns,
  compact = false,
}: SlideOptionGroupProps<T>) {
  const [draggingId, setDraggingId] = useState<T | null>(null);
  const isDraggingRef = useRef(false);

  const detectItemAtPoint = useCallback(
    (clientX: number, clientY: number) => {
      const el = document.elementFromPoint(clientX, clientY);
      const btn = el?.closest('[data-slide-id]') as HTMLElement | null;
      const slideId = btn?.getAttribute('data-slide-id') as T | null;
      if (slideId && items.some((it) => it.id === slideId)) {
        setDraggingId(slideId);
        if (slideId !== value) {
          triggerHaptic(true);
          onChange(slideId);
        }
      }
    },
    [items, onChange, value]
  );

  useEffect(() => {
    const handleGlobalUp = () => {
      if (isDraggingRef.current) {
        isDraggingRef.current = false;
        setDraggingId(null);
      }
    };
    window.addEventListener('pointerup', handleGlobalUp);
    window.addEventListener('pointercancel', handleGlobalUp);
    return () => {
      window.removeEventListener('pointerup', handleGlobalUp);
      window.removeEventListener('pointercancel', handleGlobalUp);
    };
  }, []);

  return (
    <div
      onPointerDown={(e) => {
        isDraggingRef.current = true;
        detectItemAtPoint(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (!isDraggingRef.current) return;
        detectItemAtPoint(e.clientX, e.clientY);
      }}
      style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
        gap: '5px',
        width: '100%',
        minWidth: 0,
        touchAction: 'none',
        userSelect: 'none',
        paddingBottom: '3px',
      }}
    >
      {items.map((item) => {
        const selected = value === item.id;
        const isFingerOver = draggingId === item.id;
        return (
          <TsumButton
            key={item.id}
            slideId={item.id}
            selected={selected}
            pressedOverride={isFingerOver}
            style={{
              width: '100%',
              padding: compact ? '6px 2px' : '8px 2px',
              borderRadius: compact ? '10px' : '13px',
            }}
          >
            {item.icon && (
              <span style={{ fontSize: columns >= 5 ? '15px' : '17px', lineHeight: 1.1 }}>{item.icon}</span>
            )}
            <span
              style={{
                fontSize: columns >= 5 ? '9px' : '10px',
                marginTop: item.icon ? '1px' : 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '3px',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                maxWidth: '100%',
                color: item.colorDot && !selected ? item.colorDot : undefined,
              }}
            >
              {item.colorDot && (
                <span
                  style={{
                    width: '7px',
                    height: '7px',
                    borderRadius: '50%',
                    flexShrink: 0,
                    backgroundColor: item.colorDot,
                    border: '1px solid rgba(0,0,0,0.4)',
                  }}
                />
              )}
              {item.label}
            </span>
          </TsumButton>
        );
      })}
    </div>
  );
}
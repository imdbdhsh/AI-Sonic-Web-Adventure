import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';

export interface VirtualJoystickState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jump: boolean;
  special: boolean;
}

const NEUTRAL_STATE: VirtualJoystickState = {
  left: false,
  right: false,
  up: false,
  down: false,
  jump: false,
  special: false,
};

interface VirtualControlsOverlayProps {
  onChange: (state: VirtualJoystickState) => void;
  onJumpJustPressed?: () => void;
  onTurnTrigger?: (dir: -1 | 1) => void;
  onSpecialTrigger?: () => void;
  showSuperButton?: boolean;
  superLabel?: string;
}

export const VirtualControlsOverlay: React.FC<VirtualControlsOverlayProps> = ({
  onChange,
  onJumpJustPressed,
  onTurnTrigger,
  onSpecialTrigger,
  showSuperButton = false,
  superLabel = 'SUPER',
}) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const jumpBtnRef = useRef<HTMLButtonElement | null>(null);
  const specialBtnRef = useRef<HTMLButtonElement | null>(null);

  // Separate touch identifier tracking (W3C Touch Events) vs Mouse/Stylus pointer tracking
  const stickTouchIdRef = useRef<number | null>(null);
  const jumpTouchIdRef = useRef<number | null>(null);
  const specialTouchIdRef = useRef<number | null>(null);

  const stickMousePointerIdRef = useRef<number | null>(null);
  const jumpMousePointerIdRef = useRef<number | null>(null);
  const specialMousePointerIdRef = useRef<number | null>(null);

  const stateRef = useRef<VirtualJoystickState>({ ...NEUTRAL_STATE });

  // Always keep latest callbacks in refs so native listeners never go stale
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onJumpJustPressedRef = useRef(onJumpJustPressed);
  onJumpJustPressedRef.current = onJumpJustPressed;
  const onTurnTriggerRef = useRef(onTurnTrigger);
  onTurnTriggerRef.current = onTurnTrigger;
  const onSpecialTriggerRef = useRef(onSpecialTrigger);
  onSpecialTriggerRef.current = onSpecialTrigger;

  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDraggingStick, setIsDraggingStick] = useState(false);
  const [isJumpPressed, setIsJumpPressed] = useState(false);
  const [isSpecialPressed, setIsSpecialPressed] = useState(false);

  const emitState = useCallback((partial: Partial<VirtualJoystickState>) => {
    const prev = stateRef.current;
    const next: VirtualJoystickState = { ...prev, ...partial };
    if (onTurnTriggerRef.current) {
      if (next.left && !prev.left) onTurnTriggerRef.current(-1);
      if (next.right && !prev.right) onTurnTriggerRef.current(1);
    }
    stateRef.current = next;
    onChangeRef.current(next);
  }, []);

  const updateStickFromPoint = useCallback(
    (clientX: number, clientY: number) => {
      const baseEl = baseRef.current;
      if (!baseEl) return;
      const rect = baseEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      const rawDx = clientX - centerX;
      const rawDy = clientY - centerY;
      const dist = Math.hypot(rawDx, rawDy);
      const maxRadius = Math.max(24, rect.width * 0.34);

      const clampedX = dist > maxRadius ? (rawDx / dist) * maxRadius : rawDx;
      const clampedY = dist > maxRadius ? (rawDy / dist) * maxRadius : rawDy;

      setKnobOffset({ x: clampedX, y: clampedY });

      const deadzoneX = Math.max(8, rect.width * 0.1);
      const deadzoneY = Math.max(9, rect.height * 0.115);
      emitState({
        left: rawDx < -deadzoneX,
        right: rawDx > deadzoneX,
        up: rawDy < -deadzoneY,
        down: rawDy > deadzoneY,
      });
    },
    [emitState]
  );

  const resetStick = useCallback(() => {
    stickTouchIdRef.current = null;
    stickMousePointerIdRef.current = null;
    setIsDraggingStick(false);
    setKnobOffset({ x: 0, y: 0 });
    emitState({
      left: false,
      right: false,
      up: false,
      down: false,
    });
  }, [emitState]);

  const resetJump = useCallback(() => {
    jumpTouchIdRef.current = null;
    jumpMousePointerIdRef.current = null;
    setIsJumpPressed(false);
    emitState({ jump: false });
  }, [emitState]);

  const resetSpecial = useCallback(() => {
    specialTouchIdRef.current = null;
    specialMousePointerIdRef.current = null;
    setIsSpecialPressed(false);
    emitState({ special: false });
  }, [emitState]);

  const resetAllControls = useCallback(() => {
    stickTouchIdRef.current = null;
    jumpTouchIdRef.current = null;
    specialTouchIdRef.current = null;
    stickMousePointerIdRef.current = null;
    jumpMousePointerIdRef.current = null;
    specialMousePointerIdRef.current = null;
    setIsDraggingStick(false);
    setKnobOffset({ x: 0, y: 0 });
    setIsJumpPressed(false);
    setIsSpecialPressed(false);
    stateRef.current = { ...NEUTRAL_STATE };
    onChangeRef.current({ ...NEUTRAL_STATE });
  }, []);

  const blurSelectIfFocused = () => {
    const active = document.activeElement as HTMLElement | null;
    if (active && (active.tagName === 'SELECT' || active.tagName === 'INPUT')) {
      active.blur();
    }
  };

  // Native { passive: false } Touch Event bindings for rock-solid multi-touch on iOS Safari & Android Chrome
  useEffect(() => {
    const baseEl = baseRef.current;
    const jumpEl = jumpBtnRef.current;
    if (!baseEl || !jumpEl) return;

    const findTouchById = (list: TouchList, id: number | null): Touch | null => {
      if (id === null) return null;
      for (let i = 0; i < list.length; i++) {
        if (list[i].identifier === id) return list[i];
      }
      return null;
    };

    const onStickTouchStart = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      blurSelectIfFocused();
      const touch = e.changedTouches[0];
      if (!touch) return;
      stickTouchIdRef.current = touch.identifier;
      setIsDraggingStick(true);
      updateStickFromPoint(touch.clientX, touch.clientY);
    };

    const onStickTouchMove = (e: TouchEvent) => {
      if (stickTouchIdRef.current === null) return;
      const touch =
        findTouchById(e.touches, stickTouchIdRef.current) ||
        findTouchById(e.changedTouches, stickTouchIdRef.current);
      if (!touch) return;
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      updateStickFromPoint(touch.clientX, touch.clientY);
    };

    const syncTouchesOnEnd = (e: TouchEvent) => {
      if (
        stickTouchIdRef.current !== null &&
        !findTouchById(e.touches, stickTouchIdRef.current)
      ) {
        resetStick();
      }
      if (
        jumpTouchIdRef.current !== null &&
        !findTouchById(e.touches, jumpTouchIdRef.current)
      ) {
        resetJump();
      }
      if (
        specialTouchIdRef.current !== null &&
        !findTouchById(e.touches, specialTouchIdRef.current)
      ) {
        resetSpecial();
      }
    };

    const onJumpTouchStart = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      blurSelectIfFocused();
      const touch = e.changedTouches[0];
      if (!touch) return;
      jumpTouchIdRef.current = touch.identifier;
      setIsJumpPressed(true);
      emitState({ jump: true });
      if (onJumpJustPressedRef.current) onJumpJustPressedRef.current();
    };

    const onJumpTouchEnd = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
      syncTouchesOnEnd(e);
    };

    baseEl.addEventListener('touchstart', onStickTouchStart, { passive: false });
    baseEl.addEventListener('touchmove', onStickTouchMove, { passive: false });
    baseEl.addEventListener('touchend', syncTouchesOnEnd, { passive: false });
    baseEl.addEventListener('touchcancel', syncTouchesOnEnd, { passive: false });

    jumpEl.addEventListener('touchstart', onJumpTouchStart, { passive: false });
    jumpEl.addEventListener('touchend', onJumpTouchEnd, { passive: false });
    jumpEl.addEventListener('touchcancel', onJumpTouchEnd, { passive: false });

    window.addEventListener('touchmove', onStickTouchMove, { passive: false });
    window.addEventListener('touchend', syncTouchesOnEnd, { passive: true });
    window.addEventListener('touchcancel', syncTouchesOnEnd, { passive: true });

    return () => {
      baseEl.removeEventListener('touchstart', onStickTouchStart);
      baseEl.removeEventListener('touchmove', onStickTouchMove);
      baseEl.removeEventListener('touchend', syncTouchesOnEnd);
      baseEl.removeEventListener('touchcancel', syncTouchesOnEnd);

      jumpEl.removeEventListener('touchstart', onJumpTouchStart);
      jumpEl.removeEventListener('touchend', onJumpTouchEnd);
      jumpEl.removeEventListener('touchcancel', onJumpTouchEnd);

      window.removeEventListener('touchmove', onStickTouchMove);
      window.removeEventListener('touchend', syncTouchesOnEnd);
      window.removeEventListener('touchcancel', syncTouchesOnEnd);
    };
  }, [updateStickFromPoint, resetStick, resetJump, resetSpecial, emitState]);

  // Native Touch bindings for optional Super/Hyper button when visible
  useEffect(() => {
    const specialEl = specialBtnRef.current;
    if (!specialEl || !showSuperButton) return;

    const findTouchById = (list: TouchList, id: number | null): Touch | null => {
      if (id === null) return null;
      for (let i = 0; i < list.length; i++) {
        if (list[i].identifier === id) return list[i];
      }
      return null;
    };

    const onSpecialTouchStart = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      blurSelectIfFocused();
      const touch = e.changedTouches[0];
      if (!touch) return;
      specialTouchIdRef.current = touch.identifier;
      setIsSpecialPressed(true);
      emitState({ special: true });
      if (onSpecialTriggerRef.current) onSpecialTriggerRef.current();
    };

    const onSpecialTouchEnd = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
      if (
        specialTouchIdRef.current !== null &&
        !findTouchById(e.touches, specialTouchIdRef.current)
      ) {
        resetSpecial();
      }
    };

    specialEl.addEventListener('touchstart', onSpecialTouchStart, { passive: false });
    specialEl.addEventListener('touchend', onSpecialTouchEnd, { passive: false });
    specialEl.addEventListener('touchcancel', onSpecialTouchEnd, { passive: false });

    return () => {
      specialEl.removeEventListener('touchstart', onSpecialTouchStart);
      specialEl.removeEventListener('touchend', onSpecialTouchEnd);
      specialEl.removeEventListener('touchcancel', onSpecialTouchEnd);
    };
  }, [showSuperButton, emitState, resetSpecial]);

  // Mouse/Stylus global listeners + unmount / blur / visibility / fullscreen cleanup
  useEffect(() => {
    const handleWindowPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (stickMousePointerIdRef.current === e.pointerId) {
        updateStickFromPoint(e.clientX, e.clientY);
      }
    };

    const handleWindowPointerEnd = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (stickMousePointerIdRef.current === e.pointerId) {
        resetStick();
      }
      if (jumpMousePointerIdRef.current === e.pointerId) {
        resetJump();
      }
      if (specialMousePointerIdRef.current === e.pointerId) {
        resetSpecial();
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        resetAllControls();
      }
    };

    window.addEventListener('pointermove', handleWindowPointerMove, { passive: true });
    window.addEventListener('pointerup', handleWindowPointerEnd);
    window.addEventListener('pointercancel', handleWindowPointerEnd);
    window.addEventListener('blur', resetAllControls);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('fullscreenchange', resetAllControls);

    return () => {
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', handleWindowPointerEnd);
      window.removeEventListener('pointercancel', handleWindowPointerEnd);
      window.removeEventListener('blur', resetAllControls);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('fullscreenchange', resetAllControls);

      // Always release all virtual inputs when overlay unmounts (e.g. entering/exiting Special Stage)
      stateRef.current = { ...NEUTRAL_STATE };
      onChangeRef.current({ ...NEUTRAL_STATE });
    };
  }, [updateStickFromPoint, resetStick, resetJump, resetSpecial, resetAllControls]);

  return (
    <div
      className="absolute inset-0 pointer-events-none z-20 select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Bottom-Left IN-SCREEN Virtual Analog Joystick */}
      <div
        ref={baseRef}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (e.pointerType === 'touch') return;
          e.preventDefault();
          e.stopPropagation();
          blurSelectIfFocused();
          stickMousePointerIdRef.current = e.pointerId;
          setIsDraggingStick(true);
          updateStickFromPoint(e.clientX, e.clientY);
        }}
        style={{
          touchAction: 'none',
          WebkitUserSelect: 'none',
          userSelect: 'none',
          WebkitTouchCallout: 'none',
        }}
        className="pointer-events-auto touch-none select-none absolute bottom-3 left-3 sm:bottom-5 sm:left-5 w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-slate-950/55 border-2 border-slate-400/45 shadow-2xl flex items-center justify-center cursor-grab active:cursor-grabbing backdrop-blur-[2px]"
        title="Drag Virtual Joystick to Move, Crouch, or Aim"
      >
        {/* Crosshair guide rings inside joystick well */}
        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full border border-slate-500/30 pointer-events-none" />
        <div className="absolute top-1.5 sm:top-2 text-[9px] font-mono font-bold text-slate-400/70 pointer-events-none">
          ▲
        </div>
        <div className="absolute bottom-1.5 sm:bottom-2 text-[9px] font-mono font-bold text-slate-400/70 pointer-events-none">
          ▼
        </div>
        <div className="absolute left-2 sm:left-2.5 text-[9px] font-mono font-bold text-slate-400/70 pointer-events-none">
          ◀
        </div>
        <div className="absolute right-2 sm:right-2.5 text-[9px] font-mono font-bold text-slate-400/70 pointer-events-none">
          ▶
        </div>

        {/* Draggable Thumbstick Knob */}
        <div
          style={{
            transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
          }}
          className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full border-2 shadow-xl flex items-center justify-center pointer-events-none transition-colors ${
            isDraggingStick
              ? 'bg-blue-500/90 border-white text-white'
              : 'bg-blue-600/75 border-blue-200/80 text-blue-100'
          }`}
        >
          <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-white/40" />
        </div>
      </div>

      {/* Bottom-Right IN-SCREEN Jump Button (& Optional Super/Hyper Button) */}
      <div className="pointer-events-auto touch-none select-none absolute bottom-3 right-3 sm:bottom-5 sm:right-5 flex items-end gap-3">
        {showSuperButton && (
          <button
            ref={specialBtnRef}
            type="button"
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              if (e.pointerType === 'touch') return;
              e.preventDefault();
              e.stopPropagation();
              blurSelectIfFocused();
              specialMousePointerIdRef.current = e.pointerId;
              setIsSpecialPressed(true);
              emitState({ special: true });
              if (onSpecialTriggerRef.current) onSpecialTriggerRef.current();
            }}
            style={{
              touchAction: 'none',
              WebkitUserSelect: 'none',
              userSelect: 'none',
              WebkitTouchCallout: 'none',
            }}
            className={`touch-none select-none w-13 h-13 sm:w-14 sm:h-14 rounded-full border-2 shadow-xl flex flex-col items-center justify-center text-slate-950 font-extrabold text-[10px] cursor-pointer backdrop-blur-[2px] transition-transform ${
              isSpecialPressed
                ? 'scale-95 bg-amber-300 border-white'
                : 'bg-amber-500/85 border-amber-200 hover:bg-amber-400'
            }`}
          >
            <Sparkles className="w-4 h-4 pointer-events-none" />
            <span className="pointer-events-none">{superLabel}</span>
          </button>
        )}

        <button
          ref={jumpBtnRef}
          type="button"
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={(e) => {
            if (e.pointerType === 'touch') return;
            e.preventDefault();
            e.stopPropagation();
            blurSelectIfFocused();
            jumpMousePointerIdRef.current = e.pointerId;
            setIsJumpPressed(true);
            emitState({ jump: true });
            if (onJumpJustPressedRef.current) onJumpJustPressedRef.current();
          }}
          style={{
            touchAction: 'none',
            WebkitUserSelect: 'none',
            userSelect: 'none',
            WebkitTouchCallout: 'none',
          }}
          className={`touch-none select-none w-20 h-20 sm:w-22 sm:h-22 rounded-full border-2 shadow-2xl flex flex-col items-center justify-center text-white font-extrabold cursor-pointer backdrop-blur-[2px] transition-transform ${
            isJumpPressed
              ? 'scale-95 bg-blue-500/95 border-white'
              : 'bg-blue-600/80 border-blue-200/85 hover:bg-blue-500/85'
          }`}
        >
          <span className="text-xs sm:text-sm tracking-wide pointer-events-none">JUMP</span>
          <span className="text-[9px] font-mono text-blue-100/90 pointer-events-none">ACTION</span>
        </button>
      </div>
    </div>
  );
};

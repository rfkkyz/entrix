import { useState } from 'react';

/**
 * Kartu Glassmorphism dengan animasi miring 3D interaktif saat kursor bergerak.
 */
export function TiltGlassCard({ children, className = '', maxTilt = 7 }) {
  const [transform, setTransform] = useState(
    'perspective(900px) rotateX(0deg) rotateY(0deg) scale3d(1,1,1)'
  );

  function handleMouseMove(e) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    const rotateX = (-y * maxTilt * 2).toFixed(2);
    const rotateY = (x * maxTilt * 2).toFixed(2);
    setTransform(
      `perspective(900px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale3d(1.02,1.02,1.02)`
    );
  }

  function handleMouseLeave() {
    setTransform('perspective(900px) rotateX(0deg) rotateY(0deg) scale3d(1,1,1)');
  }

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{ transform }}
      className={`rounded-2xl border border-white/15 bg-white/[0.06] backdrop-blur-md shadow-[0_12px_36px_-10px_rgba(0,0,0,0.65)] transition-transform duration-200 ease-out will-change-transform hover:border-red-500/50 hover:shadow-[0_18px_40px_-10px_rgba(229,9,20,0.35)] ${className}`}
    >
      {children}
    </div>
  );
}

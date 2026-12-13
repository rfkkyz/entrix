/**
 * Menghitung rincian harga all-in secara transparan sejak halaman detail event
 * agar pembeli tidak menemukan biaya kejutan di langkah terakhir checkout.
 */
export function calculateAllInTicketPrice({
  basePrice,
  pricingType = 'paid',
  feePayer = 'buyer',
  plan = null,
}) {
  const numericBase = Number(basePrice || 0);

  if (pricingType === 'free' || numericBase <= 0) {
    return {
      basePrice: 0,
      platformFee: 0,
      totalBuyerPrice: 0,
      organizerNetAmount: 0,
      feePayer,
    };
  }

  const feePercent = Number(plan?.platform_fee_percent ?? 3.5);
  const feeFixed = Number(plan?.platform_fee_fixed ?? 2500);

  const rawFee = Math.round((numericBase * feePercent) / 100 + feeFixed);

  if (feePayer === 'organizer') {
    return {
      basePrice: numericBase,
      platformFee: rawFee,
      totalBuyerPrice: numericBase,
      organizerNetAmount: Math.max(0, numericBase - rawFee),
      feePayer,
    };
  }

  return {
    basePrice: numericBase,
    platformFee: rawFee,
    totalBuyerPrice: numericBase + rawFee,
    organizerNetAmount: numericBase,
    feePayer,
  };
}

/**
 * Masking nomor identitas (KTP/NIK) untuk kepatuhan UU PDP di tampilan UI & API.
 */
export function maskIdNumber(rawIdNumber) {
  const clean = String(rawIdNumber || '').replace(/\s+/g, '');
  if (clean.length <= 6) {
    return '******';
  }
  const first = clean.slice(0, 4);
  const last = clean.slice(-4);
  return `${first}${'*'.repeat(Math.max(4, clean.length - 8))}${last}`;
}

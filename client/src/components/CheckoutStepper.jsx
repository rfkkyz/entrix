import { Check } from 'lucide-react';

const STEPS = [
  { id: 1, label: 'Pilih Tiket' },
  { id: 2, label: 'Data Pemesan' },
  { id: 3, label: 'Selesaikan Pembayaran' },
  { id: 4, label: 'Struk & E-Tiket' },
];

export function CheckoutStepper({ activeStep = 1 }) {
  return (
    <nav
      aria-label="Tahapan Pembelian"
      className="rounded-2xl border border-white/15 bg-[#14141a]/90 p-4 backdrop-blur-md shadow-lg"
    >
      <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {STEPS.map((s) => {
          const isDone = s.id < activeStep;
          const isCurrent = s.id === activeStep;
          return (
            <li key={s.id} className="flex items-center gap-2.5">
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  isDone
                    ? 'bg-emerald-600 text-white'
                    : isCurrent
                      ? 'bg-[#E50914] text-white ring-4 ring-red-600/25'
                      : 'bg-white/10 text-zinc-400'
                }`}
              >
                {isDone ? <Check className="h-3.5 w-3.5" /> : s.id}
              </span>
              <span
                className={`text-xs font-semibold ${
                  isCurrent ? 'text-white' : isDone ? 'text-emerald-400' : 'text-zinc-400'
                }`}
              >
                {s.label}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

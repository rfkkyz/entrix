import { env } from '../../config/env.js';
import { sandboxAdapter } from './sandboxAdapter.js';
import { midtransAdapter } from './midtransAdapter.js';
import { xenditAdapter } from './xenditAdapter.js';

const adapters = {
  sandbox: sandboxAdapter,
  midtrans: midtransAdapter,
  xendit: xenditAdapter,
};

export function getPaymentAdapter(provider = env.payment.provider) {
  return adapters[provider] || sandboxAdapter;
}

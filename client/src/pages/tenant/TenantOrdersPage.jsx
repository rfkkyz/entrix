import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../hooks/useAuth';
import { confirmTenantOrder, fetchTenantOrders } from '../../services/checkoutService';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';

export function TenantOrdersPage() {
  const { activeTenantSlug } = useAuth();
  const queryClient = useQueryClient();

  const ordersQuery = useQuery({
    queryKey: ['tenant-orders', activeTenantSlug],
    queryFn: () => fetchTenantOrders(activeTenantSlug),
    enabled: Boolean(activeTenantSlug),
  });

  const confirmMutation = useMutation({
    mutationFn: ({ orderId, decision }) =>
      confirmTenantOrder(activeTenantSlug, orderId, decision),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tenant-orders', activeTenantSlug] });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Pesanan Masuk</h1>
        <p className="text-sm text-slate-500">
          Daftar transaksi pembelian tiket milik organisasi Anda. Konfirmasi pembayaran QRIS dari WhatsApp di sini agar struk & E-Tiket terbit.
        </p>
      </div>

      <Card>
        {ordersQuery.isLoading ? (
          <p className="text-sm text-slate-500">Memuat pesanan...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2 pr-4">No. Pesanan</th>
                  <th className="py-2 pr-4">Pembeli</th>
                  <th className="py-2 pr-4">Event</th>
                  <th className="py-2 pr-4">Total</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ordersQuery.data?.map((o) => (
                  <tr key={o.id}>
                    <td className="py-3 pr-4 font-mono text-xs font-bold">{o.order_number}</td>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-slate-900">{o.buyer_name}</p>
                      <p className="text-xs text-slate-500">
                        {o.buyer_email} • {o.buyer_phone}
                      </p>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-700">{o.event?.title}</td>
                    <td className="py-3 pr-4 font-semibold">
                      Rp {Number(o.total_amount).toLocaleString('id-ID')}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge
                        color={
                          o.status === 'paid'
                            ? 'emerald'
                            : o.status === 'pending_payment'
                              ? 'amber'
                              : 'rose'
                        }
                      >
                        {o.status}
                      </Badge>
                    </td>
                    <td className="py-3">
                      {o.status === 'pending_payment' ? (
                        <div className="flex flex-wrap gap-1.5">
                          <Button
                            size="sm"
                            disabled={confirmMutation.isPending}
                            onClick={() =>
                              confirmMutation.mutate({ orderId: o.id, decision: 'paid' })
                            }
                          >
                            Konfirmasi Lunas
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={confirmMutation.isPending}
                            onClick={() =>
                              confirmMutation.mutate({ orderId: o.id, decision: 'cancel' })
                            }
                          >
                            Batalkan
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

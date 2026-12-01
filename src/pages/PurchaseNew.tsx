import { useEffect, useState } from 'react';
import { LockIcon, Receipt, Store } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { Supplier, Purchase } from '../lib/types';
import { getDataApi } from '../lib/data';
import { useAuth } from '../lib/auth';
import { Skeleton, EmptyState, ErrorBanner } from '../components/ui';
import { PurchaseForm } from '../components/PurchaseForm';

export function PurchaseNewPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';
  const [suppliers, setSuppliers] = useState<Supplier[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOwner) return;
    getDataApi().listSuppliers()
      .then(setSuppliers)
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load suppliers'));
  }, [isOwner]);

  if (!isOwner) {
    return (
      <div className="max-w-3xl mx-auto px-4 pt-4 pb-24">
        <ErrorBanner message="Only owners can create purchase entries" />
        <EmptyState icon={<LockIcon size={20} />} title="Owner only feature" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 pt-4 pb-24">
      <button onClick={() => navigate(-1)} className="text-sm font-semibold text-brand-700 mb-4">← Back</button>
      <h1 className="text-xl font-extrabold mb-4"><Receipt size={16} className="inline" /> Naya purchase entry</h1>

      {error && <ErrorBanner message={error} />}

      {suppliers === null ? (
        <Skeleton className="h-48" />
      ) : suppliers.length === 0 ? (
        <EmptyState icon={<Store size={20} />} title="Add a supplier first" sub="Add your first supplier from the Suppliers page" />
      ) : (
        <PurchaseForm
          suppliers={suppliers}
          onCancel={() => navigate(-1)}
          onSaved={(p?: Purchase) => {
            if (p?.id) {
              // success message + open purchase detail
              navigate(`/purchases/${p.id}`, { state: { saved: true } });
            } else {
              navigate('/purchases');
            }
          }}
        />
      )}
    </div>
  );
}

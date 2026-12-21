import { useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import type { Doc, Id } from '../../convex/_generated/dataModel';

const formatRate = (value: string) => new Intl.NumberFormat('en-IN', {style: 'currency', currency: 'INR', maximumFractionDigits: 4}).format(Number(value));

export function LatestRate({workspaceId, itemId}:{workspaceId:Id<'workspaces'>;itemId:Id<'items'>}) {
 const history = useQuery(api.rates.recentForItem, {workspaceId, itemId});
 if (!history) return <p className="latest-rate">Loading latest rate…</p>;
 const candidates: Doc<'priceRecords'>[] = [...history.purchases.slice(0, 1), ...history.enquiries.slice(0, 1)];
 const latest = candidates.sort((a, b) => b.eventDate.localeCompare(a.eventDate) || b._creationTime - a._creationTime)[0];
 if (!latest) return <p className="latest-rate">No previous rate for this item.</p>;
 return <p className="latest-rate"><strong>Latest {latest.kind === 'PURCHASE' ? 'purchase' : 'enquiry'}: {formatRate(latest.unitRate)} / {latest.baseUnit}</strong><span>{latest.eventDate} · {latest.distributorName}</span></p>;
}

// Daily gold pricing in the online store (free app «goldprice», only when installed and on): the piece's weight,
// karat and making charge on its product page, with the gram price its current price was set from.
import { Gem } from 'lucide-react';
import { useTx } from '../../../../ds/ui';
import { PANEL, useS } from '../../../storefront/kit';
import { freeAppsStore } from './registry';
import { gramPrice, deriveSilver, type Piece, type PriceEntry } from './goldprice-model';
import { goldOn, goldSettings, goldStore } from './goldprice-run';

const grams = (mg: number) => (mg / 1000).toLocaleString('en-US', { maximumFractionDigits: 3 });

export function GoldFactsView({ piece, entry }: { piece: Piece; entry?: PriceEntry }) {
  const tx = useTx();
  const { m, d } = useS();
  const metal = piece.metal === 'gold' ? tx(`ذهب عيار ${piece.karat}`, `${piece.karat}k gold`) : tx(`فضة ${piece.purity}`, `${piece.purity} silver`);
  const gram = entry ? (piece.metal === 'gold' ? gramPrice(entry, piece.karat) : entry.silver ? deriveSilver(entry.silver, piece.purity) : null) : null;
  return (
    <section aria-label={tx('تفاصيل القطعة', 'Piece details')} className={`${PANEL} space-y-1.5 p-4 text-sm`} data-free-app="goldprice">
      <p className="flex items-center gap-2 font-semibold"><Gem className="size-4 text-amber-600" aria-hidden="true" />{metal} · {tx(`الوزن ${grams(piece.mg)} غ`, `Weight ${grams(piece.mg)} g`)}</p>
      {piece.making > 0 && <p className="text-muted">{tx('المصنعية', 'Making charge')}: {m(piece.making)}{piece.makingKind === 'gram' ? tx(' للغرام', ' per gram') : ''}</p>}
      {gram !== null && entry && <p className="text-muted">{tx(`السعر محسوب بسعر غرام ${piece.metal === 'gold' ? `عيار ${piece.karat}` : 'الفضة'} ${m(gram)} بتاريخ ${d(entry.at)}`, `Priced at ${m(gram)} per gram (${piece.metal === 'gold' ? `${piece.karat}k` : 'silver'}) on ${d(entry.at)}`)}</p>}
    </section>
  );
}

/** Product page: shown only for pieces the merchant set up, with facts switched on. */
export function StoreGoldFacts({ productId }: { productId: string }) {
  const apps = freeAppsStore.use();
  const data = goldStore.use();
  if (!goldOn(apps)) return null;
  const s = goldSettings(apps);
  const piece = s.facts ? s.pieces.find((p) => p.productId === productId && p.mg > 0) : undefined;
  if (!piece) return null;
  return <GoldFactsView piece={piece} entry={data.applies[0]?.entry} />;
}

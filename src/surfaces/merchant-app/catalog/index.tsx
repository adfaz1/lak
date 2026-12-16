// Catalog section of the merchant app: products (`#/m/products`, `/<id>`, `/new`) and stock (`#/m/stock`,
// `/count`, `/count/review`). `#/m/catalog` opens the product list. The universal scanner is ./scan.tsx.
import type { Route } from '../../../core/router';
import { ProductDetail, ProductList } from './products';
import { NewProduct } from './new';
import { CountMode, StockHome } from './stock';

export default function Section({ route }: { route: Route }) {
  const [top, a, b] = route.path;
  if (top === 'stock') {
    if (a === 'count') return <CountMode stage={b ?? ''} />;
    return <StockHome route={route} />;
  }
  if (top === 'products' && a === 'new') return <NewProduct route={route} />;
  if (top === 'products' && a) return <ProductDetail key={a} id={a} route={route} />;
  return <ProductList route={route} />;
}

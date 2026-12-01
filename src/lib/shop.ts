import { useEffect, useState } from 'react';
import { getDataApi } from './data';

import { SHOP_DEFAULTS } from './shop-defaults';
export { SHOP_DEFAULTS } from './shop-defaults';

export function useShop() {
  const [shop, setShop] = useState(SHOP_DEFAULTS);
  useEffect(() => {
    let active = true;
    getDataApi().getSettings().then((settings) => {
      if (active) setShop({ ...SHOP_DEFAULTS, ...settings });
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  return shop;
}

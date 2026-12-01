/** Public branding only. Never put credentials in VITE_ variables. */
export const SHOP_DEFAULTS: Record<string, string> = {
  shop_name: import.meta.env.VITE_SHOP_NAME || 'Mobile Repair Shop',
  shop_phone: import.meta.env.VITE_SHOP_PHONE || '',
  shop_address: import.meta.env.VITE_SHOP_ADDRESS || '',
  shop_logo: import.meta.env.VITE_SHOP_LOGO || '/icon.svg',
};


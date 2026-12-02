import { SITE_URL } from './site';
import { fetchAccountInfo } from './account-type';
import { fetchVerifiedIds } from './verified';
import type { ProductCardData, ShareCardData, StoreCardData } from './share-card';

/* Everything the share sheet needs: the card to draw, the text to post with it, and the link. */
export type ShareBundle = { data: ShareCardData; link: string; caption: string; title: string; filename: string };

const priceOf = (item: any) => Number(item.listing_type === 'accommodation' ? (item.payment_initial ?? item.price ?? 0) : item.price || 0);
export const formatNaira = (value: number) => `₦${Number(value || 0).toLocaleString()}`;

export function listingLink(item: { id: string; slug?: string | null }) {
  return `${SITE_URL}/${item.slug ? `listing/${item.slug}` : `product/${item.id}`}`;
}
export const storeLink = (slug: string) => `${SITE_URL}/store/${slug}`;

const firstPhoto = (item: any): string | null => {
  const images = [...(item.listing_images || [])].sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  return images[0]?.url || null;
};
const slugify = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'cartomux';

/** Builds the share bundle for one listing from data the page already has. */
export function productBundle(item: any, seller?: { name?: string | null; accountType?: 'student' | 'vendor' | null; verified?: boolean }): ShareBundle {
  const link = listingLink(item);
  const accommodation = item.listing_type === 'accommodation';
  const data: ProductCardData = {
    kind: 'product',
    title: item.title,
    priceLabel: formatNaira(priceOf(item)),
    priceNote: accommodation ? 'initial' : undefined,
    category: item.category || undefined,
    campus: item.campus || undefined,
    photoUrl: firstPhoto(item),
    sellerName: seller?.name || undefined,
    sellerType: seller?.accountType || null,
    sellerVerified: !!seller?.verified,
    url: link,
  };
  const caption = `${item.title} - ${data.priceLabel}${accommodation ? ' initial payment' : ''}\nOn CARTOMUX${item.campus ? ` · ${item.campus}` : ''}\n${link}`;
  return { data, link, caption, title: item.title, filename: `cartomux-${slugify(item.title)}` };
}

/** Builds the share bundle for a storefront. `listings` are the store's available listings (newest first). */
export function storeBundle(store: { slug: string; name: string; description?: string | null; logoUrl?: string | null; campus?: string | null; verified?: boolean }, listings: any[]): ShareBundle {
  const link = storeLink(store.slug);
  const data: StoreCardData = {
    kind: 'store',
    name: store.name,
    description: store.description || null,
    campus: store.campus || null,
    logoUrl: store.logoUrl && /^https?:\/\//.test(store.logoUrl) ? store.logoUrl : null,
    photos: listings.filter(item => firstPhoto(item)).slice(0, 3).map(item => ({ url: firstPhoto(item) as string, priceLabel: formatNaira(priceOf(item)) })),
    listingCount: listings.length,
    verified: !!store.verified,
    url: link,
  };
  const caption = `Shop ${store.name} on CARTOMUX\n${listings.length} active listing${listings.length === 1 ? '' : 's'} · ${store.campus || 'campus marketplace'}\n${link}`;
  return { data, link, caption, title: `${store.name} on CARTOMUX`, filename: `cartomux-store-${slugify(store.name)}` };
}

/** Loads one listing and its seller, then builds the bundle (used where the page does not already have the data). */
export async function loadProductBundle(supabase: any, listingId: string): Promise<ShareBundle> {
  const { data: item, error } = await supabase.from('listings').select('id,slug,title,price,category,campus,listing_type,payment_initial,seller_id,listing_images(url,sort_order)').eq('id', listingId).single();
  if (error || !item) throw new Error('This listing could not be loaded for sharing.');
  const [{ data: profile }, accounts, verified] = await Promise.all([
    supabase.from('profiles').select('full_name').eq('id', item.seller_id).maybeSingle(),
    fetchAccountInfo(supabase, [item.seller_id]),
    fetchVerifiedIds(supabase, [item.seller_id]),
  ]);
  return productBundle(item, { name: profile?.full_name, accountType: accounts.get(item.seller_id)?.accountType, verified: verified.has(item.seller_id) });
}

/** Loads a storefront by its address and builds the bundle. */
export async function loadStoreBundle(supabase: any, slug: string): Promise<ShareBundle> {
  const { data: store } = await supabase.from('vendor_storefronts').select('slug,store_name,description,logo_url,owner_id').eq('slug', slug).maybeSingle();
  if (!store) throw new Error('This storefront could not be loaded for sharing.');
  const [{ data: profile }, { data: listings }, verified] = await Promise.all([
    supabase.from('profiles').select('campus').eq('id', store.owner_id).maybeSingle(),
    supabase.from('listings').select('id,title,price,listing_type,payment_initial,listing_images(url,sort_order)').eq('seller_id', store.owner_id).eq('status', 'available').order('created_at', { ascending: false }),
    fetchVerifiedIds(supabase, [store.owner_id]),
  ]);
  return storeBundle({ slug: store.slug, name: store.store_name, description: store.description, logoUrl: store.logo_url, campus: profile?.campus, verified: verified.has(store.owner_id) }, listings || []);
}

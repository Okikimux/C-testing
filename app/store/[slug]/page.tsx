import type { Metadata } from 'next';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import StoreClient from './store-client';
import { SITE_URL } from '../../../lib/site';

async function getStore(slug: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  const supabase = createSupabaseClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data } = await supabase.from('vendor_storefronts').select('store_name,description,logo_url,owner_id').eq('slug', slug).maybeSingle();
  if (!data) return null;
  const { data: profile } = await supabase.from('profiles').select('avatar_url').eq('id', data.owner_id).maybeSingle();
  return { ...data, image: data.logo_url || profile?.avatar_url || null };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const store = await getStore(slug);
  if (!store) return { title: 'Storefront | CARTOMUX', description: 'Explore vendor storefronts on CARTOMUX.' };
  const title = `${store.store_name} | CARTOMUX`;
  const description = (store.description || `Shop products and services from ${store.store_name} on CARTOMUX.`).slice(0, 155);
  const url = `${SITE_URL}/store/${slug}`;
  const images = store.image ? [{ url: store.image, alt: `${store.store_name} storefront` }] : undefined;
  return {
    title, description, alternates: { canonical: url },
    openGraph: { type: 'website', url, title, description, siteName: 'CARTOMUX', images },
    twitter: { card: 'summary_large_image', title, description, images: store.image ? [store.image] : undefined },
  };
}

export default async function StorePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <StoreClient slug={slug} />;
}

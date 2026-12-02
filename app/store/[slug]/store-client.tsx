'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, GraduationCap, Package, Share2, Store } from 'lucide-react';
import { createClient } from '../../../lib/supabase';
import { Avatar } from '../../../components/avatar';
import { CardSkeleton } from '../../../components/skeleton';
import { EmptyState } from '../../../components/ui-bits';
import { ShareStoryButton } from '../../../components/share-sheet';
import { storeBundle } from '../../../lib/share-data';
import { fetchVerifiedIds } from '../../../lib/verified';

export default function StoreClient({ slug }: { slug: string }) {
  const [store, setStore] = useState<any>(null), [items, setItems] = useState<any[]>([]), [loading, setLoading] = useState(true), [ownerVerified, setOwnerVerified] = useState(false);
  useEffect(() => {
    let live = true; const s = createClient();
    (async () => {
      const { data } = await s.from('vendor_storefronts').select('*').eq('slug', slug).maybeSingle();
      if (!data) { if (live) setLoading(false); return; }
      const [{ data: profile }, { data: listings }] = await Promise.all([
        s.from('profiles').select('id,full_name,avatar_url,campus').eq('id', data.owner_id).maybeSingle(),
        s.from('listings').select('id,title,price,listing_type,payment_initial,category,campus,listing_images(url)').eq('seller_id', data.owner_id).eq('status', 'available').order('created_at', { ascending: false }),
      ]);
      const verifiedIds = await fetchVerifiedIds(s, [data.owner_id]);
      if (live) { setStore({ ...data, profile }); setItems(listings || []); setOwnerVerified(verifiedIds.has(data.owner_id)); setLoading(false); }
    })();
    return () => { live = false; };
  }, [slug]);
  const shareBundle = useMemo(() => store ? storeBundle({ slug: store.slug, name: store.store_name, description: store.description, logoUrl: store.logo_url, campus: store.profile?.campus, verified: ownerVerified }, items) : null, [store, items, ownerVerified]);
  return <main className="section"><div className="container">
    <Link href="/marketplace" className="productBack"><ArrowLeft size={17} /> Marketplace</Link>
    {loading ? <div className="grid">{[1, 2, 3].map(x => <CardSkeleton key={x} />)}</div>
    : !store ? <EmptyState icon={<Store size={28} />} title="Store not found" text="This storefront may have been removed or the address may be incorrect." action={<Link href="/marketplace" className="btn green">Browse marketplace</Link>} />
    : <>
      <section className="heroCard">
        <div className="heroCardInner">
          <Avatar url={store.logo_url || store.profile?.avatar_url} name={store.store_name} size="lg" />
          <div className="heroCardCopy">
            <span className="eyebrow">CARTOMUX STOREFRONT</span>
            <h1>{store.store_name}</h1>
            {store.description && <p>{store.description}</p>}
            <div className="heroStats">
              <span className="heroStat"><GraduationCap size={15} />{store.profile?.campus || 'CARTOMUX vendor'}</span>
              <span className="heroStat"><Package size={15} />{items.length} active listing{items.length === 1 ? '' : 's'}</span>
            </div>
            {shareBundle && <div className="heroActions"><ShareStoryButton className="btn heroShare" bundle={shareBundle}><Share2 size={17} /> Share store</ShareStoryButton></div>}
          </div>
        </div>
      </section>
      <div className="sectionHead"><div><h2>Available listings</h2><p className="muted">{items.length} active listing{items.length === 1 ? '' : 's'}</p></div></div>
      {items.length ? <div className="grid">{items.map(item => {
        const image = item.listing_images?.[0]?.url;
        const price = Number(item.listing_type === 'accommodation' ? (item.payment_initial ?? item.price ?? 0) : item.price || 0);
        return <Link className="card" href={`/product/${item.id}`} key={item.id}>
          <div className="pic" style={image ? { backgroundImage: `url(${image})` } : undefined}><span className="priceTag">₦{price.toLocaleString()}</span></div>
          <div className="cardbody"><h3>{item.title}</h3><div className="cardMeta">{item.category} · {item.campus}</div></div>
        </Link>;
      })}</div>
      : <EmptyState icon={<Package size={26} />} title="No active listings" text="This vendor has no active listings right now. Check back soon." />}
    </>}
  </div></main>;
}

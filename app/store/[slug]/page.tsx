import type {Metadata} from 'next';
import {createClient as createSupabaseClient} from '@supabase/supabase-js';
import StoreClient from './store-client';
import {SITE_URL} from '../../../lib/site';

// Public store details for the link preview (the picture and text shown when a store link is pasted into a chat).
async function getStore(slug:string){
  try{
    const url=process.env.NEXT_PUBLIC_SUPABASE_URL;const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;if(!url||!key)return null;
    const supabase=createSupabaseClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:store}=await supabase.from('vendor_storefronts').select('store_name,description,logo_url,owner_id').eq('slug',slug).maybeSingle();
    if(!store)return null;
    const {data:listings}=await supabase.from('listings').select('listing_images(url)').eq('seller_id',store.owner_id).eq('status','available').order('created_at',{ascending:false}).limit(1);
    const photo=((listings?.[0] as any)?.listing_images as any[]|undefined)?.[0]?.url||null;
    return {name:store.store_name as string,description:(store.description as string|null)||null,image:(store.logo_url&&/^https?:\/\//.test(store.logo_url)?store.logo_url:photo) as string|null};
  }catch{return null}
}
export async function generateMetadata({params}:{params:Promise<{slug:string}>}):Promise<Metadata>{
  const {slug}=await params;
  const fallbackName=slug.replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
  const store=await getStore(slug);
  const name=store?.name||fallbackName;
  const description=(store?.description||`Shop products and services from ${name} on CARTOMUX.`).slice(0,155);
  const url=`${SITE_URL}/store/${slug}`;
  return {title:`${name} Store | CARTOMUX`,description,alternates:{canonical:`/store/${slug}`},openGraph:{type:'website',url,title:`${name} | CARTOMUX`,description,siteName:'CARTOMUX',images:store?.image?[{url:store.image,alt:name}]:undefined},twitter:{card:'summary_large_image',title:name,description,images:store?.image?[store.image]:undefined}};
}
export default async function StorePage({params}:{params:Promise<{slug:string}>}){const {slug}=await params;return <StoreClient slug={slug}/>}

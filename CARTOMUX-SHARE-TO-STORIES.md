# Share to Stories (WhatsApp Status, Instagram, TikTok)

Sharing is no longer just a link. Tapping **Share** opens a sheet with a designed picture of the listing or storefront
(1080 x 1920 story or 1080 x 1080 square, three colours) that includes the photo, price, seller, a **QR code** and the link.

## Where it appears
- Product page: the Share tool (replaces the link-only share).
- Product page, right after publishing: a "Your listing is live" prompt (shown once, to the owner only).
- My listings: a Share button on every listing.
- Storefront page (/store/...): "Share store" in the banner.
- Store setup (/store/manage): "Share storefront" once the store is live.

## What the buttons do
- **Share to story** (phones): opens the phone's own share menu with the image attached. Choose WhatsApp (then Status), Instagram (then Story) or TikTok. The post text with the link comes with it.
- **WhatsApp**: sends the text and link in a chat.
- **Instagram** (phones): saves the image and opens the Instagram story camera; pick the image from the gallery.
- **Copy link**: for Instagram's Link sticker (a story picture cannot hold a tappable link by itself; the QR code covers scanning).
- **Save image**: downloads the PNG. On computers "Save story image" is the main button, because desktop browsers cannot hand images to those apps.

Websites cannot post to Instagram, TikTok or WhatsApp Status directly; the phone's share menu is the supported way.

## Link previews
Product links already showed the product photo in chats. Storefront links now do too (store name, description and picture).

## Files
- `lib/share-card.ts` - draws the cards (layouts, colours in `SHARE_THEMES`; story content stays between y = 250 and y = 1600 so app buttons do not cover it).
- `lib/qr.ts` - dependency-free QR generator.
- `lib/share-data.ts` - builds card + caption + link from a listing or store.
- `components/share-sheet.tsx` - the sheet and `ShareStoryButton`.
- Styles: section 18 of `app/globals.css`.

## Notes
- Photos are read from Supabase storage into a canvas, which needs the storage bucket to allow cross-origin reads (public buckets do by default). If a photo cannot be read, the card shows the item's initials instead.
- No database change is needed.

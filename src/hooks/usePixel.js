import { useCallback } from 'react'

export const PIXEL_ID = '7525140531349815296'

// landing-page-v2 fire mỗi action qua ĐỦ 3 loại trigger để test/so sánh:
//   1. Custom code / SDK  — fire() gọi window.ztrq('track', name, params) (base code ở index.html)
//   2. Event Builder       — ztracker.js tự bắt click trên các buttonId btn-* (webElement)
//   3. GTM                 — fire() push window.dataLayer, container "Zalo Pixel" fire ztracker
// ztracker.js (staging) được nạp bằng base code custom ở index.html; GTM container nạp
// ztracker riêng của nó. Phần dưới đây lo trigger 1 + 3; trigger 2 là tự động của ztracker.
//
// Theo đúng cách Meta Pixel / TikTok Pixel làm qua GTM (GTM template chính thức
// của họ đọc thẳng từ dataLayer ecommerce chuẩn GA4 thay vì bắt web push riêng 1
// schema cho từng vendor): với 9 event có tên chuẩn GA4 tương đương, dataLayer
// `event` dùng đúng tên GA4 đó + kèm object `ecommerce` lồng nhau — để sau này
// nếu site thêm GA4/Meta/TikTok, các tag đó dùng chung được luôn, không cần
// code thêm gì ở web. 8 event còn lại (không có tên GA4 tương ứng) vẫn push
// thẳng tên gốc Zalo làm `event`, như Meta/TikTok vẫn làm với custom event
// không thuộc danh sách chuẩn của họ.
//
// Field phẳng (content_id, value, currency, quantity, contents...) GIỮ NGUYÊN
// không đổi — tag Zalo Pixel của mình chỉ đọc từ các field phẳng này, không
// đọc `ecommerce` (field đó chỉ để tool khác dùng sau này).
const GA4_ECOMMERCE_EVENTS = new Set([
  'ViewContent',
  'AddToCart',
  'AddToWishlist',
  'InitiateCheckout',
  'AddPaymentInfo',
  'Purchase',
  'Lead',
  'CompleteRegistration',
  'Search',
])

const EVENT_MAP = {
  ViewContent: 'view_item',
  AddToCart: 'add_to_cart',
  AddToWishlist: 'add_to_wishlist',
  InitiateCheckout: 'begin_checkout',
  AddPaymentInfo: 'add_payment_info',
  Purchase: 'purchase',
  Lead: 'generate_lead',
  CompleteRegistration: 'sign_up',
  Search: 'search',
  Contact: 'contact',
  CustomizeProduct: 'customize_product',
  Donate: 'donate',
  FindLocation: 'find_location',
  Schedule: 'schedule',
  StartTrial: 'start_trial',
  SubmitApplication: 'submit_application',
  Subscribe: 'subscribe',
  DownloadBrochure: 'download_brochure',
}

// GTM's dataLayer là 1 model được MERGE qua từng lần push — key không redefine ở lần
// push sau vẫn đọc ra giá trị CŨ từ lần push trước (đây là lý do convention ecommerce
// của GA4 luôn push {ecommerce: null} trước mỗi event mới). Nếu chỉ spread ...params
// như cũ, event không có 'currency'/'value' (vd. Contact) có thể vô tình đọc nhầm giá
// trị còn sót của event trước đó (vd. AddToCart) qua DLV - zp_currency/zp_value.
// Reset toàn bộ field về null trước, rồi mới ghi đè bằng params thật của event này.
const PARAM_KEYS = [
  'content_id', 'content_name', 'content_type', 'content_category',
  'currency', 'value', 'price', 'quantity', 'query', 'contents',
]

function buildEcommerce(zaloEventName, params) {
  if (!GA4_ECOMMERCE_EVENTS.has(zaloEventName)) return null
  // contents là chuỗi mã sản phẩm phân cách dấu phẩy ('401,402' — đúng theo tài liệu
  // zalo-ads-v2: "Danh sách mã trang hoặc mã sản phẩm, phân cách bằng dấu phẩy"), không
  // phải mảng — tách ra để map sang item_id cho ecommerce.items.
  const items = params.contents
    ? params.contents.split(',').map((id) => ({ item_id: id }))
    : params.content_id
      ? [{ item_id: params.content_id, item_name: params.content_name, quantity: params.quantity ?? 1 }]
      : null
  return {
    currency: params.currency ?? null,
    value: params.value ?? null,
    items,
  }
}

export function usePixel() {
  const fire = useCallback((zaloEventName, params = {}) => {
    // Trigger 1 — custom code / SDK: đẩy thẳng vào hàng đợi ztracker (base code ở index.html).
    // ztracker nhận ('track', name, params) và gửi pixel log, độc lập với GTM và webElement.
    if (typeof window.ztrq === 'function') {
      window.ztrq('track', zaloEventName, params)
    }

    // Trigger 3 — GTM: push dataLayer để container "Zalo Pixel" fire (Meta/TikTok pattern).
    window.dataLayer = window.dataLayer || []
    const reset = Object.fromEntries(PARAM_KEYS.map((key) => [key, null]))
    window.dataLayer.push({
      event: EVENT_MAP[zaloEventName] || zaloEventName,
      zp_event_name: zaloEventName,
      ...reset,
      ...params,
      ecommerce: buildEcommerce(zaloEventName, params),
    })
  }, [])

  return { fire }
}

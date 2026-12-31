import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ImagePlus,
  Loader2,
  Minus,
  Plus,
  Ruler,
  ShieldCheck,
  ShoppingBag,
  Star,
  Trash2,
  Truck,
} from 'lucide-react';
import { formatINR, getSourceInitials, getUnitPriceForQty } from '../lib/supabase';
import { uploadImageFile } from '../services/storeService';
import type { CartItem, CustomizationData, Product } from '../types/store';
import { LivePreviewCanvas } from './LivePreviewCanvas';
import { ProductCard } from './ProductCard';
import { ProductVisual } from './ProductVisual';

interface ProductDetailViewProps {
  product: Product;
  relatedProducts: Product[];
  onBack: () => void;
  onSelectProduct: (slug: string) => void;
  onAddToCart: (item: CartItem, buyNow?: boolean) => void;
  onToast: (type: 'success' | 'error' | 'info', msg: string) => void;
}

const TEXT_COLORS = [
  { name: 'White', hex: '#FFFFFF' },
  { name: 'Black', hex: '#111827' },
  { name: 'Orange', hex: '#D9480F' },
  { name: 'Gold', hex: '#D4A017' },
];

const APPAREL_SIZE_GUIDE: { size: string; chest: string; length: string }[] = [
  { size: 'XS', chest: '34"', length: '25"' },
  { size: 'S', chest: '36"', length: '26"' },
  { size: 'M', chest: '38"', length: '27"' },
  { size: 'L', chest: '40"', length: '28"' },
  { size: 'XL', chest: '42"', length: '29"' },
  { size: '2XL', chest: '44"', length: '30"' },
  { size: '3XL', chest: '46"', length: '31"' },
  { size: '4XL', chest: '48"', length: '32"' },
];

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 185;
}

export const ProductDetailView: React.FC<ProductDetailViewProps> = ({
  product,
  relatedProducts,
  onBack,
  onSelectProduct,
  onAddToCart,
  onToast,
}) => {
  const variants =
    product.variants.length > 0
      ? product.variants
      : [{ name: 'Standard', hex: '#18181B', sizes: ['Standard'] }];

  const isApparel =
    product.category_slug === 'apparel' ||
    product.category_slug === 'graphic-apparel' ||
    ['hoodie', 'tee', 'cap'].includes(product.mockup_preset);

  const allowCustomizer = product.customizable && product.mockup_preset !== 'none';

  const [variantIdx, setVariantIdx] = useState(0);
  const activeVariant = variants[variantIdx] || variants[0];
  const availableSizes = activeVariant.sizes.length > 0 ? activeVariant.sizes : ['Standard'];

  const [size, setSize] = useState(availableSizes[0]);
  const [sizeMode, setSizeMode] = useState<'single' | 'mix'>('single');
  const [mixCounts, setMixCounts] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    if (availableSizes[0]) initial[availableSizes[0]] = Math.max(1, product.moq || 1);
    return initial;
  });
  const [quantity, setQuantity] = useState(Math.max(1, product.moq || 1));
  const [showSizeGuide, setShowSizeGuide] = useState(false);

  const [viewSide, setViewSide] = useState<'front' | 'back'>('front');
  const [extraGalleryIdx, setExtraGalleryIdx] = useState<number | null>(null);
  const [showOverlay, setShowOverlay] = useState(allowCustomizer);
  const [uploadingSide, setUploadingSide] = useState<'front' | 'back' | null>(null);
  const [pincode, setPincode] = useState('');
  const [pincodeMsg, setPincodeMsg] = useState<string | null>(null);

  const [customization, setCustomization] = useState<CustomizationData>({
    mode: allowCustomizer ? 'custom' : 'ready',
    customText: '',
    textColor: isLightHex(activeVariant.hex) ? '#111827' : '#FFFFFF',
    textFont: 'sans',
    uploadedImageUrl: '',
    uploadedFileName: '',
    printPlacement: 'front',
    backCustomText: '',
    backUploadedImageUrl: '',
    backUploadedFileName: '',
    requestProof: true,
    notes: '',
  });

  // Resolve front & back images for active color (fallback to product-level front/back)
  const defaultFrontUrl = product.image_url || product.gallery_urls[0] || '';
  const defaultBackUrl = product.gallery_urls.length > 1 ? product.gallery_urls[1] || '' : '';
  const activeFrontUrl = activeVariant.front_image_url?.trim() || defaultFrontUrl;
  const activeBackUrl = activeVariant.back_image_url?.trim() || defaultBackUrl;
  const hasBackOption = isApparel || Boolean(activeBackUrl);
  const extraGalleryUrls = product.gallery_urls.slice(2).filter(Boolean);

  const activeCanvasImage =
    extraGalleryIdx !== null
      ? extraGalleryUrls[extraGalleryIdx] || activeFrontUrl
      : viewSide === 'back'
      ? activeBackUrl || activeFrontUrl
      : activeFrontUrl;

  const mixTotalQty = useMemo(
    () => availableSizes.reduce((sum, s) => sum + (mixCounts[s] || 0), 0),
    [availableSizes, mixCounts]
  );

  const effectiveQty = sizeMode === 'mix' ? Math.max(0, mixTotalQty) : quantity;

  const handleVariantChange = (idx: number) => {
    setVariantIdx(idx);
    setExtraGalleryIdx(null);
    const next = variants[idx];
    if (!next) return;
    const nextSizes = next.sizes.length > 0 ? next.sizes : ['Standard'];
    if (!nextSizes.includes(size)) {
      setSize(nextSizes[0]);
    }
    setMixCounts((prev) => {
      const cleaned: Record<string, number> = {};
      for (const s of nextSizes) {
        if (prev[s]) cleaned[s] = prev[s];
      }
      if (Object.values(cleaned).reduce((a, b) => a + b, 0) === 0 && sizeMode === 'mix') {
        cleaned[nextSizes[0]] = Math.max(1, product.moq || 1);
      }
      return cleaned;
    });
    setCustomization((prev) => ({
      ...prev,
      textColor: isLightHex(next.hex) ? '#111827' : '#FFFFFF',
    }));
  };

  const handlePlacementChange = (placement: 'front' | 'back' | 'both') => {
    setExtraGalleryIdx(null);
    setCustomization((prev) => ({ ...prev, printPlacement: placement }));
    if (placement === 'back') {
      setViewSide('back');
    } else {
      setViewSide('front');
    }
    setShowOverlay(true);
  };

  const handleMixDelta = (sz: string, delta: number) => {
    setMixCounts((prev) => ({
      ...prev,
      [sz]: Math.max(0, Math.min(500, (prev[sz] || 0) + delta)),
    }));
  };

  const unitPrice = useMemo(
    () =>
      getUnitPriceForQty(
        product.price_inr,
        product.tier_pricing,
        Math.max(product.moq || 1, effectiveQty || 1)
      ),
    [product.price_inr, product.tier_pricing, product.moq, effectiveQty]
  );

  const discountPct =
    product.mrp_inr > unitPrice
      ? Math.round(((product.mrp_inr - unitPrice) / product.mrp_inr) * 100)
      : 0;

  const lineTotal = unitPrice * effectiveQty;

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    side: 'front' | 'back'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onToast('error', 'Please upload a PNG, JPG, or SVG image file.');
      return;
    }
    setUploadingSide(side);
    try {
      const url = await uploadImageFile(file, 'custom-artwork');
      setCustomization((prev) => ({
        ...prev,
        mode: 'custom',
        ...(side === 'back'
          ? { backUploadedImageUrl: url, backUploadedFileName: file.name }
          : { uploadedImageUrl: url, uploadedFileName: file.name }),
      }));
      setExtraGalleryIdx(null);
      setViewSide(side);
      setShowOverlay(true);
      onToast(
        'success',
        `${side === 'back' ? 'Back' : 'Front'} artwork uploaded and shown in preview.`
      );
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to upload image.');
    } finally {
      setUploadingSide(null);
      e.target.value = '';
    }
  };

  const checkPincode = () => {
    const clean = pincode.replace(/\D/g, '');
    if (clean.length !== 6) {
      setPincodeMsg('Enter a valid 6-digit Indian pincode.');
      return;
    }
    const isMetro = ['1', '2', '3', '4', '5', '6'].includes(clean[0]);
    setPincodeMsg(
      isMetro
        ? `Delivery available to ${clean} · Estimated 3–5 business days after proof approval.`
        : `Delivery available to ${clean} · Estimated 5–7 business days after proof approval.`
    );
  };

  const handleAddAction = (buyNow: boolean) => {
    const minMoq = Math.max(1, product.moq || 1);
    if (sizeMode === 'mix') {
      if (mixTotalQty < minMoq) {
        onToast(
          'error',
          `Minimum order quantity is ${minMoq} pc${minMoq > 1 ? 's' : ''}. Add more sizes to continue.`
        );
        return;
      }
      const breakdownParts = availableSizes
        .filter((s) => (mixCounts[s] || 0) > 0)
        .map((s) => `${s}×${mixCounts[s]}`);
      const sizeLabel = `Mix (${breakdownParts.join(', ')})`;
      const item: CartItem = {
        id: `${product.id}-${activeVariant.name}-mix-${Date.now()}`,
        productId: product.id,
        slug: product.slug,
        sku: product.sku,
        title: product.title,
        image_url: activeFrontUrl,
        variantName: activeVariant.name,
        variantHex: activeVariant.hex,
        size: sizeLabel,
        quantity: mixTotalQty,
        basePrice: product.price_inr,
        tierPricing: product.tier_pricing,
        gstPercent: product.gst_percent,
        moq: minMoq,
        customizable: product.customizable,
        customization: {
          ...customization,
          notes: [
            `Size Breakdown: ${breakdownParts.join(', ')}`,
            customization.notes,
          ]
            .filter(Boolean)
            .join(' · '),
        },
      };
      onAddToCart(item, buyNow);
      return;
    }

    const item: CartItem = {
      id: `${product.id}-${activeVariant.name}-${size}-${Date.now()}`,
      productId: product.id,
      slug: product.slug,
      sku: product.sku,
      title: product.title,
      image_url: activeFrontUrl,
      variantName: activeVariant.name,
      variantHex: activeVariant.hex,
      size,
      quantity,
      basePrice: product.price_inr,
      tierPricing: product.tier_pricing,
      gstPercent: product.gst_percent,
      moq: minMoq,
      customizable: product.customizable,
      customization,
    };
    onAddToCart(item, buyNow);
  };

  const placement = customization.printPlacement || 'front';
  const showFrontInputs = !isApparel || placement === 'front' || placement === 'both';
  const showBackInputs = isApparel && (placement === 'back' || placement === 'both');

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-10 pb-28 md:pb-16">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm text-zinc-600 hover:text-zinc-900 mb-6 min-h-[40px]"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Catalog
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Left Sticky Front/Back Live Preview Gallery */}
        <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-3">
          <LivePreviewCanvas
            product={product}
            variantHex={activeVariant.hex}
            customization={customization}
            showOverlay={showOverlay && extraGalleryIdx === null}
            side={viewSide}
            imageUrlOverride={activeCanvasImage}
            showSideBadge={hasBackOption && extraGalleryIdx === null}
          />

          {/* Thumbnail Strip (Front / Back / Extra gallery photos) */}
          {(hasBackOption || extraGalleryUrls.length > 0) && (
            <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => {
                  setExtraGalleryIdx(null);
                  setViewSide('front');
                }}
                className={`relative w-20 aspect-square rounded-lg overflow-hidden bg-[#F4F4F5] border-2 shrink-0 transition-all ${
                  extraGalleryIdx === null && viewSide === 'front'
                    ? 'border-zinc-900 ring-1 ring-zinc-900/15'
                    : 'border-zinc-200 hover:border-zinc-400'
                }`}
              >
                <ProductVisual
                  src={activeFrontUrl}
                  alt={`${product.title} Front`}
                  preset={product.mockup_preset}
                  colorHex={activeVariant.hex}
                />
                <span className="absolute bottom-0 inset-x-0 bg-zinc-900/75 text-white text-[10px] font-semibold py-0.5 text-center">
                  Front
                </span>
              </button>

              {hasBackOption && (
                <button
                  type="button"
                  onClick={() => {
                    setExtraGalleryIdx(null);
                    setViewSide('back');
                  }}
                  className={`relative w-20 aspect-square rounded-lg overflow-hidden bg-[#F4F4F5] border-2 shrink-0 transition-all ${
                    extraGalleryIdx === null && viewSide === 'back'
                      ? 'border-zinc-900 ring-1 ring-zinc-900/15'
                      : 'border-zinc-200 hover:border-zinc-400'
                  }`}
                >
                  <ProductVisual
                    src={activeBackUrl || activeFrontUrl}
                    alt={`${product.title} Back`}
                    preset={product.mockup_preset}
                    colorHex={activeVariant.hex}
                  />
                  <span className="absolute bottom-0 inset-x-0 bg-zinc-900/75 text-white text-[10px] font-semibold py-0.5 text-center">
                    Back
                  </span>
                </button>
              )}

              {extraGalleryUrls.map((url, idx) => (
                <button
                  key={`${url}-${idx}`}
                  type="button"
                  onClick={() => setExtraGalleryIdx(idx)}
                  className={`relative w-20 aspect-square rounded-lg overflow-hidden bg-[#F4F4F5] border-2 shrink-0 transition-all ${
                    extraGalleryIdx === idx
                      ? 'border-zinc-900 ring-1 ring-zinc-900/15'
                      : 'border-zinc-200 hover:border-zinc-400'
                  }`}
                >
                  <ProductVisual src={url} alt={`${product.title} View ${idx + 3}`} />
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowOverlay(false)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors min-h-[36px] ${
                  !showOverlay
                    ? 'bg-zinc-900 text-white'
                    : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                }`}
              >
                Studio Photo
              </button>
              {allowCustomizer && (
                <button
                  type="button"
                  onClick={() => {
                    setExtraGalleryIdx(null);
                    setShowOverlay(true);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors min-h-[36px] ${
                    showOverlay
                      ? 'bg-zinc-900 text-white'
                      : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                  }`}
                >
                  Live Print Preview
                </button>
              )}
            </div>
            <span className="font-mono text-xs text-zinc-500">SKU: {product.sku}</span>
          </div>
        </div>

        {/* Right Contiguous Purchase Module */}
        <div className="lg:col-span-6 space-y-6">
          <div>
            <div className="flex items-center gap-2 text-xs text-zinc-500">
              <span className="font-mono font-medium">{getSourceInitials(product.source_ref)}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-zinc-700 font-medium tabular-nums">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                {product.rating.toFixed(1)} ({product.review_count})
              </span>
              <span aria-hidden="true">·</span>
              <span className={product.stock > 10 ? 'text-emerald-700' : 'text-amber-700'}>
                {product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}
              </span>
            </div>

            <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 font-display text-balance">
              {product.title}
            </h1>

            <div className="mt-3 flex flex-wrap items-baseline gap-3">
              <span className="text-3xl font-bold text-zinc-900 font-mono tabular-nums">
                {formatINR(unitPrice)}
              </span>
              <span className="text-xs text-zinc-500">
                per piece (+ {product.gst_percent}% GST)
              </span>
              {product.mrp_inr > unitPrice && (
                <span className="text-sm text-zinc-400 line-through font-mono tabular-nums">
                  {formatINR(product.mrp_inr)}
                </span>
              )}
              {discountPct > 0 && (
                <span className="text-xs font-semibold text-emerald-700 tabular-nums">
                  Save {discountPct}%
                </span>
              )}
            </div>

            <p className="mt-3 text-sm text-zinc-600 leading-relaxed">{product.description}</p>
            <p className="mt-2 text-xs text-zinc-500">{product.material_specs}</p>
          </div>

          {/* Tiered Bulk Pricing Table (PrintMine Style) */}
          {product.tier_pricing.length > 1 && (
            <div className="rounded-xl border border-zinc-200 bg-[#FAFAFA] p-4">
              <p className="text-xs font-semibold text-zinc-900 mb-2.5">
                Bulk Savings — Price Per Piece
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {product.tier_pricing.map((tier) => {
                  const isActive = unitPrice === tier.price && effectiveQty >= tier.minQty;
                  return (
                    <button
                      key={tier.minQty}
                      type="button"
                      onClick={() => {
                        if (sizeMode === 'single') {
                          setQuantity(tier.minQty);
                        } else {
                          setMixCounts((prev) => ({
                            ...prev,
                            [availableSizes[0]]: Math.max(prev[availableSizes[0]] || 0, tier.minQty),
                          }));
                        }
                      }}
                      className={`rounded-lg border p-2.5 text-left transition-colors ${
                        isActive
                          ? 'border-[#D9480F] bg-orange-50/70'
                          : 'border-zinc-200 bg-white hover:border-zinc-400'
                      }`}
                    >
                      <span className="block text-[11px] text-zinc-500 tabular-nums">
                        {tier.minQty}+ pcs
                      </span>
                      <span className="block mt-0.5 text-sm font-bold text-zinc-900 font-mono tabular-nums">
                        {formatINR(tier.price)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Color Swatches & Per-Color Available Sizes */}
          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-zinc-900">
                  Color:{' '}
                  <span className="font-normal text-zinc-600">{activeVariant.name}</span>
                </p>
                <span className="text-[11px] text-zinc-500 tabular-nums">
                  {availableSizes.length} size{availableSizes.length === 1 ? '' : 's'} available
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2.5">
                {variants.map((v, idx) => {
                  const active = idx === variantIdx;
                  const swatchLight = isLightHex(v.hex);
                  return (
                    <button
                      key={`${v.name}-${idx}`}
                      type="button"
                      onClick={() => handleVariantChange(idx)}
                      title={`${v.name} (${v.sizes.length} sizes)`}
                      className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium transition-all min-h-[42px] ${
                        active
                          ? 'border-zinc-900 bg-zinc-900 text-white shadow-xs'
                          : 'border-zinc-200 bg-white text-zinc-800 hover:border-zinc-400'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                          active ? 'border-white/70' : 'border-zinc-300'
                        }`}
                        style={{ backgroundColor: v.hex }}
                      >
                        {active && (
                          <Check
                            className={`w-3 h-3 ${swatchLight ? 'text-zinc-900' : 'text-white'}`}
                          />
                        )}
                      </span>
                      <span>{v.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Available Sizes for Selected Color */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-zinc-900">
                  Available Sizes ({activeVariant.name}):{' '}
                  {sizeMode === 'single' ? (
                    <span className="font-normal text-zinc-600">{size}</span>
                  ) : (
                    <span className="font-normal text-[#D9480F] tabular-nums">
                      {mixTotalQty} total pc{mixTotalQty === 1 ? '' : 's'}
                    </span>
                  )}
                </p>

                <div className="flex items-center gap-2">
                  {isApparel && availableSizes.length > 1 && (
                    <div className="inline-flex rounded-lg bg-zinc-100 p-0.5 text-[11px] font-medium">
                      <button
                        type="button"
                        onClick={() => setSizeMode('single')}
                        className={`px-2.5 py-1 rounded-md transition-colors ${
                          sizeMode === 'single'
                            ? 'bg-white text-zinc-900 shadow-xs'
                            : 'text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        Single Size
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSizeMode('mix');
                          setMixCounts((prev) => {
                            const sum = availableSizes.reduce((a, s) => a + (prev[s] || 0), 0);
                            if (sum > 0) return prev;
                            return { ...prev, [size]: Math.max(1, quantity) };
                          });
                        }}
                        className={`px-2.5 py-1 rounded-md transition-colors ${
                          sizeMode === 'mix'
                            ? 'bg-white text-zinc-900 shadow-xs'
                            : 'text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        Mix Sizes
                      </button>
                    </div>
                  )}

                  {isApparel && (
                    <button
                      type="button"
                      onClick={() => setShowSizeGuide((v) => !v)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-700 hover:text-[#D9480F] underline underline-offset-2"
                    >
                      <Ruler className="w-3.5 h-3.5" />
                      Size Chart
                    </button>
                  )}
                </div>
              </div>

              {sizeMode === 'single' ? (
                <div className="flex flex-wrap gap-2">
                  {availableSizes.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSize(s)}
                      className={`rounded-lg border px-4 py-2 text-xs font-semibold transition-colors min-h-[42px] min-w-[50px] ${
                        size === s
                          ? 'border-zinc-900 bg-zinc-900 text-white'
                          : 'border-zinc-200 bg-white text-zinc-800 hover:border-zinc-400'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-zinc-200 bg-[#FAFAFA] p-3.5 space-y-2.5">
                  <p className="text-[11px] text-zinc-600">
                    Enter quantity per size for your team. Combined qty automatically unlocks bulk tier pricing.
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {availableSizes.map((s) => {
                      const count = mixCounts[s] || 0;
                      return (
                        <div
                          key={s}
                          className={`flex items-center justify-between rounded-lg border bg-white px-2.5 py-2 ${
                            count > 0 ? 'border-zinc-900' : 'border-zinc-200'
                          }`}
                        >
                          <span className="text-xs font-bold text-zinc-900">{s}</span>
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleMixDelta(s, -1)}
                              className="w-6 h-6 rounded border border-zinc-300 flex items-center justify-center text-zinc-700 hover:bg-zinc-100"
                              aria-label={`Decrease ${s} quantity`}
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-6 text-center text-xs font-mono font-semibold tabular-nums text-zinc-900">
                              {count}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleMixDelta(s, 1)}
                              className="w-6 h-6 rounded border border-zinc-300 flex items-center justify-center text-zinc-700 hover:bg-zinc-100"
                              aria-label={`Increase ${s} quantity`}
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {showSizeGuide && isApparel && (
                <div className="rounded-xl border border-zinc-200 bg-white p-3.5 overflow-x-auto">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-zinc-900">Standard Apparel Size Guide (inches)</span>
                    <button
                      type="button"
                      onClick={() => setShowSizeGuide(false)}
                      className="text-[11px] text-zinc-500 hover:text-zinc-900"
                    >
                      Close
                    </button>
                  </div>
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-200 text-zinc-500">
                        <th className="py-1.5 pr-4 font-medium">Size</th>
                        <th className="py-1.5 pr-4 font-medium">Chest</th>
                        <th className="py-1.5 font-medium">Length</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 font-mono tabular-nums text-zinc-800">
                      {APPAREL_SIZE_GUIDE.map((row) => (
                        <tr key={row.size}>
                          <td className="py-1.5 pr-4 font-semibold">{row.size}</td>
                          <td className="py-1.5 pr-4">{row.chest}</td>
                          <td className="py-1.5">{row.length}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Personalization / Front & Back Customizer Box */}
          {allowCustomizer && (
            <div className="rounded-xl border border-zinc-200 p-4 sm:p-5 space-y-4 bg-white">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-zinc-900 font-display">Personalization</h2>
                <div className="flex items-center gap-1 rounded-lg bg-zinc-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCustomization((prev) => ({ ...prev, mode: 'custom' }));
                      setShowOverlay(true);
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                      customization.mode === 'custom'
                        ? 'bg-white text-zinc-900 shadow-xs'
                        : 'text-zinc-600'
                    }`}
                  >
                    Customize
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomization((prev) => ({ ...prev, mode: 'ready' }));
                      setShowOverlay(false);
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                      customization.mode === 'ready'
                        ? 'bg-white text-zinc-900 shadow-xs'
                        : 'text-zinc-600'
                    }`}
                  >
                    Plain / Ready
                  </button>
                </div>
              </div>

              {customization.mode === 'custom' && (
                <div className="space-y-4">
                  {/* Print Placement Selector (Apparel: Front / Back / Both) */}
                  {isApparel && (
                    <div>
                      <p className="text-xs font-medium text-zinc-700 mb-1.5">
                        Print Placement
                      </p>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            ['front', 'Front Only'],
                            ['back', 'Back Only'],
                            ['both', 'Front & Back'],
                          ] as const
                        ).map(([val, label]) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => handlePlacementChange(val)}
                            className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors min-h-[40px] ${
                              placement === val
                                ? 'border-zinc-900 bg-zinc-900 text-white'
                                : 'border-zinc-200 bg-[#FAFAFA] text-zinc-700 hover:border-zinc-400'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Front Upload & Text */}
                  {showFrontInputs && (
                    <div className="space-y-3 rounded-lg border border-zinc-100 bg-[#FAFAFA] p-3">
                      <p className="text-xs font-semibold text-zinc-900">
                        {isApparel ? 'Front Design / Chest Logo' : 'Upload Logo or Photo (PNG, JPG, SVG · Max 6 MB)'}
                      </p>
                      <div className="flex items-center gap-2.5">
                        <label className="flex-1 cursor-pointer flex items-center justify-center gap-2 rounded-lg border border-dashed border-zinc-300 bg-white px-4 py-2.5 text-xs font-medium text-zinc-700 hover:border-zinc-900 transition-colors min-h-[44px]">
                          {uploadingSide === 'front' ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              Uploading front artwork...
                            </>
                          ) : (
                            <>
                              <ImagePlus className="w-4 h-4 text-zinc-500" />
                              {customization.uploadedFileName || 'Upload Front Logo / Design'}
                            </>
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => void handleFileUpload(e, 'front')}
                            className="sr-only"
                            disabled={uploadingSide !== null}
                          />
                        </label>
                        {customization.uploadedImageUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setCustomization((prev) => ({
                                ...prev,
                                uploadedImageUrl: '',
                                uploadedFileName: '',
                              }))
                            }
                            className="p-2.5 rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:text-red-600 hover:border-red-200 min-h-[44px] min-w-[44px] flex items-center justify-center"
                            aria-label="Remove front artwork"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label htmlFor="custom-text" className="text-[11px] font-medium text-zinc-600">
                            {isApparel ? 'Front Text (optional)' : 'Custom Name / Quote / Engraving Text'}
                          </label>
                          <span className="text-[11px] text-zinc-400 tabular-nums">
                            {customization.customText.length}/{product.customization_options.maxChars || 28}
                          </span>
                        </div>
                        <input
                          id="custom-text"
                          type="text"
                          maxLength={product.customization_options.maxChars || 28}
                          value={customization.customText}
                          onChange={(e) => {
                            setCustomization((prev) => ({ ...prev, customText: e.target.value }));
                            setExtraGalleryIdx(null);
                            setViewSide('front');
                            setShowOverlay(true);
                          }}
                          placeholder="e.g. Company Name or Team Name"
                          className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-900 min-h-[42px]"
                        />
                      </div>
                    </div>
                  )}

                  {/* Back Upload & Text (Apparel: Back Only or Front & Back) */}
                  {showBackInputs && (
                    <div className="space-y-3 rounded-lg border border-zinc-100 bg-[#FAFAFA] p-3">
                      <p className="text-xs font-semibold text-zinc-900">
                        Back Design / Company Branding
                      </p>
                      <div className="flex items-center gap-2.5">
                        <label className="flex-1 cursor-pointer flex items-center justify-center gap-2 rounded-lg border border-dashed border-zinc-300 bg-white px-4 py-2.5 text-xs font-medium text-zinc-700 hover:border-zinc-900 transition-colors min-h-[44px]">
                          {uploadingSide === 'back' ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              Uploading back artwork...
                            </>
                          ) : (
                            <>
                              <ImagePlus className="w-4 h-4 text-zinc-500" />
                              {customization.backUploadedFileName || 'Upload Back Logo / Artwork'}
                            </>
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => void handleFileUpload(e, 'back')}
                            className="sr-only"
                            disabled={uploadingSide !== null}
                          />
                        </label>
                        {customization.backUploadedImageUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setCustomization((prev) => ({
                                ...prev,
                                backUploadedImageUrl: '',
                                backUploadedFileName: '',
                              }))
                            }
                            className="p-2.5 rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:text-red-600 hover:border-red-200 min-h-[44px] min-w-[44px] flex items-center justify-center"
                            aria-label="Remove back artwork"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label htmlFor="back-custom-text" className="text-[11px] font-medium text-zinc-600">
                            Back Text / Website / Tagline (optional)
                          </label>
                          <span className="text-[11px] text-zinc-400 tabular-nums">
                            {(customization.backCustomText || '').length}/40
                          </span>
                        </div>
                        <input
                          id="back-custom-text"
                          type="text"
                          maxLength={40}
                          value={customization.backCustomText || ''}
                          onChange={(e) => {
                            setCustomization((prev) => ({
                              ...prev,
                              backCustomText: e.target.value,
                            }));
                            setExtraGalleryIdx(null);
                            setViewSide('back');
                            setShowOverlay(true);
                          }}
                          placeholder="e.g. www.yourcompany.com"
                          className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-900 min-h-[42px]"
                        />
                      </div>
                    </div>
                  )}

                  {/* Font & Color */}
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-1.5">
                      {(['sans', 'serif', 'mono'] as const).map((font) => (
                        <button
                          key={font}
                          type="button"
                          onClick={() => setCustomization((prev) => ({ ...prev, textFont: font }))}
                          className={`px-2.5 py-1.5 rounded-md border text-xs transition-colors ${
                            customization.textFont === font
                              ? 'border-zinc-900 bg-zinc-900 text-white'
                              : 'border-zinc-200 text-zinc-700 hover:border-zinc-400'
                          }`}
                        >
                          {font === 'sans' ? 'Modern' : font === 'serif' ? 'Classic' : 'Mono'}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2">
                      {TEXT_COLORS.map((c) => (
                        <button
                          key={c.hex}
                          type="button"
                          title={c.name}
                          onClick={() => setCustomization((prev) => ({ ...prev, textColor: c.hex }))}
                          className={`w-6 h-6 rounded-full border flex items-center justify-center transition-transform ${
                            customization.textColor === c.hex
                              ? 'border-[#D9480F] scale-110 ring-2 ring-orange-200'
                              : 'border-zinc-300'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        >
                          {customization.textColor === c.hex && (
                            <Check
                              className={`w-3 h-3 ${c.hex === '#FFFFFF' ? 'text-zinc-900' : 'text-white'}`}
                            />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 text-xs text-zinc-700 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={customization.requestProof}
                      onChange={(e) =>
                        setCustomization((prev) => ({ ...prev, requestProof: e.target.checked }))
                      }
                      className="rounded border-zinc-300 text-[#D9480F] focus:ring-[#D9480F]"
                    />
                    <span>Send free digital design proof on WhatsApp/Email before printing</span>
                  </label>
                </div>
              )}
            </div>
          )}

          {/* Quantity & Action Buttons */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-3">
              {sizeMode === 'single' && (
                <div className="inline-flex items-center rounded-lg border border-zinc-300 bg-white">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(product.moq || 1, q - 1))}
                    className="p-2.5 text-zinc-700 hover:bg-zinc-100 rounded-l-lg min-h-[44px] min-w-[44px] flex items-center justify-center"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    type="number"
                    min={product.moq || 1}
                    max={Math.max(500, product.stock)}
                    value={quantity}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (!Number.isNaN(val)) setQuantity(Math.max(product.moq || 1, val));
                    }}
                    aria-label="Quantity"
                    className="w-14 text-center text-sm font-semibold text-zinc-900 font-mono tabular-nums focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => q + 1)}
                    className="p-2.5 text-zinc-700 hover:bg-zinc-100 rounded-r-lg min-h-[44px] min-w-[44px] flex items-center justify-center"
                    aria-label="Increase quantity"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              )}

              <button
                type="button"
                disabled={product.stock <= 0 || effectiveQty <= 0}
                onClick={() => handleAddAction(false)}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-zinc-900 px-5 py-3 text-sm font-semibold text-white hover:bg-zinc-800 disabled:bg-zinc-300 transition-colors min-h-[48px]"
              >
                <ShoppingBag className="w-4 h-4" />
                Add to Cart · {formatINR(lineTotal)}
              </button>
            </div>

            <button
              type="button"
              disabled={product.stock <= 0 || effectiveQty <= 0}
              onClick={() => handleAddAction(true)}
              className="w-full rounded-lg bg-[#D9480F] px-5 py-3 text-sm font-semibold text-white hover:bg-[#C2410C] disabled:bg-zinc-300 transition-colors min-h-[48px]"
            >
              Buy Now — Express Checkout
            </button>
          </div>

          {/* Delivery Pincode Check */}
          <div className="rounded-xl border border-zinc-200 bg-[#FAFAFA] p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900">
              <Truck className="w-4 h-4 text-zinc-600" />
              Check Delivery ETA
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter 6-digit pincode (e.g. 411001)"
                className="flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-zinc-900 min-h-[42px]"
              />
              <button
                type="button"
                onClick={checkPincode}
                className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-zinc-900 hover:bg-zinc-100 transition-colors whitespace-nowrap min-h-[42px]"
              >
                Check
              </button>
            </div>
            {pincodeMsg && <p className="text-xs text-emerald-700 font-medium">{pincodeMsg}</p>}
            <p className="flex items-center gap-1.5 text-[11px] text-zinc-500 pt-1">
              <ShieldCheck className="w-3.5 h-3.5 text-zinc-400" />
              Safe bubble-wrap &amp; rigid box dispatch across India · GST invoice available at checkout
            </p>
          </div>
        </div>
      </div>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="mt-16 pt-12 border-t border-zinc-200">
          <h2 className="text-xl font-bold text-zinc-900 font-display mb-6">
            Frequently Customized Together
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {relatedProducts.slice(0, 3).map((rel) => (
              <ProductCard key={rel.id} product={rel} onSelect={onSelectProduct} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

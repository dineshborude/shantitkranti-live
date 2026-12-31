import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Gift,
  ImagePlus,
  Loader2,
  Minus,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import { IMG_CORPORATE, IMG_LEATHER, IMG_MUG } from '../data/seedCatalog';
import { formatINR, getUnitPriceForQty } from '../lib/supabase';
import { uploadImageFile } from '../services/storeService';
import type { CartItem, TierPrice } from '../types/store';

interface KitItemOption {
  id: string;
  name: string;
  detail: string;
  price: number;
}

interface KitPreset {
  id: string;
  name: string;
  subtitle: string;
  itemIds: string[];
  image: string;
}

const KIT_ITEMS: KitItemOption[] = [
  { id: 'diary', name: 'A5 Hardbound Leather Diary', detail: '192 ruled pages · matte finish', price: 249 },
  { id: 'sipper', name: 'Vacuum Steel Sipper (750ml)', detail: 'Hot & cold insulated matte bottle', price: 399 },
  { id: 'pen', name: 'Executive Metal Pen', detail: 'Smooth ink · laser engravable', price: 99 },
  { id: 'wallet', name: 'Vegan Leather Wallet', detail: 'Slim bi-fold · name strip', price: 299 },
  { id: 'keychain', name: 'Metal & Leather Keychain', detail: 'Heavy clasp · custom engraving', price: 99 },
  { id: 'mug', name: 'Ceramic Coffee Mug (325ml)', detail: 'Full-wrap HD sublimation print', price: 179 },
  { id: 'stand', name: 'Desktop Mobile Stand', detail: 'Brushed metal / bamboo finish', price: 149 },
  { id: 'badge', name: 'Magnetic Name Badge', detail: 'No-pin strong magnet backing', price: 129 },
  { id: 'polo', name: 'Custom Logo Polo T-Shirt', detail: '220 GSM cotton pique · mention size', price: 399 },
];

const KIT_PRESETS: KitPreset[] = [
  {
    id: 'welcome-5',
    name: '5-in-1 Employee Welcome Kit',
    subtitle: 'Diary · Sipper · Pen · Keychain · Stand',
    itemIds: ['diary', 'sipper', 'pen', 'keychain', 'stand'],
    image: IMG_CORPORATE,
  },
  {
    id: 'leather-trio',
    name: 'Executive Leather Trio',
    subtitle: 'Wallet · Keychain · Metal Pen',
    itemIds: ['wallet', 'keychain', 'pen'],
    image: IMG_LEATHER,
  },
  {
    id: 'desk-combo',
    name: 'Desk & Coffee Gift Box',
    subtitle: 'Diary · Ceramic Mug · Metal Pen',
    itemIds: ['diary', 'mug', 'pen'],
    image: IMG_MUG,
  },
];

const BOX_COLORS = [
  { name: 'Matte Black', hex: '#18181B' },
  { name: 'Classic Tan', hex: '#9A633A' },
  { name: 'Midnight Navy', hex: '#1E293B' },
  { name: 'Forest Olive', hex: '#3F4F3C' },
  { name: 'Royal Burgundy', hex: '#5C2229' },
];

const BRANDING_METHODS = ['Laser Engraving', 'UV Full-Color Print', 'Gold Foil Emboss'];

interface GiftSetBuilderViewProps {
  onBack: () => void;
  onAddToCart: (item: CartItem, buyNow?: boolean) => void;
  onOpenCorporate: () => void;
  onToast: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const GiftSetBuilderView: React.FC<GiftSetBuilderViewProps> = ({
  onBack,
  onAddToCart,
  onOpenCorporate,
  onToast,
}) => {
  const [activePresetId, setActivePresetId] = useState<string>('welcome-5');
  const [selectedIds, setSelectedIds] = useState<string[]>(KIT_PRESETS[0].itemIds);
  const [boxColor, setBoxColor] = useState(BOX_COLORS[0]);
  const [branding, setBranding] = useState(BRANDING_METHODS[0]);
  const [engravedText, setEngravedText] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [logoFileName, setLogoFileName] = useState('');
  const [uploading, setUploading] = useState(false);
  const [requestProof, setRequestProof] = useState(true);
  const [notes, setNotes] = useState('');
  const [quantity, setQuantity] = useState(1);

  const selectedItems = useMemo(
    () => KIT_ITEMS.filter((item) => selectedIds.includes(item.id)),
    [selectedIds]
  );

  // Free rigid gift box included with every custom set
  const baseUnitPrice = useMemo(
    () => selectedItems.reduce((sum, item) => sum + item.price, 0),
    [selectedItems]
  );

  const tierPricing: TierPrice[] = useMemo(
    () => [
      { minQty: 5, price: Math.round(baseUnitPrice * 0.9) },
      { minQty: 20, price: Math.round(baseUnitPrice * 0.82) },
      { minQty: 50, price: Math.round(baseUnitPrice * 0.75) },
    ],
    [baseUnitPrice]
  );

  const unitPrice = getUnitPriceForQty(baseUnitPrice, tierPricing, quantity);
  const totalPrice = unitPrice * quantity;
  const savingsTotal = Math.max(0, (baseUnitPrice - unitPrice) * quantity);

  const activePreset = KIT_PRESETS.find((p) => p.id === activePresetId);
  const previewImage = activePreset?.image || (selectedIds.includes('wallet') ? IMG_LEATHER : IMG_CORPORATE);

  const applyPreset = (preset: KitPreset) => {
    setActivePresetId(preset.id);
    setSelectedIds(preset.itemIds);
  };

  const toggleItem = (id: string) => {
    setActivePresetId('custom');
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 2) {
          onToast('info', 'Keep at least 2 items in a custom gift set.');
          return prev;
        }
        return prev.filter((x) => x !== id);
      }
      return [...prev, id];
    });
  };

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImageFile(file, 'custom-artwork');
      setLogoUrl(url);
      setLogoFileName(file.name);
      onToast('success', 'Logo uploaded for your gift set.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Logo upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const buildCartItem = (): CartItem => {
    const presetTitle = activePreset ? activePreset.name : `Custom ${selectedItems.length}-in-1 Gift Set`;
    const includedList = selectedItems.map((i) => i.name).join(', ');
    const detailsNote = [
      `Box Contents: ${includedList}`,
      `Branding: ${branding}`,
      notes.trim() ? `Instructions: ${notes.trim()}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    return {
      id: `giftset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productId: `custom-kit-${activePresetId}`,
      slug: 'gift-set',
      sku: `SK-KIT-${selectedItems.length}IN1`,
      title: presetTitle,
      image_url: previewImage,
      variantName: `${boxColor.name} Box`,
      variantHex: boxColor.hex,
      size: `${selectedItems.length} Items · ${branding}`,
      quantity,
      basePrice: baseUnitPrice,
      tierPricing,
      gstPercent: 18,
      moq: 1,
      customizable: true,
      customization: {
        mode: 'custom',
        customText: engravedText.trim(),
        textColor: '#FFFFFF',
        textFont: 'sans',
        uploadedImageUrl: logoUrl,
        uploadedFileName: logoFileName,
        requestProof,
        notes: detailsNote,
      },
    };
  };

  const handleSubmit = (buyNow: boolean) => {
    if (selectedItems.length < 2) {
      onToast('error', 'Select at least 2 items for your gift set.');
      return;
    }
    onAddToCart(buildCartItem(), buyNow);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12 pb-24">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 hover:text-zinc-900 mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        Back
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Left: Live Preview & Box Contents Summary */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-5">
          <div className="relative aspect-square rounded-2xl overflow-hidden border border-zinc-200 bg-[#F4F4F5] flex items-center justify-center p-2">
            <img
              src={previewImage}
              alt="Custom corporate and executive gift box preview"
              referrerPolicy="no-referrer"
              className="max-w-full max-h-full w-full h-full object-contain object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />

            {/* Live Box Color & Personalization Stamp Preview */}
            <div className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-3">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-2 text-xs text-white/90">
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white/70 shrink-0"
                    style={{ backgroundColor: boxColor.hex }}
                  />
                  <span>
                    {boxColor.name} Box · {branding}
                  </span>
                </div>
                <p className="mt-1 text-lg sm:text-xl font-bold text-white font-display truncate">
                  {engravedText.trim() || (activePreset?.name ?? 'Your Custom Gift Box')}
                </p>
              </div>
              {logoUrl && (
                <div className="w-12 h-12 rounded-lg bg-white/95 border border-white/60 p-1 shrink-0 shadow-sm">
                  <img src={logoUrl} alt="Uploaded logo" className="w-full h-full object-contain" />
                </div>
              )}
            </div>
          </div>

          {/* Box Contents Breakdown */}
          <div className="rounded-xl border border-zinc-200 bg-[#FAFAFA] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-zinc-900 font-display flex items-center gap-2">
                <Gift className="w-4 h-4 text-[#D9480F]" />
                Inside Your Box ({selectedItems.length} items)
              </p>
              <span className="text-xs font-medium text-emerald-700">Free gift box</span>
            </div>

            <div className="divide-y divide-zinc-200/80 text-xs">
              {selectedItems.map((item) => (
                <div key={item.id} className="py-2 flex items-center justify-between gap-2">
                  <span className="text-zinc-800">{item.name}</span>
                  <span className="font-mono tabular-nums text-zinc-600 shrink-0">
                    {formatINR(item.price)}
                  </span>
                </div>
              ))}
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-zinc-600">Hardbound Gift Box + Foam Insert</span>
                <span className="font-mono text-emerald-700 font-semibold">Included</span>
              </div>
            </div>

            <div className="pt-2 border-t border-zinc-200 flex items-baseline justify-between">
              <span className="text-xs font-medium text-zinc-600">Price per set (before GST)</span>
              <div className="text-right">
                <span className="font-mono text-lg font-bold text-zinc-900 tabular-nums">
                  {formatINR(unitPrice)}
                </span>
                {unitPrice < baseUnitPrice && (
                  <span className="ml-2 font-mono text-xs text-zinc-400 line-through tabular-nums">
                    {formatINR(baseUnitPrice)}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Step-by-Step Interactive Builder */}
        <div className="lg:col-span-7 space-y-8">
          <div>
            <p className="text-xs font-medium text-orange-700">Build Your Own Gift Box</p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-900 font-display">
              Customize Gift Set &amp; Joining Kit
            </h1>
            <p className="mt-1.5 text-sm text-zinc-600">
              Mix &amp; match items, add your company logo or recipient name, and unlock instant bulk discounts starting at 5 sets.
            </p>
          </div>

          {/* Step 1: Quick Presets */}
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-zinc-900 font-display">
              1. Pick a Starter Set (or customize items below)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {KIT_PRESETS.map((preset) => {
                const active = activePresetId === preset.id;
                const pSum = KIT_ITEMS.filter((i) => preset.itemIds.includes(i.id)).reduce(
                  (s, i) => s + i.price,
                  0
                );
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className={`rounded-xl border p-3.5 text-left transition-colors ${
                      active
                        ? 'border-[#D9480F] bg-orange-50/50'
                        : 'border-zinc-200 bg-white hover:border-zinc-400'
                    }`}
                  >
                    <p className="text-xs font-bold text-zinc-900 leading-snug">{preset.name}</p>
                    <p className="mt-1 text-[11px] text-zinc-500 leading-snug">{preset.subtitle}</p>
                    <p className="mt-2 font-mono text-xs font-semibold text-zinc-900 tabular-nums">
                      {formatINR(pSum)} / set
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Toggle Individual Items */}
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-zinc-900 font-display">
              2. Customize Items Inside Your Box
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {KIT_ITEMS.map((item) => {
                const checked = selectedIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleItem(item.id)}
                    className={`flex items-start justify-between gap-3 rounded-xl border p-3 text-left transition-colors min-h-[60px] ${
                      checked
                        ? 'border-zinc-900 bg-zinc-50'
                        : 'border-zinc-200 bg-white hover:border-zinc-400'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                          checked
                            ? 'bg-zinc-900 border-zinc-900 text-white'
                            : 'border-zinc-300 bg-white'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-900 leading-snug">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-zinc-500 leading-snug mt-0.5">
                          {item.detail}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-semibold text-zinc-800 tabular-nums shrink-0">
                      {formatINR(item.price)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 3: Box Color & Branding Method */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="space-y-2.5">
              <h2 className="text-sm font-bold text-zinc-900 font-display">
                3. Box Finish
              </h2>
              <div className="flex flex-wrap gap-2">
                {BOX_COLORS.map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => setBoxColor(c)}
                    title={c.name}
                    className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                      boxColor.name === c.name
                        ? 'border-zinc-900 bg-zinc-50 text-zinc-900'
                        : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-400'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                      style={{ backgroundColor: c.hex }}
                    />
                    {c.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <h2 className="text-sm font-bold text-zinc-900 font-display">
                4. Branding Style
              </h2>
              <div className="flex flex-wrap gap-2">
                {BRANDING_METHODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setBranding(m)}
                    className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                      branding === m
                        ? 'border-zinc-900 bg-zinc-900 text-white'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Step 5: Personalize Name / Company Logo */}
          <div className="rounded-xl border border-zinc-200 bg-[#FAFAFA] p-5 space-y-4">
            <h2 className="text-sm font-bold text-zinc-900 font-display">
              5. Add Name, Brand &amp; Logo
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Name / Company Text (optional)
                </label>
                <input
                  type="text"
                  maxLength={32}
                  value={engravedText}
                  onChange={(e) => setEngravedText(e.target.value)}
                  placeholder="e.g. Rohan Verma / Acme Studio"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900 min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Upload Logo / Artwork (PNG, JPG, SVG)
                </label>
                <div className="flex items-center gap-2">
                  <label className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 cursor-pointer min-h-[44px]">
                    {uploading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ImagePlus className="w-4 h-4 text-zinc-500" />
                    )}
                    <span className="truncate">
                      {logoFileName || (uploading ? 'Uploading...' : 'Choose Logo File')}
                    </span>
                    <input type="file" accept="image/*" className="hidden" onChange={handleUploadLogo} />
                  </label>
                  {logoUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setLogoUrl('');
                        setLogoFileName('');
                      }}
                      className="p-2.5 rounded-lg border border-zinc-300 bg-white text-zinc-500 hover:text-red-600 min-h-[44px]"
                      aria-label="Remove logo"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Special Instructions (individual names list, polo sizes, gift message)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Example: Polo sizes M×3, L×2 · Different name engraved on each diary"
                className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-zinc-900"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-800 cursor-pointer">
              <input
                type="checkbox"
                checked={requestProof}
                onChange={(e) => setRequestProof(e.target.checked)}
                className="rounded border-zinc-300"
              />
              Share free digital proof on my +91 WhatsApp before printing
            </label>
          </div>

          {/* Step 6: Quantity, Bulk Discount Table & Actions */}
          <div className="space-y-4">
            <div className="grid grid-cols-4 gap-2 text-center">
              {[
                { label: '1–4 sets', off: 'Standard', price: baseUnitPrice, active: quantity < 5 },
                { label: '5–19 sets', off: '10% off', price: Math.round(baseUnitPrice * 0.9), active: quantity >= 5 && quantity < 20 },
                { label: '20–49 sets', off: '18% off', price: Math.round(baseUnitPrice * 0.82), active: quantity >= 20 && quantity < 50 },
                { label: '50+ sets', off: '25% off', price: Math.round(baseUnitPrice * 0.75), active: quantity >= 50 },
              ].map((tier) => (
                <div
                  key={tier.label}
                  className={`rounded-lg border px-2 py-2.5 ${
                    tier.active ? 'border-[#D9480F] bg-orange-50/50' : 'border-zinc-200 bg-white'
                  }`}
                >
                  <p className="text-[11px] font-medium text-zinc-600">{tier.label}</p>
                  <p className="mt-0.5 font-mono text-xs font-bold text-zinc-900 tabular-nums">
                    {formatINR(tier.price)}
                  </p>
                  <p className="text-[10px] text-orange-700 font-medium">{tier.off}</p>
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="inline-flex items-center rounded-lg border border-zinc-300 bg-white self-start">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="p-3 text-zinc-700 hover:bg-zinc-100 rounded-l-lg min-h-[48px] min-w-[44px] flex items-center justify-center"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  className="w-16 text-center text-sm font-bold font-mono tabular-nums text-zinc-900 focus:outline-none"
                  aria-label="Quantity"
                />
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(500, q + 1))}
                  className="p-3 text-zinc-700 hover:bg-zinc-100 rounded-r-lg min-h-[48px] min-w-[44px] flex items-center justify-center"
                  aria-label="Increase quantity"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => handleSubmit(false)}
                className="flex-1 rounded-lg bg-[#D9480F] px-5 py-3 text-sm font-semibold text-white hover:bg-[#C2410C] transition-colors min-h-[48px]"
              >
                Add Custom Set to Cart · {formatINR(totalPrice)}
              </button>
              <button
                type="button"
                onClick={() => handleSubmit(true)}
                className="rounded-lg bg-zinc-900 px-5 py-3 text-sm font-semibold text-white hover:bg-zinc-800 transition-colors min-h-[48px]"
              >
                Buy Now
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 pt-1">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-zinc-400" />
                {savingsTotal > 0
                  ? `Bulk savings applied: ${formatINR(savingsTotal)} off`
                  : 'Free digital proof before dispatch · 18% GST invoice available'}
              </span>
              <button
                type="button"
                onClick={onOpenCorporate}
                className="font-semibold text-zinc-900 underline underline-offset-4 hover:text-[#D9480F]"
              >
                Need 50+ kits? Request GST Bulk Quote
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

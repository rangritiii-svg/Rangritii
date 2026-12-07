"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { ArtistPackage } from "@/lib/types";

const field =
  "w-full rounded-xl border border-cream-300 bg-white px-3 py-2.5 text-[15px] outline-none focus:border-rani-400";

type StylePrice = { id: string; price: number; unit: ArtistPackage["unit"] };

const newId = () => `p-${Math.random().toString(36).slice(2, 10)}`;

/** Artist's price list: one price for every style she offers (required), plus any
 *  extra packages (e.g. "Kids / simple palm"). Customers pick from these at booking
 *  time, so the total is known before they pay. Sent to the server as JSON. */
export function PackagesEditor({
  initial,
  styles,
}: {
  initial: ArtistPackage[];
  /** The styles the artist has ticked, in display order. */
  styles: { slug: string; name: string }[];
}) {
  const [stylePrices, setStylePrices] = useState<Record<string, StylePrice>>(() =>
    Object.fromEntries(
      initial.filter((p) => p.style).map((p) => [p.style as string, { id: p.id, price: p.price, unit: p.unit }])
    )
  );
  const [extras, setExtras] = useState<ArtistPackage[]>(initial.filter((p) => !p.style));

  const priceFor = (slug: string): StylePrice => stylePrices[slug] ?? { id: `p-style-${slug}`, price: 0, unit: "per_person" };
  const setStyle = (slug: string, patch: Partial<StylePrice>) =>
    setStylePrices((m) => ({ ...m, [slug]: { ...priceFor(slug), ...patch } }));
  const updateExtra = (i: number, patch: Partial<ArtistPackage>) =>
    setExtras((r) => r.map((row, j) => (j === i ? { ...row, ...patch } : row)));

  const payload: ArtistPackage[] = [
    ...styles.map((s) => {
      const p = priceFor(s.slug);
      return { id: p.id, name: s.name, price: p.price, unit: p.unit, style: s.slug };
    }),
    ...extras,
  ];

  return (
    <div className="rounded-2xl border border-cream-300 bg-white p-4">
      <p className="text-[15px] font-semibold text-ink-900">Your price list *</p>
      <p className="mt-0.5 text-sm text-ink-500">
        Add a price for every style you offer. Customers choose from these when they book, so they see the total
        up front.
      </p>
      <input type="hidden" name="packages" value={JSON.stringify(payload)} />

      {styles.length === 0 ? (
        <p className="mt-3 rounded-xl bg-cream-100 px-4 py-3 text-sm text-ink-500">
          Tick the styles you offer above — a price box appears here for each one.
        </p>
      ) : (
        <ul className="mt-3 space-y-3">
          {styles.map((s) => {
            const p = priceFor(s.slug);
            return (
              <li key={s.slug} className="grid grid-cols-[1fr_auto] items-center gap-2 rounded-xl bg-cream-100 p-3 sm:grid-cols-[1fr_120px_140px]">
                <p className="col-span-2 text-[15px] font-medium text-ink-900 sm:col-span-1">{s.name}</p>
                <input
                  aria-label={`Price for ${s.name} in rupees`}
                  type="number"
                  inputMode="numeric"
                  min={50}
                  step={50}
                  required
                  value={p.price || ""}
                  onChange={(e) => setStyle(s.slug, { price: Number(e.target.value) })}
                  placeholder="₹ price"
                  className={field}
                />
                <select
                  aria-label={`${s.name} charged`}
                  value={p.unit}
                  onChange={(e) => setStyle(s.slug, { unit: e.target.value as ArtistPackage["unit"] })}
                  className={field}
                >
                  <option value="per_person">per person</option>
                  <option value="per_event">per event</option>
                </select>
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-5 text-sm font-semibold text-ink-700">Extra packages (optional)</p>
      <ul className="mt-2 space-y-3">
        {extras.map((p, i) => (
          <li key={p.id} className="grid grid-cols-[1fr_auto] gap-2 rounded-xl bg-cream-100 p-3 sm:grid-cols-[1fr_120px_140px_auto]">
            <input
              aria-label="Package name"
              value={p.name}
              onChange={(e) => updateExtra(i, { name: e.target.value })}
              placeholder="e.g. Kids / simple palm"
              className={`${field} col-span-2 sm:col-span-1`}
            />
            <input
              aria-label="Price in rupees"
              type="number"
              inputMode="numeric"
              min={50}
              step={50}
              value={p.price || ""}
              onChange={(e) => updateExtra(i, { price: Number(e.target.value) })}
              placeholder="₹"
              className={field}
            />
            <select
              aria-label="Charged"
              value={p.unit}
              onChange={(e) => updateExtra(i, { unit: e.target.value as ArtistPackage["unit"] })}
              className={field}
            >
              <option value="per_person">per person</option>
              <option value="per_event">per event</option>
            </select>
            <button
              type="button"
              onClick={() => setExtras((r) => r.filter((_, j) => j !== i))}
              className="grid h-11 w-11 place-items-center rounded-xl text-ink-500 hover:bg-white hover:text-rani-700"
              aria-label={`Remove ${p.name || "package"}`}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
      {extras.length < 12 && (
        <button
          type="button"
          onClick={() => setExtras((r) => [...r, { id: newId(), name: "", price: 0, unit: "per_person" }])}
          className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-cream-300 px-4 py-2 text-sm font-semibold text-ink-700 hover:border-rani-300"
        >
          <Plus className="h-4 w-4" /> Add an extra package
        </button>
      )}
    </div>
  );
}

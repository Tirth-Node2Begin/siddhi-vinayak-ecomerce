"use client";

import type { ReactNode } from "react";
import { Controller, useFormContext, useWatch } from "react-hook-form";
import { ImageField } from "@/components/crm/image-field";
import { writeRupees } from "@/components/ui/money-input";
import type { AllSettings } from "@/lib/crm-api";
import { formatMoney } from "@/lib/format";
import { ORDER_STATUSES, STATES } from "@/shared/constants";
import { inclGst } from "@/shared/gst";
import { today } from "@/shared/schemas/purchase";
import {
  invoicePrefix,
  sampleInvoiceNumber,
  settingsSchemas,
  type SettingsForms,
  type SettingsKey,
} from "@/shared/schemas/settings";
import { ChoiceField, ReasonsField, SwitchField, TextAreaField, TextField } from "./fields";
import { SettingForm } from "./setting-form";

export const SECTIONS: Record<SettingsKey, string> = {
  company: "Company",
  invoice: "Invoice",
  pricing: "Pricing",
  delivery: "Delivery",
  payments: "Payments",
  orders: "Orders",
  retailers: "Retailers",
  website: "Website",
};

/** What each form starts with. A value from an older version can lack a field; that one starts empty. */
const FORMS: { [K in SettingsKey]: (settings: AllSettings) => SettingsForms[K] } = {
  company: ({ company: { value }, logoUrl }) => ({
    legalName: value.legalName ?? "",
    gstin: value.gstin ?? "",
    pan: value.pan ?? "",
    stateCode: value.stateCode ?? "",
    address: {
      line1: value.address?.line1 ?? "",
      line2: value.address?.line2 ?? "",
      city: value.address?.city ?? "",
      pincode: value.address?.pincode ?? "",
    },
    phone: value.phone?.replace("+91", "") ?? "",
    whatsapp: value.whatsapp?.replace("+91", "") ?? "",
    email: value.email ?? "",
    bank: {
      name: value.bank?.name ?? "",
      accountNumber: value.bank?.accountNumber ?? "",
      ifsc: value.bank?.ifsc ?? "",
      branch: value.bank?.branch ?? "",
    },
    logo: value.logoUploadId && logoUrl ? { uploadId: value.logoUploadId, url: logoUrl } : null,
  }),
  invoice: ({ invoice: { value } }) => ({
    prefix: value.prefix ?? "",
    footerNote: value.footerNote ?? "",
    terms: value.terms ?? "",
  }),
  pricing: ({ pricing: { value } }) => ({
    customerDisplay: value.customerDisplay ?? "INCL_GST",
    retailerDisplay: value.retailerDisplay ?? "PLUS_GST",
    allowedGstRatesBp: (value.allowedGstRatesBp ?? []).map((rate) => rate / 100).join(", "),
  }),
  delivery: ({ delivery: { value } }) => ({
    flatChargePaise: writeRupees(value.flatChargePaise ?? 0),
    freeAboveTaxablePaise: writeRupees(value.freeAboveTaxablePaise ?? 0),
    gstRateBp: value.gstRateBp === undefined ? "" : String(value.gstRateBp / 100),
    serviceablePincodePrefixes: (value.serviceablePincodePrefixes ?? []).join(", "),
  }),
  payments: ({ payments: { value } }) => ({
    onlineEnabled: value.onlineEnabled ?? false,
    codEnabled: value.codEnabled ?? false,
    codPincodePrefixes: (value.codPincodePrefixes ?? []).join(", "),
    paymentWindowMinutes: String(value.paymentWindowMinutes ?? ""),
  }),
  orders: ({ orders: { value } }) => ({
    buyerCanCancelUntil: value.buyerCanCancelUntil ?? "CONFIRMED",
    buyerCancelReasons: rows(value.buyerCancelReasons),
    staffCancelReasons: rows(value.staffCancelReasons),
    roundTotalToRupee: value.roundTotalToRupee ?? true,
  }),
  retailers: ({ retailers: { value } }) => ({ rejectReasons: rows(value.rejectReasons) }),
  website: ({ website: { value } }) => ({ heroProduct: value.heroProduct ?? "NEWEST" }),
};

const rows = (reasons: string[] | undefined) => (reasons ?? []).map((text) => ({ text }));

const STATE_OPTIONS = Object.entries(STATES)
  .map(([value, label]) => ({ value, label }))
  .sort((a, b) => a.label.localeCompare(b.label));

const DISPLAY_OPTIONS = [
  { value: "INCL_GST", label: "With GST in the price" },
  { value: "PLUS_GST", label: "Without GST, “+ GST” beside it" },
];

const HERO_OPTIONS = [
  { value: "NEWEST", label: "The newest product" },
  { value: "BEST_SELLER_DAY", label: "Most sold in the last 24 hours" },
  { value: "BEST_SELLER_WEEK", label: "Most sold in the last 7 days" },
  { value: "BEST_SELLER_MONTH", label: "Most sold in the last 30 days" },
  { value: "BEST_SELLER", label: "Most sold of all time" },
];

/** Short fields that belong together share a row when there is room. */
const Pair = ({ children }: { children: ReactNode }) => <div className="grid gap-5 sm:grid-cols-2">{children}</div>;

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="flex flex-col gap-5 border-t border-border pt-5">
    <h3 className="font-semibold">{title}</h3>
    {children}
  </section>
);

function GstinNote() {
  const gstin = useWatch<SettingsForms["company"], "gstin">({ name: "gstin" });
  if (gstin.trim()) return null;
  return (
    <p className="rounded-field bg-bg-muted p-3 text-sm">
      Without a GSTIN no order can be dispatched, because every dispatch makes a GST invoice. You can save the rest now
      and add it later.
    </p>
  );
}

function SampleNumber() {
  const prefix = useWatch<SettingsForms["invoice"], "prefix">({ name: "prefix" });
  if (!invoicePrefix.safeParse(prefix).success) return null;
  return (
    <p className="rounded-field bg-bg-muted p-3 text-sm">
      Example: <span className="font-mono">{sampleInvoiceNumber(prefix, today())}</span>. This is only an example, not
      the next number. The numbers go on from where they are, and invoices already made stay as they are.
    </p>
  );
}

function ChargeNote() {
  const [charge, rate] = useWatch<SettingsForms["delivery"], ["flatChargePaise", "gstRateBp"]>({
    name: ["flatChargePaise", "gstRateBp"],
  });
  const { flatChargePaise, gstRateBp } = settingsSchemas.delivery.shape;
  const paise = flatChargePaise.safeParse(charge);
  const gst = gstRateBp.safeParse(rate);
  if (!paise.success || !gst.success) return null;
  return (
    <p className="text-sm text-text-secondary">
      Buyer pays {formatMoney(inclGst(paise.data, gst.data))} incl. {gst.data / 100}% GST
    </p>
  );
}

function Logo(upload: { disabled: boolean; onWaiting: (waiting: boolean) => void }) {
  const { control } = useFormContext<SettingsForms["company"]>();
  return (
    <Controller
      control={control}
      name="logo"
      render={({ field, fieldState }) => (
        <ImageField
          {...upload}
          label="Logo"
          purpose="COMPANY_LOGO"
          value={field.value}
          onChange={field.onChange}
          error={fieldState.error?.message}
        />
      )}
    />
  );
}

const CODE = { autoCapitalize: "characters", spellCheck: false, className: "font-mono uppercase" } as const;
const PHONE = { type: "tel", inputMode: "numeric", before: "+91" } as const;

export function Section({ name, settings }: { name: SettingsKey; settings: AllSettings }) {
  const title = SECTIONS[name];
  switch (name) {
    case "company":
      return (
        <SettingForm
          {...{ name, title, settings }}
          schema={settingsSchemas[name]}
          formOf={FORMS[name]}
          note="Printed on invoices. Name, address, phone, WhatsApp and email also show on the website."
        >
          {(upload) => (
            <>
              <TextField name="legalName" label="Legal name" aria-required />
              <Pair>
                <TextField name="gstin" label="GSTIN" hint="15 letters and digits" {...CODE} />
                <TextField name="pan" label="PAN" hint="Characters 3 to 12 of the GSTIN" {...CODE} />
              </Pair>
              <GstinNote />
              <ChoiceField
                name="stateCode"
                label="State"
                hint="Decides between CGST + SGST and IGST"
                options={STATE_OPTIONS}
              />
              <Logo {...upload} />
              <Group title="Address and contact">
                <TextField name="address.line1" label="Address" hint="Building, street and area" aria-required />
                <TextField name="address.line2" label="Address, second line" />
                <Pair>
                  <TextField name="address.city" label="City" aria-required />
                  <TextField name="address.pincode" label="Pincode" inputMode="numeric" aria-required />
                </Pair>
                <Pair>
                  <TextField name="phone" label="Phone" {...PHONE} aria-required />
                  <TextField name="whatsapp" label="WhatsApp" {...PHONE} aria-required />
                </Pair>
                <TextField name="email" label="Email" type="email" aria-required />
              </Group>
              <Group title="Bank details">
                <p className="-mt-3 text-sm text-text-secondary">
                  Only on invoices and here. Fill in all four, or leave all empty.
                </p>
                <Pair>
                  <TextField name="bank.name" label="Bank" />
                  <TextField name="bank.branch" label="Branch" />
                </Pair>
                <Pair>
                  <TextField
                    name="bank.accountNumber"
                    label="Account number"
                    inputMode="numeric"
                    className="font-mono"
                  />
                  <TextField name="bank.ifsc" label="IFSC" {...CODE} />
                </Pair>
              </Group>
            </>
          )}
        </SettingForm>
      );
    case "invoice":
      return (
        <SettingForm {...{ name, title, settings }} schema={settingsSchemas[name]} formOf={FORMS[name]}>
          {() => (
            <>
              <TextField name="prefix" label="Number prefix" hint="1 to 4 letters or digits" {...CODE} aria-required />
              <SampleNumber />
              <TextAreaField name="footerNote" label="Footer note" hint="At the bottom of every invoice" />
              <TextAreaField name="terms" label="Terms" rows={6} />
            </>
          )}
        </SettingForm>
      );
    case "pricing":
      return (
        <SettingForm {...{ name, title, settings }} schema={settingsSchemas[name]} formOf={FORMS[name]}>
          {() => (
            <>
              <ChoiceField name="customerDisplay" label="Prices for customers" options={DISPLAY_OPTIONS} />
              <ChoiceField name="retailerDisplay" label="Prices for retailers" options={DISPLAY_OPTIONS} />
              <TextField
                name="allowedGstRatesBp"
                label="GST rates in %"
                hint="What a product can have, with commas between: 0, 5, 18, 40. A product keeps its rate when you remove it here."
                aria-required
              />
            </>
          )}
        </SettingForm>
      );
    case "delivery":
      return (
        <SettingForm {...{ name, title, settings }} schema={settingsSchemas[name]} formOf={FORMS[name]}>
          {() => (
            <>
              <TextField
                name="flatChargePaise"
                label="Delivery charge"
                hint="For one order, without GST"
                before="₹"
                inputMode="decimal"
                aria-required
              />
              <ChargeNote />
              <TextField name="gstRateBp" label="GST on delivery in %" inputMode="decimal" aria-required />
              <TextField
                name="freeAboveTaxablePaise"
                label="Free delivery from"
                hint="Orders of this value or more, without GST, are delivered free. With 0 every delivery is free."
                before="₹"
                inputMode="decimal"
                aria-required
              />
              <TextField
                name="serviceablePincodePrefixes"
                label="Pincodes we deliver to"
                hint="The first digits, with commas between: 394, 395. Empty means all of India."
              />
            </>
          )}
        </SettingForm>
      );
    case "payments":
      return (
        <SettingForm
          {...{ name, title, settings }}
          schema={settingsSchemas[name]}
          formOf={FORMS[name]}
          note="The keys of the payment provider are not here. They are in the server's configuration."
        >
          {() => (
            <>
              <SwitchField name="onlineEnabled" label="Online payment" />
              <TextField
                name="paymentWindowMinutes"
                label="Time to pay online, in minutes"
                hint="An order that isn't paid by then is cancelled. 10 to 1440."
                inputMode="numeric"
                aria-required
              />
              <SwitchField name="codEnabled" label="Cash on delivery" />
              <TextField
                name="codPincodePrefixes"
                label="Pincodes for cash on delivery"
                hint="The first digits, with commas between: 394, 395. Cash on delivery needs at least one."
              />
            </>
          )}
        </SettingForm>
      );
    case "orders":
      return (
        <SettingForm {...{ name, title, settings }} schema={settingsSchemas[name]} formOf={FORMS[name]}>
          {() => (
            <>
              <ChoiceField
                name="buyerCanCancelUntil"
                label="Buyers can cancel until the order is"
                options={(["PLACED", "CONFIRMED"] as const).map((value) => ({
                  value,
                  label: ORDER_STATUSES[value].label,
                }))}
              />
              <SwitchField name="roundTotalToRupee" label="Round the total to a whole rupee" />
              <ReasonsField
                name="buyerCancelReasons"
                label="Reasons for buyers"
                hint="What a buyer can choose when cancelling"
              />
              <ReasonsField
                name="staffCancelReasons"
                label="Reasons for staff"
                hint="What staff can choose when cancelling an order"
              />
            </>
          )}
        </SettingForm>
      );
    case "retailers":
      return (
        <SettingForm {...{ name, title, settings }} schema={settingsSchemas[name]} formOf={FORMS[name]}>
          {() => (
            <ReasonsField
              name="rejectReasons"
              label="Reasons for rejecting"
              hint="Staff choose from these, in this order, when they reject a retailer. The retailer reads them."
            />
          )}
        </SettingForm>
      );
    case "website":
      return (
        <SettingForm {...{ name, title, settings }} schema={settingsSchemas[name]} formOf={FORMS[name]}>
          {() => (
            <>
              <ChoiceField
                name="heroProduct"
                label="Product at the top of the home page"
                hint="The website changes it by itself when another product sells more or a newer one is published."
                options={HERO_OPTIONS}
              />
              <p className="rounded-field bg-bg-muted p-3 text-sm">
                Most sold means in the most orders, without cancelled and returned ones. If nothing was sold in that
                time, a longer time counts, and at last the newest product. A product that is sold out is passed over.
              </p>
            </>
          )}
        </SettingForm>
      );
  }
}

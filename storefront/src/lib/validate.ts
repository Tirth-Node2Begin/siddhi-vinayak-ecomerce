import { validGstin } from "./gstin";

/** Keeps the ten digits: "+91 98765-43210" and "098765 43210" both become "9876543210". */
export const cleanMobile = (raw: string) => raw.replace(/\D/g, "").replace(/^(?:91|0)(?=\d{10}$)/, "");

/**
 * One rule per field name, returning what to tell the person, or nothing when the value is fine.
 * The form runs them while someone types and again when it is sent. The API checks everything once more.
 */
export const RULES: Record<string, (value: string) => string | undefined> = {
  name: (v) => (/\p{L}.*\p{L}/u.test(v) && v.length <= 80 ? undefined : "Enter your full name."),
  mobile: (v) => {
    const digits = cleanMobile(v);
    if (digits.length !== 10) return "Enter a 10-digit mobile number.";
    return /^[6-9]/.test(digits) ? undefined : "Mobile numbers start with 6, 7, 8 or 9.";
  },
  email: (v) => (/^[^\s@]+@([a-z\d-]+\.)+[a-z]{2,}$/i.test(v) && v.length <= 200 ? undefined : "Enter an email like name@company.com."),
  password: (v) => (v.length >= 8 && v.length <= 200 ? undefined : "Use at least 8 characters."),
  business: (v) => (v ? undefined : "Enter the business name for the bill."),
  gstin: (v) => (validGstin(v.toUpperCase()) ? undefined : "This GSTIN isn't right. Check all 15 characters."),
  line: (v) => (v.length >= 5 && v.length <= 160 ? undefined : "Enter the building, street and area."),
  city: (v) => (v.length >= 2 && v.length <= 80 ? undefined : "Enter the city or town."),
  message: (v) => (v.length >= 5 ? undefined : "Write a few words about what you need."),
  pincode: (v) => (/^[1-9]\d{5}$/.test(v.replace(/\s/g, "")) ? undefined : "Enter a 6-digit pincode."),
};

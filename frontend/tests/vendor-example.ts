import type { Me, VendorDetail } from "@/lib/crm-api";
import type { PermissionKey } from "@/shared/permissions";

export const signedIn = (permissions: readonly PermissionKey[]): Me => ({
  id: "s1",
  name: "Test Clerk",
  role: "Test",
  permissions: [...permissions],
  mustChangePassword: false,
});

export const VENDOR: VendorDetail = {
  id: "50000000-0000-4000-8000-000000000001",
  name: "Test Cables",
  contactPerson: "Meera Test",
  mobile: "+919000000207",
  email: "sales@example.com",
  gstin: "27AAPFU0939F1ZV",
  addressLine1: "1 Test Road",
  city: "Surat",
  stateCode: "24",
  pincode: "395003",
  notes: "Closed on Sunday",
  isActive: true,
  createdAt: "2026-12-01T06:00:00.000Z",
  updatedAt: "2026-12-29T06:00:00.000Z",
  purchaseCount: 12,
  recentPurchases: [
    {
      id: "60000000-0000-4000-8000-000000000001",
      purchaseNumber: "PUR-000045",
      vendorInvoiceNumber: "INV-9",
      vendorInvoiceDate: "2026-12-26",
      status: "RECEIVED",
      totalPaise: 59000,
      receivedAt: "2026-12-27T06:00:00.000Z",
    },
  ],
};

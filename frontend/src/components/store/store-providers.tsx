"use client";

import { MotionProvider } from "@/components/motion/motion-provider";
import { SmoothScroll } from "@/components/motion/smooth-scroll";
import { CartProvider } from "@/hooks/use-cart";
import { CartDrawer } from "@/components/store/cart-drawer";

/** Client-side providers for store pages only (never the CRM). */
export function StoreProviders({ children }: { children: React.ReactNode }) {
  return (
    <MotionProvider>
      <SmoothScroll>
        <CartProvider>
          {children}
          <CartDrawer />
        </CartProvider>
      </SmoothScroll>
    </MotionProvider>
  );
}

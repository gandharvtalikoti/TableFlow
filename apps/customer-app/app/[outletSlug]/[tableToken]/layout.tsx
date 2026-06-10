"use client";

import { ToastProvider } from "../../../context/ToastContext";
import { CartProvider } from "../../../context/CartContext";
import { OfflineManager } from "../../../components/OfflineManager";

export default function SessionLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: { outletSlug: string; tableToken: string };
}) {
  return (
    <ToastProvider>
      <CartProvider token={params.tableToken}>
        <OfflineManager outletSlug={params.outletSlug} tableToken={params.tableToken} />
        {children}
      </CartProvider>
    </ToastProvider>
  );
}

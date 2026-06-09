"use client";

import { ToastProvider } from "../../../context/ToastContext";
import { CartProvider } from "../../../context/CartContext";

export default function SessionLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: { outletSlug: string; tableToken: string };
}) {
  return (
    <ToastProvider>
      <CartProvider token={params.tableToken}>{children}</CartProvider>
    </ToastProvider>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { startSession, ApiError } from "../lib/api";
import { saveSession, markCheckinStart } from "../lib/session";
import { useToast } from "../context/ToastContext";
import { Spinner } from "./Spinner";

interface Props {
  outletSlug: string;
  tableToken: string;
  restaurantName: string;
  logoUrl: string | null;
}

interface Errors {
  name?: string;
  phone?: string;
  email?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[6-9]\d{9}$/; // Indian 10-digit mobile

export function CheckInForm({ outletSlug, tableToken, restaurantName, logoUrl }: Props) {
  const router = useRouter();
  const toast = useToast();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [partySize, setPartySize] = useState(2);
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);

  function validate(): Errors {
    const next: Errors = {};
    if (name.trim().length < 2) next.name = "Please enter your name (min 2 characters)";
    if (!PHONE_RE.test(phone)) next.phone = "Enter a valid 10-digit mobile number";
    if (!EMAIL_RE.test(email)) next.email = "Enter a valid email address";
    return next;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      const data = await startSession({
        tableToken,
        name: name.trim(),
        phone,
        email: email.trim(),
        partySize,
      });
      saveSession(tableToken, {
        sessionId: data.sessionId,
        sessionToken: data.sessionToken,
        outletId: data.outletId,
        outletName: data.outletName,
        restaurantName,
        logoUrl,
        tableNumber: data.tableNumber,
      });
      markCheckinStart(tableToken); // TTI: QR check-in → menu visible
      router.replace(`/${outletSlug}/${tableToken}/menu`);
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Something went wrong. Please try again.";
      toast(message);
      setSubmitting(false);
    }
  }

  const fieldClass = (hasError: boolean) =>
    `w-full rounded-lg border px-3 py-3 text-base outline-none focus:ring-2 focus:ring-brand/40 ${
      hasError ? "border-red-500" : "border-neutral-300"
    }`;

  return (
    <form onSubmit={handleSubmit} noValidate className="flex w-full flex-col gap-4">
      <div>
        <label htmlFor="name" className="mb-1 block text-sm font-medium text-neutral-700">
          Name
        </label>
        <input
          id="name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your first name"
          autoComplete="given-name"
          className={fieldClass(Boolean(errors.name))}
        />
        {errors.name && <p className="mt-1 text-sm text-red-600">{errors.name}</p>}
      </div>

      <div>
        <label htmlFor="phone" className="mb-1 block text-sm font-medium text-neutral-700">
          Phone number
        </label>
        <input
          id="phone"
          type="tel"
          inputMode="numeric"
          value={phone}
          onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
          placeholder="10-digit mobile number"
          autoComplete="tel"
          className={fieldClass(Boolean(errors.phone))}
        />
        {errors.phone && <p className="mt-1 text-sm text-red-600">{errors.phone}</p>}
      </div>

      <div>
        <label htmlFor="email" className="mb-1 block text-sm font-medium text-neutral-700">
          Email
        </label>
        <input
          id="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="For your receipt"
          autoComplete="email"
          className={fieldClass(Boolean(errors.email))}
        />
        {errors.email && <p className="mt-1 text-sm text-red-600">{errors.email}</p>}
      </div>

      <div>
        <label htmlFor="party" className="mb-1 block text-sm font-medium text-neutral-700">
          How many people?
        </label>
        <select
          id="party"
          value={partySize}
          onChange={(e) => setPartySize(Number(e.target.value))}
          className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-3 text-base outline-none focus:ring-2 focus:ring-brand/40"
        >
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="mt-2 flex h-12 items-center justify-center gap-2 rounded-lg bg-brand text-base font-semibold text-white disabled:opacity-70"
      >
        {submitting ? <Spinner /> : "Start ordering"}
      </button>
    </form>
  );
}

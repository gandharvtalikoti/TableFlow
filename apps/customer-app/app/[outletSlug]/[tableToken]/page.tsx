import { resolveTable, ApiError, type ResolveData } from "../../../lib/api";
import { CheckInForm } from "../../../components/CheckInForm";

function Screen({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-neutral-50 px-5 py-8">
      <div className="w-full max-w-sm">{children}</div>
    </main>
  );
}

function ErrorState({ emoji, title, body }: { emoji: string; title: string; body: string }) {
  return (
    <Screen>
      <div className="flex flex-col items-center text-center">
        <span className="text-5xl">{emoji}</span>
        <h1 className="mt-4 text-xl font-bold text-neutral-900">{title}</h1>
        <p className="mt-2 text-sm text-neutral-500">{body}</p>
      </div>
    </Screen>
  );
}

export default async function CheckInPage({
  params,
}: {
  params: { outletSlug: string; tableToken: string };
}) {
  const { outletSlug, tableToken } = params;

  let data: ResolveData;
  try {
    data = await resolveTable(tableToken);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return (
        <ErrorState
          emoji="🚫"
          title="This QR code is not valid"
          body="Please scan the code on your table again, or ask our staff for help."
        />
      );
    }
    return (
      <ErrorState
        emoji="📶"
        title="Couldn't connect"
        body="We couldn't reach the restaurant right now. Please try again in a moment."
      />
    );
  }

  if (data.occupied) {
    return (
      <ErrorState
        emoji="🍽️"
        title="This table is already in use"
        body="A session is already active on this table. Please ask our staff if you need help."
      />
    );
  }

  return (
    <Screen>
      <div className="mb-8 flex flex-col items-center text-center">
        {data.restaurant.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={data.restaurant.logoUrl}
            alt={data.restaurant.name}
            width={72}
            height={72}
            className="h-[72px] w-[72px] rounded-2xl object-cover shadow-sm"
          />
        ) : (
          <span className="text-5xl">🍽️</span>
        )}
        <h1 className="mt-3 text-2xl font-bold text-neutral-900">{data.restaurant.name}</h1>
        <p className="mt-1 text-sm text-neutral-500">
          {data.outlet.name} · Table {data.table.tableNumber}
        </p>
      </div>

      <CheckInForm
        outletSlug={outletSlug}
        tableToken={tableToken}
        restaurantName={data.restaurant.name}
        logoUrl={data.restaurant.logoUrl}
      />
    </Screen>
  );
}

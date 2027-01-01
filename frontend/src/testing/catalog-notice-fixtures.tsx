import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { catalogNumber, catalogTournament, registration, payment } from "@/testing/catalog-notice-data";

export function CatalogNoticeProvider({ children }: { children: ReactNode }) {
  const [client] = useState(() => {
    const next = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
    next.setQueryData(["tournaments", 1, "registrations", catalogNumber, "owner", "catalog"], registration);
    next.setQueryData(["tournaments", 1, "registrations", catalogNumber, "payment", "catalog"], payment);
    next.setQueryData(["registration-upgrades", "catalog", 1, catalogNumber, "targets"], []);
    next.setQueryData(["registration-upgrades", "catalog", 1, catalogNumber, "requests"], []);
    next.setQueryData(["staff-registration", "catalog", "1", catalogNumber], { ...registration, parental_consent_required: true });
    next.setQueryData(["staff-registration-tournament", "catalog", "1"], catalogTournament);
    next.setQueryData(["payment-reviews", "catalog", "detail", catalogNumber, undefined], { documents: [], reviews: [] });
    next.setQueryData(["tournament-tags", "catalog", "1"], []);
    next.setQueryData(["staff-registration-tags", "catalog", "1", catalogNumber], []);
    return next;
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

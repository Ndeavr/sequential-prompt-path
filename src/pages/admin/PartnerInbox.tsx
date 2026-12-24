import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
export default function PartnerInbox() {
  const { data, isError, isLoading } = useQuery({
    queryKey: ["admin", "strategic-partnerships"],
    refetchInterval: 60000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("supplier_partnership_requests")
        .select(
          "id,created_at,company,first_name,last_name,email,message,status,locale",
        )
        .eq("is_synthetic", false)
        .like("message", "[Strategic] | %")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data;
    },
  });
  return (
    <details className="rounded-xl border p-3">
      <summary className="cursor-pointer font-semibold">
        Partenariats stratégiques · 100 dernières demandes
      </summary>
      {isError
        ? "Chargement impossible"
        : isLoading
          ? "…"
          : !data?.length
            ? "Aucune demande"
            : data.map((r) => (
                <article key={r.id} className="break-words border-t py-3">
                  <b>{r.company}</b> ·{" "}
                  {new Date(r.created_at).toLocaleDateString("fr-CA")} ·{" "}
                  {r.status} · {r.locale}
                  <p>{r.message?.slice(14)}</p>
                  {r.first_name} {r.last_name} ·{" "}
                  <a
                    className="underline"
                    href={
                      "mailto:" +
                      encodeURIComponent(r.email).replace("%40", "@")
                    }
                  >
                    {r.email}
                  </a>
                </article>
              ))}
    </details>
  );
}

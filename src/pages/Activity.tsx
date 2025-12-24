import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { BottomNav } from "@/components/BottomNav";
import { AvatarInitials } from "@/components/ui/avatar-initials";
import { Receipt, ArrowRightLeft } from "lucide-react";
import { format } from "date-fns";

export default function Activity() {
  const navigate = useNavigate();

  const { data: activities, isLoading } = useQuery({
    queryKey: ["activities"],
    queryFn: async () => {
      const { data: expenses } = await supabase
        .from("expenses")
        .select("*, paid_by_profile:profiles!expenses_paid_by_fkey(*), group:groups(name)")
        .order("created_at", { ascending: false })
        .limit(30);
      
      const { data: settlements } = await supabase
        .from("settlements")
        .select("*, payer:profiles!settlements_payer_id_fkey(*), payee:profiles!settlements_payee_id_fkey(*), group:groups(name)")
        .order("settled_at", { ascending: false })
        .limit(30);
      
      const all = [
        ...(expenses || []).map((e: any) => ({ type: "expense" as const, ...e, date: e.created_at })),
        ...(settlements || []).map((s: any) => ({ type: "settlement" as const, ...s, date: s.settled_at })),
      ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      return all.slice(0, 50);
    },
  });

  // Group activities by date
  const groupedActivities: Record<string, typeof activities> = {};
  activities?.forEach((activity) => {
    const dateKey = format(new Date(activity.date), "MMMM d, yyyy");
    if (!groupedActivities[dateKey]) groupedActivities[dateKey] = [];
    groupedActivities[dateKey]!.push(activity);
  });

  return (
    <div className="flex min-h-screen flex-col bg-background pb-16 md:pb-0">
      {/* Header */}
      <header className="bg-primary px-4 py-4 text-primary-foreground">
        <h1 className="text-lg font-bold">Activity</h1>
      </header>

      <main className="flex-1">
        {isLoading ? (
          <div className="space-y-0">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-center gap-4 bg-card px-4 py-4">
                <div className="h-10 w-10 animate-pulse rounded-full bg-muted" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-40 animate-pulse rounded bg-muted" />
                  <div className="h-3 w-24 animate-pulse rounded bg-muted" />
                </div>
              </div>
            ))}
          </div>
        ) : activities?.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
            <Receipt className="h-12 w-12 text-muted-foreground" />
            <p className="mt-4 font-semibold">No activity yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Expenses and settlements will appear here
            </p>
          </div>
        ) : (
          Object.entries(groupedActivities).map(([date, items]) => (
            <div key={date}>
              <div className="bg-muted px-4 py-2">
                <p className="text-sm font-medium text-muted-foreground">{date}</p>
              </div>
              <div className="divide-y divide-border">
                {items?.map((item: any, i: number) => (
                  <div key={i} className="flex items-center gap-4 bg-card px-4 py-4">
                    {item.type === "expense" ? (
                      <>
                        <AvatarInitials
                          name={item.paid_by_profile?.full_name || item.paid_by_profile?.email || "?"}
                          size="md"
                        />
                        <div className="flex-1">
                          <p className="font-semibold">{item.description}</p>
                          <p className="text-sm text-muted-foreground">
                            {item.paid_by_profile?.full_name || item.paid_by_profile?.email} paid • {item.group?.name}
                          </p>
                        </div>
                        <p className="font-semibold">₹{Number(item.amount).toFixed(2)}</p>
                      </>
                    ) : (
                      <>
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-success/10">
                          <ArrowRightLeft className="h-5 w-5 text-success" />
                        </div>
                        <div className="flex-1">
                          <p className="font-semibold">Payment</p>
                          <p className="text-sm text-muted-foreground">
                            {item.payer?.full_name || item.payer?.email} → {item.payee?.full_name || item.payee?.email}
                          </p>
                        </div>
                        <p className="font-semibold text-money-positive">
                          ₹{Number(item.amount).toFixed(2)}
                        </p>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </main>

      <BottomNav />
    </div>
  );
}
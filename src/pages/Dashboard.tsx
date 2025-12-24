import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BottomNav } from "@/components/BottomNav";
import { FAB } from "@/components/FAB";
import { AvatarInitials } from "@/components/ui/avatar-initials";
import { ChevronRight } from "lucide-react";
import type { Database } from "@/integrations/supabase/types";

type CurrencyType = Database["public"]["Enums"]["currency_type"];

const CURRENCIES: { value: CurrencyType; label: string; symbol: string }[] = [
  { value: "INR", label: "Indian Rupee", symbol: "₹" },
  { value: "USD", label: "US Dollar", symbol: "$" },
  { value: "EUR", label: "Euro", symbol: "€" },
  { value: "GBP", label: "British Pound", symbol: "£" },
  { value: "AUD", label: "Australian Dollar", symbol: "A$" },
  { value: "CAD", label: "Canadian Dollar", symbol: "C$" },
  { value: "JPY", label: "Japanese Yen", symbol: "¥" },
  { value: "SGD", label: "Singapore Dollar", symbol: "S$" },
];

export default function Dashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupCurrency, setNewGroupCurrency] = useState<CurrencyType>("INR");

  const { data: groups, isLoading: groupsLoading } = useQuery({
    queryKey: ["groups"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("groups")
        .select(`*, group_members(count)`)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const { data: balanceSummary } = useQuery({
    queryKey: ["balance-summary"],
    queryFn: async () => {
      if (!user) return { totalOwed: 0, totalOwing: 0 };

      const { data: splits } = await supabase
        .from("expense_splits")
        .select(`amount, expense:expenses(paid_by, group:groups(currency))`)
        .eq("user_id", user.id);

      const { data: paidExpenses } = await supabase
        .from("expenses")
        .select(`amount, expense_splits(amount)`)
        .eq("paid_by", user.id);

      const { data: settlementsReceived } = await supabase
        .from("settlements")
        .select("amount")
        .eq("payee_id", user.id);

      const { data: settlementsPaid } = await supabase
        .from("settlements")
        .select("amount")
        .eq("payer_id", user.id);

      let totalOwing = 0;
      splits?.forEach((split: any) => {
        if (split.expense?.paid_by !== user.id) {
          totalOwing += Number(split.amount);
        }
      });

      let totalOwed = 0;
      paidExpenses?.forEach((expense: any) => {
        const totalSplits = expense.expense_splits?.reduce((sum: number, s: any) => sum + Number(s.amount), 0) || 0;
        const userShare = expense.expense_splits?.find((s: any) => s.user_id === user.id)?.amount || 0;
        totalOwed += totalSplits - Number(userShare);
      });

      const received = settlementsReceived?.reduce((sum, s) => sum + Number(s.amount), 0) || 0;
      const paid = settlementsPaid?.reduce((sum, s) => sum + Number(s.amount), 0) || 0;

      totalOwed -= received;
      totalOwing -= paid;

      return { totalOwed: Math.max(0, totalOwed), totalOwing: Math.max(0, totalOwing) };
    },
    enabled: !!user,
  });

  const createGroupMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Not authenticated");
      const { data: group, error: groupError } = await supabase
        .from("groups")
        .insert({ name: newGroupName.trim(), currency: newGroupCurrency, created_by: user.id })
        .select()
        .single();
      if (groupError) throw groupError;

      const { error: memberError } = await supabase
        .from("group_members")
        .insert({ group_id: group.id, user_id: user.id });
      if (memberError) throw memberError;

      return group;
    },
    onSuccess: (group) => {
      queryClient.invalidateQueries({ queryKey: ["groups"] });
      setCreateDialogOpen(false);
      setNewGroupName("");
      toast({ title: "Group created!" });
      navigate(`/group/${group.id}`);
    },
    onError: (error) => {
      toast({ variant: "destructive", title: "Error", description: error.message });
    },
  });

  const netBalance = (balanceSummary?.totalOwed || 0) - (balanceSummary?.totalOwing || 0);

  return (
    <div className="flex min-h-screen flex-col bg-background pb-16 md:pb-0">
      {/* Header */}
      <header className="bg-primary px-4 pb-6 pt-4 text-primary-foreground">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold">SettleUp</h1>
        </div>
        <div className="mt-6 text-center">
          <p className="text-sm opacity-80">Overall, you</p>
          {netBalance === 0 ? (
            <p className="text-2xl font-bold">are all settled up</p>
          ) : netBalance > 0 ? (
            <>
              <p className="text-sm opacity-80">are owed</p>
              <p className="text-3xl font-bold">₹{netBalance.toFixed(2)}</p>
            </>
          ) : (
            <>
              <p className="text-sm opacity-80">owe</p>
              <p className="text-3xl font-bold">₹{Math.abs(netBalance).toFixed(2)}</p>
            </>
          )}
        </div>
        <div className="mt-4 flex justify-center gap-8 text-sm">
          <div className="text-center">
            <p className="opacity-70">you are owed</p>
            <p className="font-bold">₹{balanceSummary?.totalOwed.toFixed(2) || "0.00"}</p>
          </div>
          <div className="h-8 w-px bg-primary-foreground/30" />
          <div className="text-center">
            <p className="opacity-70">you owe</p>
            <p className="font-bold">₹{balanceSummary?.totalOwing.toFixed(2) || "0.00"}</p>
          </div>
        </div>
      </header>

      {/* Groups List */}
      <main className="flex-1">
        <div className="divide-y divide-border">
          {groupsLoading ? (
            <div className="space-y-0">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex items-center gap-4 bg-card px-4 py-4">
                  <div className="h-12 w-12 animate-pulse rounded-full bg-muted" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-32 animate-pulse rounded bg-muted" />
                    <div className="h-3 w-24 animate-pulse rounded bg-muted" />
                  </div>
                </div>
              ))}
            </div>
          ) : groups && groups.length > 0 ? (
            groups.map((group) => (
              <div
                key={group.id}
                className="flex cursor-pointer items-center gap-4 bg-card px-4 py-4 transition-colors hover:bg-muted/50 active:bg-muted"
                onClick={() => navigate(`/group/${group.id}`)}
              >
                <AvatarInitials name={group.name} size="lg" />
                <div className="flex-1">
                  <p className="font-semibold text-foreground">{group.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {(group as any).group_members?.[0]?.count || 1} member(s)
                  </p>
                </div>
                <ChevronRight className="h-5 w-5 text-muted-foreground" />
              </div>
            ))
          ) : (
            <div className="flex flex-col items-center justify-center bg-card px-4 py-16 text-center">
              <div className="mb-4 h-16 w-16 rounded-full bg-muted flex items-center justify-center">
                <span className="text-2xl">👥</span>
              </div>
              <p className="font-semibold">No groups yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Tap + to create your first group
              </p>
            </div>
          )}
        </div>
      </main>

      {/* FAB */}
      <FAB onClick={() => setCreateDialogOpen(true)} />

      {/* Bottom Nav */}
      <BottomNav />

      {/* Create Group Dialog */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create a group</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (newGroupName.trim()) createGroupMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-2">
              <Label htmlFor="group-name">Group name</Label>
              <Input
                id="group-name"
                placeholder="e.g., Goa Trip, Apartment"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="group-currency">Currency</Label>
              <Select
                value={newGroupCurrency}
                onValueChange={(value) => setNewGroupCurrency(value as CurrencyType)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CURRENCIES.map((currency) => (
                    <SelectItem key={currency.value} value={currency.value}>
                      {currency.symbol} {currency.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button type="submit" className="w-full" disabled={createGroupMutation.isPending}>
              {createGroupMutation.isPending ? "Creating..." : "Create"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
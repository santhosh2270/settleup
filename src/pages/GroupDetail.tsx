import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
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
import { ArrowLeft, Receipt, Settings, Copy, Check, X, Clock } from "lucide-react";
import type { Database } from "@/integrations/supabase/types";

type SplitType = Database["public"]["Enums"]["split_type"];

const CURRENCY_SYMBOLS: Record<string, string> = {
  INR: "₹", USD: "$", EUR: "€", GBP: "£", AUD: "A$", CAD: "C$", JPY: "¥", SGD: "S$",
};

const UPI_APPS = [
  { id: "gpay", name: "Google Pay", prefix: "gpay://upi/pay" },
  { id: "phonepe", name: "PhonePe", prefix: "phonepe://pay" },
  { id: "paytm", name: "Paytm", prefix: "paytmmp://pay" },
  { id: "bhim", name: "BHIM", prefix: "upi://pay" },
];

export default function GroupDetail() {
  const { groupId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [expenseDialogOpen, setExpenseDialogOpen] = useState(false);
  const [memberDialogOpen, setMemberDialogOpen] = useState(false);
  const [settleDialogOpen, setSettleDialogOpen] = useState(false);
  const [selectedBalance, setSelectedBalance] = useState<any>(null);
  const [payeeUpiId, setPayeeUpiId] = useState<string | null>(null);
  const [upiCopied, setUpiCopied] = useState(false);

  const [expenseDesc, setExpenseDesc] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [splitType, setSplitType] = useState<SplitType>("equal");
  const [memberEmail, setMemberEmail] = useState("");

  const { data: group } = useQuery({
    queryKey: ["group", groupId],
    queryFn: async () => {
      const { data, error } = await supabase.from("groups").select("*").eq("id", groupId).single();
      if (error) throw error;
      return data;
    },
  });

  const { data: members } = useQuery({
    queryKey: ["group-members", groupId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("group_members")
        .select("*, profile:safe_profiles(id, full_name, avatar_url)")
        .eq("group_id", groupId);
      if (error) throw error;
      return data;
    },
  });

  const { data: expenses } = useQuery({
    queryKey: ["expenses", groupId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("expenses")
        .select("*, paid_by_profile:safe_profiles!expenses_paid_by_fkey(id, full_name, avatar_url), expense_splits(*)")
        .eq("group_id", groupId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  // Query for pending invitations (group creators can see these)
  const { data: pendingInvitations } = useQuery({
    queryKey: ["group-invitations", groupId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("group_invitations")
        .select("*")
        .eq("group_id", groupId)
        .eq("status", "pending")
        .gt("expires_at", new Date().toISOString());
      if (error) throw error;
      return data;
    },
    enabled: !!group && group.created_by === user?.id,
  });

  // Mutation to revoke an invitation
  const revokeInvitationMutation = useMutation({
    mutationFn: async (invitationId: string) => {
      const { error } = await supabase
        .from("group_invitations")
        .delete()
        .eq("id", invitationId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["group-invitations", groupId] });
      toast({ title: "Invitation revoked" });
    },
  });

  const { data: balances } = useQuery({
    queryKey: ["balances", groupId],
    queryFn: async () => {
      if (!members || !expenses || !user) return [];
      
      const balanceMap: Record<string, Record<string, number>> = {};
      members.forEach((m: any) => {
        balanceMap[m.user_id] = {};
        members.forEach((n: any) => {
          if (m.user_id !== n.user_id) balanceMap[m.user_id][n.user_id] = 0;
        });
      });

      expenses?.forEach((expense: any) => {
        expense.expense_splits?.forEach((split: any) => {
          if (split.user_id !== expense.paid_by) {
            balanceMap[split.user_id][expense.paid_by] = (balanceMap[split.user_id][expense.paid_by] || 0) + Number(split.amount);
          }
        });
      });

      const simplified: any[] = [];
      const processed = new Set<string>();

      Object.keys(balanceMap).forEach((from) => {
        Object.keys(balanceMap[from]).forEach((to) => {
          const key = [from, to].sort().join("-");
          if (!processed.has(key)) {
            processed.add(key);
            const owes = balanceMap[from][to] || 0;
            const owed = balanceMap[to][from] || 0;
            const net = owes - owed;
            if (Math.abs(net) > 0.01) {
              const fromMember = members.find((m: any) => m.user_id === (net > 0 ? from : to));
              const toMember = members.find((m: any) => m.user_id === (net > 0 ? to : from));
              simplified.push({ from: fromMember, to: toMember, amount: Math.abs(net) });
            }
          }
        });
      });

      return simplified;
    },
    enabled: !!members && !!expenses,
  });

  const addExpenseMutation = useMutation({
    mutationFn: async () => {
      if (!user || !members) throw new Error("Not ready");
      const amount = parseFloat(expenseAmount);

      const { data: expense, error } = await supabase.from("expenses").insert({
        group_id: groupId!, description: expenseDesc, amount, paid_by: user.id, split_type: splitType,
      }).select().single();
      if (error) throw error;

      const splitAmount = amount / members.length;
      const splits = members.map((m: any) => ({ expense_id: expense.id, user_id: m.user_id, amount: splitAmount }));
      const { error: splitError } = await supabase.from("expense_splits").insert(splits);
      if (splitError) throw splitError;

      return expense;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["expenses", groupId] });
      queryClient.invalidateQueries({ queryKey: ["balances", groupId] });
      setExpenseDialogOpen(false);
      setExpenseDesc("");
      setExpenseAmount("");
      toast({ title: "Expense added!" });
    },
  });

  const sendInvitationMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Not authenticated");
      const { error } = await supabase.from("group_invitations").insert({
        group_id: groupId!,
        inviter_id: user.id,
        invitee_email: memberEmail.trim(),
      });
      if (error) {
        if (error.code === "23505") throw new Error("Invitation already sent to this email");
        throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["group-invitations", groupId] });
      setMemberDialogOpen(false);
      setMemberEmail("");
      toast({ title: "Invitation sent!", description: "The user will receive an invitation to join." });
    },
    onError: (error) => {
      toast({ variant: "destructive", title: "Error", description: error.message });
    },
  });

  // Fetch payee UPI ID using RPC when settle dialog opens
  useEffect(() => {
    const fetchPayeePaymentInfo = async () => {
      if (settleDialogOpen && selectedBalance?.to?.user_id && groupId) {
        try {
          const { data, error } = await supabase.rpc("get_payee_payment_info", {
            payee_user_id: selectedBalance.to.user_id,
            for_group_id: groupId,
          });
          if (!error && data && data.length > 0) {
            setPayeeUpiId(data[0].upi_id || null);
          } else {
            setPayeeUpiId(null);
          }
        } catch {
          setPayeeUpiId(null);
        }
        setUpiCopied(false);
      }
    };
    fetchPayeePaymentInfo();
  }, [settleDialogOpen, selectedBalance, groupId]);

  const handleCopyUpi = async () => {
    if (payeeUpiId) {
      await navigator.clipboard.writeText(payeeUpiId);
      setUpiCopied(true);
      toast({ title: "UPI ID copied!" });
      setTimeout(() => setUpiCopied(false), 2000);
    }
  };

  const handleSettle = async (app: typeof UPI_APPS[0]) => {
    if (!selectedBalance) return;

    try {
      // First, record the settlement in the database
      const { error } = await supabase.from("settlements").insert({
        group_id: groupId!,
        payer_id: user!.id,
        payee_id: selectedBalance.to.user_id,
        amount: selectedBalance.amount,
        upi_app: app.name,
      });

      if (error) throw error;

      // Only after successful DB write, redirect to UPI app
      const amount = selectedBalance.amount.toFixed(2);
      const note = encodeURIComponent(`SettleUp: ${group?.name}`);
      const upiAddress = payeeUpiId || "example@upi";
      const payeeName = encodeURIComponent(selectedBalance?.to?.profile?.full_name || "SettleUp");
      const upiUrl = `${app.prefix}?pa=${upiAddress}&pn=${payeeName}&am=${amount}&tn=${note}`;

      queryClient.invalidateQueries({ queryKey: ["balances", groupId] });
      setSettleDialogOpen(false);
      toast({ title: "Settlement recorded! Opening payment app..." });

      // Small delay to ensure toast is visible before redirect
      setTimeout(() => {
        window.location.href = upiUrl;
      }, 500);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Failed to record settlement",
        description: error.message || "Please try again",
      });
    }
  };

  const symbol = CURRENCY_SYMBOLS[group?.currency || "INR"];
  const userBalances = balances?.filter((b: any) => b.from?.user_id === user?.id || b.to?.user_id === user?.id) || [];

  return (
    <div className="flex min-h-screen flex-col bg-background pb-16 md:pb-0">
      {/* Header */}
      <header className="bg-primary px-4 pb-4 pt-4 text-primary-foreground">
        <div className="flex items-center justify-between">
          <button onClick={() => navigate("/dashboard")} className="p-1">
            <ArrowLeft className="h-6 w-6" />
          </button>
          <h1 className="text-lg font-bold">{group?.name}</h1>
          <button onClick={() => setMemberDialogOpen(true)} className="p-1">
            <Settings className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Balance Summary */}
      {userBalances.length > 0 && (
        <div className="border-b border-border bg-card px-4 py-3">
          {userBalances.map((balance: any, i: number) => {
            const isOwing = balance.from?.user_id === user?.id;
            const otherPerson = isOwing ? balance.to : balance.from;
            const name = otherPerson?.profile?.full_name || otherPerson?.profile?.email || "Someone";
            
            return (
              <div key={i} className="flex items-center justify-between py-2">
                <div className="flex items-center gap-3">
                  <AvatarInitials name={name} size="sm" />
                  <div>
                    {isOwing ? (
                      <p className="text-sm">
                        You owe <span className="font-semibold">{name}</span>
                      </p>
                    ) : (
                      <p className="text-sm">
                        <span className="font-semibold">{name}</span> owes you
                      </p>
                    )}
                    <p className={`text-lg font-bold ${isOwing ? "text-money-negative" : "text-money-positive"}`}>
                      {symbol}{balance.amount.toFixed(2)}
                    </p>
                  </div>
                </div>
                {isOwing && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-primary text-primary"
                    onClick={() => {
                      setSelectedBalance(balance);
                      setSettleDialogOpen(true);
                    }}
                  >
                    Settle up
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Expenses List */}
      <main className="flex-1">
        <div className="divide-y divide-border">
          {expenses?.length === 0 && (
            <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
              <Receipt className="h-12 w-12 text-muted-foreground" />
              <p className="mt-4 font-semibold">No expenses yet</p>
              <p className="mt-1 text-sm text-muted-foreground">Tap + to add your first expense</p>
            </div>
          )}
          {expenses?.map((expense: any) => {
            const paidByMe = expense.paid_by === user?.id;
            const myShare = expense.expense_splits?.find((s: any) => s.user_id === user?.id)?.amount || 0;
            const lentAmount = paidByMe ? Number(expense.amount) - Number(myShare) : 0;
            const borrowedAmount = !paidByMe ? Number(myShare) : 0;

            return (
              <div key={expense.id} className="flex items-center gap-4 bg-card px-4 py-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted">
                  <Receipt className="h-5 w-5 text-muted-foreground" />
                </div>
                <div className="flex-1">
                  <p className="font-semibold">{expense.description}</p>
                  <p className="text-sm text-muted-foreground">
                    {expense.paid_by_profile?.full_name || "User"} paid {symbol}{Number(expense.amount).toFixed(2)}
                  </p>
                </div>
                <div className="text-right">
                  {paidByMe && lentAmount > 0 ? (
                    <>
                      <p className="text-xs text-muted-foreground">you lent</p>
                      <p className="font-semibold text-money-positive">{symbol}{lentAmount.toFixed(2)}</p>
                    </>
                  ) : borrowedAmount > 0 ? (
                    <>
                      <p className="text-xs text-muted-foreground">you borrowed</p>
                      <p className="font-semibold text-money-negative">{symbol}{borrowedAmount.toFixed(2)}</p>
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground">not involved</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {/* FAB */}
      <FAB onClick={() => setExpenseDialogOpen(true)} />

      {/* Bottom Nav */}
      <BottomNav />

      {/* Add Expense Dialog */}
      <Dialog open={expenseDialogOpen} onOpenChange={setExpenseDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add an expense</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); addExpenseMutation.mutate(); }} className="space-y-4">
            <div className="space-y-2">
              <Label>Description</Label>
              <Input placeholder="What was it for?" value={expenseDesc} onChange={(e) => setExpenseDesc(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label>Amount ({symbol})</Label>
              <Input type="number" placeholder="0.00" value={expenseAmount} onChange={(e) => setExpenseAmount(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label>Split</Label>
              <Select value={splitType} onValueChange={(v) => setSplitType(v as SplitType)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="equal">Split equally</SelectItem>
                  <SelectItem value="exact">Exact amounts</SelectItem>
                  <SelectItem value="percentage">By percentage</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <p className="text-sm text-muted-foreground">
              Paid by you, split equally among {members?.length || 0} people
            </p>
            <Button type="submit" className="w-full" disabled={addExpenseMutation.isPending}>
              {addExpenseMutation.isPending ? "Adding..." : "Add expense"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Member Dialog */}
      <Dialog open={memberDialogOpen} onOpenChange={setMemberDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Group settings</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <h3 className="mb-2 font-semibold">Members</h3>
              <div className="space-y-2">
                {members?.map((member: any) => (
                  <div key={member.id} className="flex items-center gap-3 rounded-lg bg-muted p-3">
                    <AvatarInitials name={member.profile?.full_name || "User"} size="sm" />
                    <div>
                      <p className="font-medium">{member.profile?.full_name || "User"}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            
            {/* Pending Invitations Section */}
            {pendingInvitations && pendingInvitations.length > 0 && (
              <div>
                <h3 className="mb-2 font-semibold flex items-center gap-2">
                  <Clock className="h-4 w-4" />
                  Pending Invitations
                </h3>
                <div className="space-y-2">
                  {pendingInvitations.map((invitation: any) => (
                    <div key={invitation.id} className="flex items-center justify-between rounded-lg bg-muted/50 border border-border p-3">
                      <div>
                        <p className="font-medium text-sm">{invitation.invitee_email}</p>
                        <p className="text-xs text-muted-foreground">
                          Expires: {new Date(invitation.expires_at).toLocaleDateString()}
                        </p>
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        onClick={() => revokeInvitationMutation.mutate(invitation.id)}
                        disabled={revokeInvitationMutation.isPending}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
            
            <form onSubmit={(e) => { e.preventDefault(); sendInvitationMutation.mutate(); }} className="space-y-3">
              <Label>Invite by email</Label>
              <Input type="email" placeholder="friend@email.com" value={memberEmail} onChange={(e) => setMemberEmail(e.target.value)} required />
              <Button type="submit" className="w-full" disabled={sendInvitationMutation.isPending}>
                {sendInvitationMutation.isPending ? "Sending..." : "Send invitation"}
              </Button>
            </form>
          </div>
        </DialogContent>
      </Dialog>

      {/* Settle Dialog */}
      <Dialog open={settleDialogOpen} onOpenChange={setSettleDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Settle up</DialogTitle>
          </DialogHeader>
          <p className="text-center text-2xl font-bold">
            {symbol}{selectedBalance?.amount.toFixed(2)}
          </p>
          <p className="text-center text-sm text-muted-foreground">
            to {selectedBalance?.to?.profile?.full_name || selectedBalance?.to?.profile?.email}
          </p>
          
          {/* UPI ID with copy button */}
          {payeeUpiId && (
            <div className="mt-2 flex items-center justify-center gap-2 rounded-lg bg-muted p-3">
              <span className="text-sm font-medium break-all">{payeeUpiId}</span>
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8 shrink-0"
                onClick={handleCopyUpi}
              >
                {upiCopied ? (
                  <Check className="h-4 w-4 text-primary" />
                ) : (
                  <Copy className="h-4 w-4 text-muted-foreground" />
                )}
              </Button>
            </div>
          )}
          {!payeeUpiId && (
            <p className="mt-2 text-center text-xs text-muted-foreground">
              No UPI ID set by this user
            </p>
          )}
          
          <div className="mt-4 grid grid-cols-2 gap-3">
            {UPI_APPS.map((app) => (
              <Button key={app.id} variant="outline" onClick={() => handleSettle(app)} className="h-12">
                {app.name}
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
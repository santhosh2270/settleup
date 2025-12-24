import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { BottomNav } from "@/components/BottomNav";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Check, X, Mail, Clock } from "lucide-react";

export default function Invitations() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: invitations, isLoading } = useQuery({
    queryKey: ["my-invitations"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("group_invitations")
        .select("*, group:groups(name)")
        .eq("status", "pending")
        .gt("expires_at", new Date().toISOString());
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  const acceptMutation = useMutation({
    mutationFn: async (invitationId: string) => {
      const { data, error } = await supabase.rpc("accept_group_invitation", {
        invitation_id: invitationId,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-invitations"] });
      queryClient.invalidateQueries({ queryKey: ["groups"] });
      toast({ title: "Invitation accepted!", description: "You've joined the group." });
    },
    onError: (error) => {
      toast({ variant: "destructive", title: "Error", description: error.message });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: async (invitationId: string) => {
      const { data, error } = await supabase.rpc("reject_group_invitation", {
        invitation_id: invitationId,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-invitations"] });
      toast({ title: "Invitation declined" });
    },
    onError: (error) => {
      toast({ variant: "destructive", title: "Error", description: error.message });
    },
  });

  return (
    <div className="flex min-h-screen flex-col bg-background pb-16 md:pb-0">
      <header className="bg-primary px-4 py-4 text-primary-foreground">
        <h1 className="text-xl font-bold">Invitations</h1>
      </header>

      <main className="flex-1 p-4">
        {isLoading ? (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div key={i} className="h-32 animate-pulse rounded-lg bg-muted" />
            ))}
          </div>
        ) : invitations && invitations.length > 0 ? (
          <div className="space-y-4">
            {invitations.map((invitation: any) => (
              <Card key={invitation.id}>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Mail className="h-5 w-5" />
                    {invitation.group?.name || "Group Invitation"}
                  </CardTitle>
                  <CardDescription className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    Expires: {new Date(invitation.expires_at).toLocaleDateString()}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex gap-2">
                    <Button
                      className="flex-1"
                      onClick={() => acceptMutation.mutate(invitation.id)}
                      disabled={acceptMutation.isPending || rejectMutation.isPending}
                    >
                      <Check className="mr-2 h-4 w-4" />
                      Accept
                    </Button>
                    <Button
                      variant="outline"
                      className="flex-1"
                      onClick={() => rejectMutation.mutate(invitation.id)}
                      disabled={acceptMutation.isPending || rejectMutation.isPending}
                    >
                      <X className="mr-2 h-4 w-4" />
                      Decline
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <Mail className="h-12 w-12 text-muted-foreground" />
            <p className="mt-4 font-semibold">No pending invitations</p>
            <p className="mt-1 text-sm text-muted-foreground">
              When someone invites you to a group, it will appear here
            </p>
          </div>
        )}
      </main>

      <BottomNav />
    </div>
  );
}

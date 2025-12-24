import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BottomNav } from "@/components/BottomNav";
import { AvatarInitials } from "@/components/ui/avatar-initials";
import { LogOut, ChevronRight, Mail, Shield, CreditCard, Pencil, Check, X, User } from "lucide-react";
import { toast } from "sonner";

export default function Account() {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const [upiId, setUpiId] = useState<string>("");
  const [editingUpi, setEditingUpi] = useState(false);
  const [upiInput, setUpiInput] = useState("");
  const [displayName, setDisplayName] = useState<string>("");
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      fetchProfile();
    }
  }, [user]);

  const fetchProfile = async () => {
    const { data, error } = await supabase
      .from("profiles")
      .select("upi_id, full_name")
      .eq("id", user!.id)
      .maybeSingle();
    
    if (!error && data) {
      if (data.upi_id) {
        setUpiId(data.upi_id);
        setUpiInput(data.upi_id);
      }
      if (data.full_name) {
        setDisplayName(data.full_name);
        setNameInput(data.full_name);
      }
    }
  };
  const handleSaveUpi = async () => {
    if (!upiInput.trim()) {
      toast.error("Please enter a valid UPI ID");
      return;
    }

    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ upi_id: upiInput.trim() })
      .eq("id", user!.id);

    setSaving(false);
    if (error) {
      toast.error("Failed to save UPI ID");
    } else {
      setUpiId(upiInput.trim());
      setEditingUpi(false);
      toast.success("UPI ID saved successfully");
    }
  };

  const handleCancelUpiEdit = () => {
    setUpiInput(upiId);
    setEditingUpi(false);
  };

  const handleSaveName = async () => {
    if (!nameInput.trim()) {
      toast.error("Please enter a valid name");
      return;
    }

    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: nameInput.trim() })
      .eq("id", user!.id);

    setSaving(false);
    if (error) {
      toast.error("Failed to save name");
    } else {
      setDisplayName(nameInput.trim());
      setEditingName(false);
      toast.success("Display name saved");
    }
  };

  const handleCancelNameEdit = () => {
    setNameInput(displayName);
    setEditingName(false);
  };

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  return (
    <div className="flex min-h-screen flex-col bg-background pb-16 md:pb-0">
      {/* Header */}
      <header className="bg-primary px-4 py-4 text-primary-foreground">
        <h1 className="text-lg font-bold">Account</h1>
      </header>

      <main className="flex-1">
        {/* Profile Section */}
        <div className="flex flex-col items-center bg-card px-4 py-8">
          <AvatarInitials name={displayName || user?.email || "?"} size="lg" className="h-20 w-20 text-2xl" />
          <p className="mt-4 text-lg font-semibold">{displayName || user?.email}</p>
        </div>

        {/* Menu Items */}
        <div className="mt-2 divide-y divide-border">
          {/* Display Name Section */}
          <div className="flex items-center gap-4 bg-card px-4 py-4">
            <User className="h-5 w-5 text-muted-foreground" />
            <div className="flex-1">
              <p className="font-medium">Display Name</p>
              {editingName ? (
                <div className="mt-1 flex items-center gap-2">
                  <Input
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="Your name"
                    className="h-8 text-sm"
                  />
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 text-primary"
                    onClick={handleSaveName}
                    disabled={saving}
                  >
                    <Check className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 text-muted-foreground"
                    onClick={handleCancelNameEdit}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {displayName || "Not set"}
                </p>
              )}
            </div>
            {!editingName && (
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8"
                onClick={() => setEditingName(true)}
              >
                <Pencil className="h-4 w-4 text-muted-foreground" />
              </Button>
            )}
          </div>
          <div className="flex items-center gap-4 bg-card px-4 py-4">
            <Mail className="h-5 w-5 text-muted-foreground" />
            <div className="flex-1">
              <p className="font-medium">Email</p>
              <p className="text-sm text-muted-foreground">{user?.email}</p>
            </div>
          </div>

          {/* UPI ID Section */}
          <div className="flex items-center gap-4 bg-card px-4 py-4">
            <CreditCard className="h-5 w-5 text-muted-foreground" />
            <div className="flex-1">
              <p className="font-medium">UPI ID</p>
              {editingUpi ? (
                <div className="mt-1 flex items-center gap-2">
                  <Input
                    value={upiInput}
                    onChange={(e) => setUpiInput(e.target.value)}
                    placeholder="yourname@upi"
                    className="h-8 text-sm"
                  />
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 text-primary"
                    onClick={handleSaveUpi}
                    disabled={saving}
                  >
                    <Check className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 text-muted-foreground"
                    onClick={handleCancelUpiEdit}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground break-all">
                  {upiId || "Not set"}
                </p>
              )}
            </div>
            {!editingUpi && (
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8 shrink-0"
                onClick={() => setEditingUpi(true)}
              >
                <Pencil className="h-4 w-4 text-muted-foreground" />
              </Button>
            )}
          </div>

          <div className="flex items-center gap-4 bg-card px-4 py-4">
            <Shield className="h-5 w-5 text-muted-foreground" />
            <div className="flex-1">
              <p className="font-medium">Privacy</p>
              <p className="text-sm text-muted-foreground">Your data is secure</p>
            </div>
            <ChevronRight className="h-5 w-5 text-muted-foreground" />
          </div>
        </div>

        {/* Sign Out */}
        <div className="mt-4 px-4">
          <Button
            variant="outline"
            className="w-full gap-2 border-destructive text-destructive hover:bg-destructive hover:text-destructive-foreground"
            onClick={handleSignOut}
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </Button>
        </div>

        {/* Footer */}
        <div className="mt-8 text-center">
          <p className="text-sm text-muted-foreground">SettleUp v1.0</p>
          <p className="text-xs text-muted-foreground">Made with ❤️</p>
        </div>
      </main>

      <BottomNav />
    </div>
  );
}
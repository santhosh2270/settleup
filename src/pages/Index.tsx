import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { ArrowRight, Users, Receipt, CreditCard, TrendingUp } from "lucide-react";

export default function Index() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (user) {
    navigate("/dashboard");
    return null;
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Hero Section */}
      <header className="bg-gradient-hero text-primary-foreground">
        <nav className="container flex h-16 items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-foreground/20">
              <span className="text-lg font-bold">S</span>
            </div>
            <span className="text-xl font-bold">SettleUp</span>
          </div>
          <Button
            variant="secondary"
            onClick={() => navigate("/auth")}
            className="gap-2"
          >
            Get Started
            <ArrowRight className="h-4 w-4" />
          </Button>
        </nav>

        <div className="container py-20 text-center">
          <h1 className="animate-fade-in text-4xl font-bold tracking-tight sm:text-5xl md:text-6xl">
            Split expenses,
            <br />
            <span className="text-primary-foreground/90">not friendships</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl animate-fade-in text-lg text-primary-foreground/80 [animation-delay:100ms]">
            Keep track of shared expenses with friends and family. Know who owes
            whom, and settle up with UPI in seconds.
          </p>
          <div className="mt-10 animate-fade-in [animation-delay:200ms]">
            <Button
              size="xl"
              variant="secondary"
              onClick={() => navigate("/auth")}
              className="gap-2"
            >
              Start Splitting
              <ArrowRight className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </header>

      {/* Features Section */}
      <section className="container py-20">
        <div className="text-center">
          <h2 className="text-3xl font-bold tracking-tight">
            Expense sharing made simple
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground">
            Whether it's a trip, dinner, or monthly bills — SettleUp keeps
            everyone on the same page.
          </p>
        </div>

        <div className="mt-16 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <FeatureCard
            icon={<Users className="h-6 w-6" />}
            title="Create Groups"
            description="Organize expenses by trip, apartment, event, or any shared activity."
          />
          <FeatureCard
            icon={<Receipt className="h-6 w-6" />}
            title="Split Any Way"
            description="Equal splits, exact amounts, or percentages — you choose how to divide."
          />
          <FeatureCard
            icon={<TrendingUp className="h-6 w-6" />}
            title="Track Balances"
            description="See who owes whom at a glance with simplified debt calculations."
          />
          <FeatureCard
            icon={<CreditCard className="h-6 w-6" />}
            title="UPI Settlements"
            description="Settle up instantly using Google Pay, PhonePe, Paytm, or BHIM."
          />
        </div>
      </section>

      {/* CTA Section */}
      <section className="bg-muted">
        <div className="container py-16 text-center">
          <h2 className="text-2xl font-bold">Ready to simplify your expenses?</h2>
          <p className="mt-2 text-muted-foreground">
            Join thousands of users managing shared expenses effortlessly.
          </p>
          <Button
            size="lg"
            className="mt-8 gap-2"
            onClick={() => navigate("/auth")}
          >
            Create Free Account
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border bg-card">
        <div className="container flex h-16 items-center justify-between text-sm text-muted-foreground">
          <span>© 2024 SettleUp. All rights reserved.</span>
          <span>Made with care for fair splitting</span>
        </div>
      </footer>
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-6 shadow-card transition-all duration-200 hover:shadow-elevated">
      <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10 text-primary">
        {icon}
      </div>
      <h3 className="mt-4 font-semibold">{title}</h3>
      <p className="mt-2 text-sm text-muted-foreground">{description}</p>
    </div>
  );
}

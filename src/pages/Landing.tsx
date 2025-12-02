import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Building2, Users, CreditCard, Calendar, FileText, Star, Settings, Layout } from "lucide-react";
import { Link } from "react-router-dom";

const Landing = () => {
  const features = [
    {
      icon: Users,
      title: "Member Management",
      description: "Complete member profiles with family relationships, yahrzeit tracking, and custom tags"
    },
    {
      icon: CreditCard,
      title: "Payments & Invoicing",
      description: "Automated billing, online payments, subscriptions, and multi-campaign fundraising"
    },
    {
      icon: Calendar,
      title: "Events & Programs",
      description: "Manage shul events, programs, and custom registration forms"
    },
    {
      icon: Star,
      title: "Gabbai Tools",
      description: "Aliyos tracking, kibbudim management, and seating chart organization"
    },
    {
      icon: FileText,
      title: "Custom Forms",
      description: "Build dynamic forms for any purpose with conditional logic"
    },
    {
      icon: Layout,
      title: "Website CMS",
      description: "Manage your shul's public website with integrated content management"
    },
    {
      icon: Settings,
      title: "Role-Based Access",
      description: "Granular permissions for admins, gabbaim, accountants, and members"
    },
    {
      icon: Building2,
      title: "Multi-Tenant",
      description: "Each shul gets its own secure space, domain, and complete data isolation"
    }
  ];

  return (
    <div className="min-h-screen bg-gradient-hero">
      {/* Header */}
      <header className="border-b border-border bg-background/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Building2 className="h-8 w-8 text-primary" />
            <h1 className="text-2xl font-bold text-primary">ShulGenius</h1>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/auth">
              <Button variant="ghost">Sign In</Button>
            </Link>
            <Link to="/auth?mode=signup">
              <Button className="bg-gradient-primary shadow-elegant hover:shadow-glow transition-all">
                Get Started
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="container mx-auto px-4 py-20 md:py-32">
        <div className="max-w-4xl mx-auto text-center animate-fade-in">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-accent/10 border border-accent/20 mb-6">
            <Star className="h-4 w-4 text-accent" />
            <span className="text-sm font-medium text-accent-foreground">
              The Complete Synagogue Management Platform
            </span>
          </div>
          <h2 className="text-5xl md:text-6xl font-bold mb-6 text-foreground">
            Modern Tools for
            <span className="block mt-2 bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
              Timeless Communities
            </span>
          </h2>
          <p className="text-xl text-muted-foreground mb-8 max-w-2xl mx-auto">
            Everything your synagogue needs in one elegant platform. Member management, billing, events, 
            gabbai tools, and more—all with multi-tenant architecture and custom domains.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link to="/auth?mode=signup">
              <Button size="lg" className="bg-gradient-primary shadow-elegant hover:shadow-glow transition-all text-lg px-8">
                Start Your Free Trial
              </Button>
            </Link>
            <Button size="lg" variant="outline" className="text-lg px-8">
              Watch Demo
            </Button>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section className="container mx-auto px-4 py-20 bg-background/50">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12">
            <h3 className="text-3xl font-bold mb-4">Everything You Need</h3>
            <p className="text-muted-foreground text-lg">
              Powerful features designed specifically for synagogue administration
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature, index) => {
              const Icon = feature.icon;
              return (
                <Card 
                  key={index} 
                  className="p-6 hover:shadow-elegant transition-all duration-300 animate-fade-in border-border/50"
                  style={{ animationDelay: `${index * 0.1}s` }}
                >
                  <div className="h-12 w-12 rounded-lg bg-primary/10 flex items-center justify-center mb-4">
                    <Icon className="h-6 w-6 text-primary" />
                  </div>
                  <h4 className="font-semibold mb-2 text-card-foreground">{feature.title}</h4>
                  <p className="text-sm text-muted-foreground">{feature.description}</p>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="container mx-auto px-4 py-20">
        <Card className="max-w-4xl mx-auto p-12 text-center bg-gradient-primary border-0 shadow-elegant">
          <h3 className="text-3xl font-bold mb-4 text-primary-foreground">
            Ready to Transform Your Shul Management?
          </h3>
          <p className="text-primary-foreground/90 text-lg mb-8">
            Join hundreds of synagogues using ShulGenius to simplify operations and engage their communities.
          </p>
          <Link to="/auth?mode=signup">
            <Button size="lg" variant="secondary" className="text-lg px-8 shadow-glow">
              Get Started Today
            </Button>
          </Link>
        </Card>
      </section>

      {/* Footer */}
      <footer className="border-t border-border bg-background/50 py-8">
        <div className="container mx-auto px-4 text-center text-muted-foreground">
          <p>&copy; 2025 ShulGenius. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
};

export default Landing;

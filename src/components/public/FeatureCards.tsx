import { Link } from "react-router-dom";
import { Calendar, Heart, User, FileText, LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

interface Feature {
  to: string;
  icon: LucideIcon;
  title: string;
  description: string;
  show: boolean;
}

interface FeatureCardsProps {
  slug: string;
  donationsEnabled: boolean;
  membershipEnabled: boolean;
}

export function FeatureCards({ slug, donationsEnabled, membershipEnabled }: FeatureCardsProps) {
  const features: Feature[] = [
    {
      to: `/s/${slug}/schedule`,
      icon: Calendar,
      title: "Davening Schedule",
      description: "View our minyan times and daily zmanim for all services.",
      show: true,
    },
    {
      to: `/s/${slug}/donate`,
      icon: Heart,
      title: "Support Our Shul",
      description: "Make a donation and help sustain our community programs.",
      show: donationsEnabled,
    },
    {
      to: `/s/${slug}/login`,
      icon: User,
      title: "Member Portal",
      description: "Access your account, view balances, and manage membership.",
      show: membershipEnabled,
    },
    {
      to: `/s/${slug}/forms`,
      icon: FileText,
      title: "Forms & Registration",
      description: "Submit forms, register for events, and sign up for programs.",
      show: true,
    },
  ].filter(f => f.show);

  return (
    <section className="py-20 px-4 relative">
      <div className="absolute inset-0 bg-grid-pattern-subtle opacity-30" />

      <div className="container mx-auto relative z-10">
        {/* Section header */}
        <div className="text-center mb-12">
          <span className="inline-block text-primary text-sm font-medium uppercase tracking-wider mb-2">
            Quick Access
          </span>
          <h2 className="text-3xl md:text-4xl font-bold text-foreground">
            Everything You Need
          </h2>
        </div>

        {/* Feature cards - centered flex layout */}
        <div className="flex flex-wrap justify-center gap-6 max-w-6xl mx-auto">
          {features.map((feature, index) => (
            <Link
              key={feature.to}
              to={feature.to}
              className="group flex-1 min-w-[280px] max-w-[350px]"
              style={{ animationDelay: `${index * 0.1}s` }}
            >
              <Card className="h-full bg-card/50 backdrop-blur-sm border-border/50 hover:border-primary/50 transition-all duration-300 hover:shadow-lg hover:shadow-primary/10 group-hover:-translate-y-1">
                <CardContent className="p-6">
                  <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mb-4 group-hover:bg-primary/20 transition-colors">
                    <feature.icon className="h-6 w-6 text-primary" />
                  </div>
                  <h3 className="text-lg font-semibold text-foreground mb-2 group-hover:text-primary transition-colors">
                    {feature.title}
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {feature.description}
                  </p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

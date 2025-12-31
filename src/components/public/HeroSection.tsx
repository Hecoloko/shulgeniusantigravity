import { Link } from "react-router-dom";
import { ArrowRight, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

interface HeroSectionProps {
  shulName: string;
  tagline: string;
  slug: string;
  donationsEnabled: boolean;
}

export function HeroSection({ shulName, tagline, slug, donationsEnabled }: HeroSectionProps) {
  return (
    <section className="relative min-h-[90vh] flex flex-col items-center justify-center px-4 overflow-hidden bg-background">
      {/* Grid background pattern */}
      <div className="absolute inset-0 bg-grid-pattern opacity-40" />

      {/* Subtle top gradient */}
      <div className="absolute inset-0 bg-gradient-to-b from-secondary/50 via-transparent to-background pointer-events-none" />

      {/* Holy Glow effect */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[600px] bg-accent/5 rounded-full blur-[120px] pointer-events-none" />

      <div className="relative z-10 text-center max-w-4xl mx-auto">
        {/* Badge pill */}
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-border bg-white/80 backdrop-blur-sm shadow-sm mb-8 animate-fade-in">
          <Sparkles className="h-4 w-4 text-accent" />
          <span className="text-sm font-medium text-muted-foreground uppercase tracking-wide">Welcome to our community</span>
        </div>

        {/* Main heading */}
        <h1 className="text-5xl md:text-7xl lg:text-8xl font-bold tracking-tight mb-6 animate-fade-in-up text-primary font-serif">
          {shulName}
        </h1>

        {/* Tagline */}
        <p className="text-2xl md:text-3xl lg:text-4xl font-serif italic text-muted-foreground mb-8 animate-fade-in-up" style={{ animationDelay: "0.1s" }}>
          {tagline}
        </p>

        {/* Description */}
        <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto mb-10 animate-fade-in-up leading-relaxed" style={{ animationDelay: "0.2s" }}>
          Join us for prayer, learning, and community.
          Experience the warmth and tradition of our congregation.
        </p>

        {/* CTA Buttons */}
        <div className="flex flex-col sm:flex-row gap-4 justify-center animate-fade-in-up" style={{ animationDelay: "0.3s" }}>
          <Link to={`/s/${slug}/schedule`}>
            <Button size="lg" className="w-full sm:w-auto group bg-primary text-primary-foreground hover:bg-primary/90 px-8 h-12 shadow-lg">
              View Schedule
              <ArrowRight className="ml-2 h-4 w-4 group-hover:translate-x-1 transition-transform" />
            </Button>
          </Link>
          {donationsEnabled && (
            <Link to={`/s/${slug}/donate`}>
              <Button size="lg" variant="outline" className="w-full sm:w-auto border-accent text-accent-foreground hover:bg-accent/10 px-8 h-12 shadow-sm">
                Make a Donation
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* Bottom gradient fade */}
      <div className="absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-background to-transparent" />
    </section>
  );
}

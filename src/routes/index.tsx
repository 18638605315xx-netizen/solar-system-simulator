import { createFileRoute } from "@tanstack/react-router";
import { Hud } from "@/components/solar/hud";
import { LoadScreen } from "@/components/solar/loader";
import { SolarScene } from "@/components/solar/scene";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return (
    <main className="app">
      <SolarScene />
      <Hud />
      <LoadScreen />
    </main>
  );
}

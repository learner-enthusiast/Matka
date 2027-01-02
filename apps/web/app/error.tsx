"use client";
import { Brand } from "./Brand";
import Broken from "./Broken";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="border-b border-border">
        <div className="shell flex h-16 items-center">
          <Brand />
        </div>
      </header>
      <main className="shell grid flex-1 place-items-center">
        <Broken retry={retry} />
      </main>
    </div>
  );
}

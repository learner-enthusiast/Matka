"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserButton } from "@clerk/nextjs";
import {
  ActivityIcon,
  BotIcon,
  ChartColumnIcon,
  LaptopIcon,
  MessageCircleQuestionMarkIcon,
} from "lucide-react";
import {
  ACTIVITY_PATH,
  AGENTS_PATH,
  DEVICE_ACTIVATE_PATH,
  DEVICES_PATH,
  SESSIONS_PATH,
} from "@matka/protocol";
import { DASHBOARD_PATH } from "@/lib/site";
import { buttonVariants } from "@/components/ui/button";

const pages = [
  [DASHBOARD_PATH, "Dashboard", "Dashboard", ChartColumnIcon],
  [SESSIONS_PATH, "Sessions", "Sessions", MessageCircleQuestionMarkIcon],
  [ACTIVITY_PATH, "Activity", "Activity", ActivityIcon],
  [DEVICES_PATH, "Devices", "Devices", LaptopIcon],
  [AGENTS_PATH, "Connected agents", "Connected", BotIcon],
] as const;

/** Marks the page itself, and the section that a deeper page belongs to. */
const useCurrent = () => {
  const here = usePathname();
  return (path: string) =>
    here === path ? "page" : here.startsWith(`${path}/`) ? "true" : undefined;
};

export function MainNav() {
  const current = useCurrent();
  return (
    <nav aria-label="Main" className="hidden h-full md:flex">
      {pages.map(([path, name]) => (
        <Link
          key={path}
          href={path}
          aria-current={current(path)}
          className="relative inline-flex items-center px-3 font-medium text-muted-foreground transition-colors after:absolute after:inset-x-3 after:-bottom-px after:h-[3px] after:origin-left after:scale-x-0 after:bg-ask after:transition-transform after:duration-200 hover:text-foreground aria-[current]:text-foreground aria-[current]:after:scale-x-100 lg:px-4 lg:after:inset-x-4"
        >
          {name}
        </Link>
      ))}
    </nav>
  );
}

export function Account() {
  const current = useCurrent();
  return (
    <div className="ml-auto flex items-center gap-3">
      <Link
        href={DEVICE_ACTIVATE_PATH}
        aria-current={current(DEVICE_ACTIVATE_PATH)}
        className={buttonVariants({
          variant: "outline",
          size: "sm",
          className: "max-lg:hidden",
        })}
      >
        Pair a machine
      </Link>
      {/* Clerk draws it later, so its place is kept. */}
      <span className="grid size-10 place-items-center">
        <UserButton />
      </span>
    </div>
  );
}

/** The same pages within reach of a thumb. */
export function TabBar() {
  const current = useCurrent();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {pages.map(([path, , short, Icon]) => (
        <Link
          key={path}
          href={path}
          aria-current={current(path)}
          className="relative flex h-16 flex-col items-center justify-center gap-1 text-[0.8125rem] max-[22rem]:text-xs leading-5 font-medium text-muted-foreground -outline-offset-2 before:absolute before:inset-x-5 before:top-0 before:h-[3px] before:origin-center before:scale-x-0 before:bg-ask before:transition-transform before:duration-200 aria-[current]:text-foreground aria-[current]:before:scale-x-100"
        >
          <Icon aria-hidden className="size-5" />
          {short}
        </Link>
      ))}
    </nav>
  );
}

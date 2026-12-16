"use client";

import { useEffect, useRef, type ComponentType, type CSSProperties, type ReactNode, type Ref } from "react";
import { cn } from "@/lib/utils";
// AnimateIcons (https://animateicons.in), versión animada de los iconos de lucide.
// Cada icono desde su propio fichero: importar «@animateicons/react/lucide» cargaría los 999.
import { ArrowDownToLineIcon } from "@animateicons/react/lucide/arrow-down-to-line-icon";
import { ArrowLeftRightIcon } from "@animateicons/react/lucide/arrow-left-right-icon";
import { ArrowUpDownIcon } from "@animateicons/react/lucide/arrow-up-down-icon";
import { ArrowUpFromLineIcon } from "@animateicons/react/lucide/arrow-up-from-line-icon";
import { BookOpenTextIcon } from "@animateicons/react/lucide/book-open-text-icon";
import { CalculatorIcon } from "@animateicons/react/lucide/calculator-icon";
import { CalendarDaysIcon } from "@animateicons/react/lucide/calendar-days-icon";
import { CarIcon } from "@animateicons/react/lucide/car-icon";
import { ChartColumnBigIcon } from "@animateicons/react/lucide/chart-column-big-icon";
import { ChartNoAxesColumnIcon } from "@animateicons/react/lucide/chart-no-axes-column-icon";
import { CircleCheckIcon } from "@animateicons/react/lucide/circle-check-icon";
import { CoinsIcon } from "@animateicons/react/lucide/coins-icon";
import { CreditCardIcon } from "@animateicons/react/lucide/credit-card-icon";
import { DumbbellIcon } from "@animateicons/react/lucide/dumbbell-icon";
import { EyeIcon } from "@animateicons/react/lucide/eye-icon";
import { GraduationCapIcon } from "@animateicons/react/lucide/graduation-cap-icon";
import { HeartPulseIcon } from "@animateicons/react/lucide/heart-pulse-icon";
import { HistoryIcon } from "@animateicons/react/lucide/history-icon";
import { HouseIcon } from "@animateicons/react/lucide/house-icon";
import { LandmarkIcon } from "@animateicons/react/lucide/landmark-icon";
import { LayoutDashboardIcon } from "@animateicons/react/lucide/layout-dashboard-icon";
import { LayoutListIcon } from "@animateicons/react/lucide/layout-list-icon";
import { MailIcon } from "@animateicons/react/lucide/mail-icon";
import { MonitorIcon } from "@animateicons/react/lucide/monitor-icon";
import { MoonIcon } from "@animateicons/react/lucide/moon-icon";
import { PaletteIcon } from "@animateicons/react/lucide/palette-icon";
import { PartyPopperIcon } from "@animateicons/react/lucide/party-popper-icon";
import { PiggyBankIcon } from "@animateicons/react/lucide/piggy-bank-icon";
import { PlaneIcon } from "@animateicons/react/lucide/plane-icon";
import { PlusIcon } from "@animateicons/react/lucide/plus-icon";
import { ReceiptIcon } from "@animateicons/react/lucide/receipt-icon";
import { RepeatIcon } from "@animateicons/react/lucide/repeat-icon";
import { ShieldCheckIcon } from "@animateicons/react/lucide/shield-check-icon";
import { ShieldIcon } from "@animateicons/react/lucide/shield-icon";
import { ShoppingBasketIcon } from "@animateicons/react/lucide/shopping-basket-icon";
import { ShoppingCartIcon } from "@animateicons/react/lucide/shopping-cart-icon";
import { SmartphoneIcon } from "@animateicons/react/lucide/smartphone-icon";
import { SparklesIcon } from "@animateicons/react/lucide/sparkles-icon";
import { StoreIcon } from "@animateicons/react/lucide/store-icon";
import { SunIcon } from "@animateicons/react/lucide/sun-icon";
import { TagIcon } from "@animateicons/react/lucide/tag-icon";
import { TargetIcon } from "@animateicons/react/lucide/target-icon";
import { TrendingUpIcon } from "@animateicons/react/lucide/trending-up-icon";
import { TriangleAlertIcon } from "@animateicons/react/lucide/triangle-alert-icon";
import { UtensilsIcon } from "@animateicons/react/lucide/utensils-icon";
import { WalletIcon } from "@animateicons/react/lucide/wallet-icon";
import { ZapIcon } from "@animateicons/react/lucide/zap-icon";

type Handle = { startAnimation: () => void; stopAnimation: () => void };
type AnimIcon = ComponentType<{ size?: number; ref?: Ref<Handle> }>;

/**
 * Icono animado por nombre de lucide (su `displayName`). Algunos iconos de
 * lucide-react se llaman distinto que en AnimateIcons: se enlazan a mano.
 */
const ICONS: Record<string, AnimIcon> = {
  ArrowDownToLine: ArrowDownToLineIcon,
  ArrowLeftRight: ArrowLeftRightIcon,
  ArrowUpDown: ArrowUpDownIcon,
  ArrowUpFromLine: ArrowUpFromLineIcon,
  BookOpenText: BookOpenTextIcon,
  Calculator: CalculatorIcon,
  CalendarDays: CalendarDaysIcon,
  Car: CarIcon,
  ChartColumnBig: ChartColumnBigIcon,
  ChartNoAxesColumn: ChartNoAxesColumnIcon,
  CircleCheck: CircleCheckIcon,
  Coins: CoinsIcon,
  CreditCard: CreditCardIcon,
  Dumbbell: DumbbellIcon,
  Eye: EyeIcon,
  GraduationCap: GraduationCapIcon,
  HeartPulse: HeartPulseIcon,
  RotateCcwClock: HistoryIcon, // «History» en lucide-react
  House: HouseIcon,
  Landmark: LandmarkIcon,
  LayoutDashboard: LayoutDashboardIcon,
  LayoutList: LayoutListIcon,
  Mail: MailIcon,
  Monitor: MonitorIcon,
  Moon: MoonIcon,
  Palette: PaletteIcon,
  PartyPopper: PartyPopperIcon,
  PiggyBank: PiggyBankIcon,
  Plane: PlaneIcon,
  Plus: PlusIcon,
  Receipt: ReceiptIcon,
  Repeat: RepeatIcon,
  Shield: ShieldIcon,
  ShieldCheck: ShieldCheckIcon,
  ShoppingBasket: ShoppingBasketIcon,
  ShoppingCart: ShoppingCartIcon,
  Smartphone: SmartphoneIcon,
  Sparkles: SparklesIcon,
  Store: StoreIcon,
  Sun: SunIcon,
  Tag: TagIcon,
  Target: TargetIcon,
  TrendingUp: TrendingUpIcon,
  TriangleExclamationPoint: TriangleAlertIcon, // «TriangleAlert» / «AlertTriangle» en lucide-react
  Utensils: UtensilsIcon,
  Wallet: WalletIcon,
  Zap: ZapIcon,
};

/** Lo que dispara la animación: el elemento interactivo o la tarjeta más cercana. */
const SCOPE = "[data-anim-scope], a, button, [role='menuitem'], li, section";

/**
 * Icono de lucide con animación de AnimateIcons. Se anima al pasar el ratón o
 * enfocar el enlace, botón, fila o tarjeta que lo contiene (no solo el icono)
 * y al tocarlo en el móvil. Si no hay versión animada, pinta `children` (el
 * icono estático). Con «reducir movimiento» del sistema, no se mueve.
 *
 * `className` da el tamaño (p. ej. `size-5`); el color es `currentColor`.
 */
export function AnimatedIcon({
  name,
  className,
  style,
  play = false,
  children,
}: {
  /** `displayName` del icono de lucide-react (Icon.displayName). */
  name: string | undefined;
  className?: string;
  style?: CSSProperties;
  /** Si pasa a true, se anima una vez (p. ej. al entrar en su sección). */
  play?: boolean;
  /** Icono estático si no hay versión animada. */
  children: ReactNode;
}) {
  const Icon = name ? ICONS[name] : undefined;
  const icon = useRef<Handle>(null);
  const box = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!Icon || !el) return;
    const scope = el.parentElement?.closest(SCOPE) ?? el;
    const start = () => icon.current?.startAnimation();
    const stop = () => icon.current?.stopAnimation();
    scope.addEventListener("mouseenter", start);
    scope.addEventListener("mouseleave", stop);
    scope.addEventListener("focusin", start);
    scope.addEventListener("focusout", stop);
    scope.addEventListener("touchstart", start, { passive: true });
    return () => {
      scope.removeEventListener("mouseenter", start);
      scope.removeEventListener("mouseleave", stop);
      scope.removeEventListener("focusin", start);
      scope.removeEventListener("focusout", stop);
      scope.removeEventListener("touchstart", start);
    };
  }, [Icon]);

  useEffect(() => {
    if (!Icon || !play) return;
    const t0 = setTimeout(() => icon.current?.startAnimation(), 150);
    const t1 = setTimeout(() => icon.current?.stopAnimation(), 1400);
    return () => (clearTimeout(t0), clearTimeout(t1));
  }, [Icon, play]);

  if (!Icon) return <>{children}</>;
  return (
    <span
      ref={box}
      aria-hidden
      style={style}
      className={cn("inline-flex shrink-0 [&_svg]:size-full [&>div]:size-full", className)}
    >
      <Icon ref={icon} />
    </span>
  );
}

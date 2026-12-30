export type UserRole = "SYSTEM_ADMIN" | "ADMIN" | "KITCHEN_STAFF" | "DELIVERY_AGENT" | "CUSTOMER";

export type NavLink = {
  label: string;
  href: string;
  matchExact: boolean;
  requiresAuth?: boolean;
  allowedRoles?: UserRole[];
};

export const MAIN_NAV_TABS: NavLink[] = [
  { label: "Menu", href: "/", matchExact: true },
  { label: "Made to order", href: "/soups", matchExact: false },
  { label: "Catering", href: "/catering", matchExact: false },
  { label: "Meal-Prep", href: "/subscriptions", matchExact: false },
  { 
    label: "Tracking", 
    href: "/orders", 
    matchExact: false, 
    requiresAuth: true,
    allowedRoles: ["CUSTOMER"],
  },
  {
    label: "Refer a friend",
    href: "/refer",
    matchExact: false,
    requiresAuth: true,
    allowedRoles: ["CUSTOMER"],
  },
];

export function getNavLinks(userRole?: string | null, isAuthenticated?: boolean) {
  return MAIN_NAV_TABS.filter((link) => {
    // Hide if link requires auth but user is not authenticated
    if (link.requiresAuth && !isAuthenticated) {
      return false;
    }
    
    // Hide if link has specific allowed roles and user doesn't match
    if (link.allowedRoles && (!userRole || !link.allowedRoles.includes(userRole as UserRole))) {
      return false;
    }

    return true;
  });
}

/**
 * Content shared by the soup and catering request forms (client components) and the SEO layer (server).
 * Plain data only, so it is safe to import from the browser.
 */

export interface SoupInfo {
  name: string;
  slug: string;
  blurb: string;
}

/** The soups we take requests for. Descriptions are what the soup is, not promises about portions or prices. */
export const SOUPS: SoupInfo[] = [
  { name: "Egusi Soup", slug: "egusi", blurb: "Ground melon seeds cooked in palm oil with leafy greens, stockfish and your choice of meat or fish." },
  { name: "Ogbono Soup", slug: "ogbono", blurb: "The smooth, drawy soup made from ground ogbono (wild mango) seeds. Best with eba, fufu or pounded yam." },
  { name: "Afang Soup", slug: "afang", blurb: "The Efik and Ibibio favourite: sliced afang leaves and waterleaf, rich with periwinkle, meat and fish." },
  { name: "Oha Soup", slug: "oha", blurb: "The Igbo classic: tender oha leaves in a cocoyam-thickened soup with meat and stockfish." },
  { name: "Vegetable Soup", slug: "vegetable", blurb: "Ugu (pumpkin leaves) and waterleaf in palm oil, cooked with your choice of meat, fish and ponmo." },
];

export const SOUP_STEPS = [
  "You tell us the soup you want and how many people it's for.",
  "We send you a costed market list on WhatsApp, with our service charge already included.",
  "You confirm and pay for the list.",
  "We buy the ingredients fresh from the market.",
  "We cook it the way you like: at your home, or at our kitchen and delivered to you.",
];

export const EVENT_TYPES = ["Wedding", "Birthday", "Office lunch", "Corporate event", "Wake or memorial", "Family gathering", "Other"] as const;

/**
 * Content shared by the soup and catering request forms (client components) and the SEO layer (server).
 * Plain data only, so it is safe to import from the browser.
 */

export interface SoupInfo {
  name: string;
  slug: string;
  blurb: string;
}

export type DishGroupId = "soup" | "stew" | "chicken";

export interface MadeToOrderDish extends SoupInfo {
  group: DishGroupId;
}

/** How the made-to-order page and form group what we cook. Add a group here and it appears on both. */
export const DISH_GROUPS: { id: DishGroupId; title: string; sub: string }[] = [
  { id: "soup", title: "Soups", sub: "Pots of Nigerian soup, fresh from the market." },
  { id: "stew", title: "Stews", sub: "Rich stews to go with rice, yam, beans and plantain." },
  { id: "chicken", title: "Chicken", sub: "Chicken in stew, or fried or grilled, by the tray or the pot." },
];

/** The soups we take requests for. Descriptions are what the soup is, not promises about portions or prices. */
export const SOUPS: SoupInfo[] = [
  { name: "Egusi Soup", slug: "egusi", blurb: "Ground melon seeds cooked in palm oil with leafy greens, stockfish and your choice of meat or fish." },
  { name: "Ogbono Soup", slug: "ogbono", blurb: "The smooth, drawy soup made from ground ogbono (wild mango) seeds. Best with eba, fufu or pounded yam." },
  { name: "Afang Soup", slug: "afang", blurb: "The Efik and Ibibio favourite: sliced afang leaves and waterleaf, rich with periwinkle, meat and fish." },
  { name: "Oha Soup", slug: "oha", blurb: "The Igbo classic: tender oha leaves in a cocoyam-thickened soup with meat and stockfish." },
  { name: "Vegetable Soup", slug: "vegetable", blurb: "Ugu (pumpkin leaves) and waterleaf in palm oil, cooked with your choice of meat, fish and ponmo." },
];

/** The stews and chicken dishes we take requests for. Same rule: what the dish is, nothing promised about portions or prices. */
export const STEWS_AND_CHICKEN: MadeToOrderDish[] = [
  { name: "Tomato Stew", slug: "tomato-stew", group: "stew", blurb: "The everyday Nigerian stew: tomatoes, peppers and onions fried down in oil until rich, cooked with your choice of meat or fish." },
  { name: "Ofada Stew", slug: "ofada-stew", group: "stew", blurb: "The spicy green-pepper stew (ayamase) made with palm oil and assorted meats, the classic partner for ofada rice." },
  { name: "Stew & Chicken", slug: "stew-and-chicken", group: "chicken", blurb: "Chicken cooked in rich tomato stew, ready for rice, yam or plantain. Tell us how many pieces." },
  { name: "Chicken (fried or grilled)", slug: "chicken", group: "chicken", blurb: "Chicken done the way you like it, in a tray or a pot for the family or the party. Tell us the quantity." },
];

/** Everything on the made-to-order page and form: soups first, then stews and chicken. */
export const MADE_TO_ORDER: MadeToOrderDish[] = [...SOUPS.map((s) => ({ ...s, group: "soup" as const })), ...STEWS_AND_CHICKEN];

export const MADE_TO_ORDER_STEPS = [
  "You tell us the dish you want and how many people it's for.",
  "We send you a costed market list on WhatsApp, with our service charge already included.",
  "You confirm and pay for the list.",
  "We buy the ingredients fresh from the market.",
  "We cook it the way you like: at your home, or at our kitchen and delivered to you.",
];

export const EVENT_TYPES = ["Wedding", "Birthday", "Office lunch", "Corporate event", "Wake or memorial", "Family gathering", "Other"] as const;

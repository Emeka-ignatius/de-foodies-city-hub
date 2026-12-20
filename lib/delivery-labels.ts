/** Who the customer chose to deliver, in words. */
export function courierLabelFor(courier: string | null | undefined): string | null {
  if (courier === "chowdeck") return "Chowdeck";
  if (courier === "own") return "Our rider";
  return null;
}

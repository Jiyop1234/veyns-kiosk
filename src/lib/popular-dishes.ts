// Browser helper for GET /api/popular-dishes (Step 19, B4).
// Returns the most-ordered dishes (completed orders only, totals only). Open to everyone, so no login token is needed.
// It never throws: if the server is unreachable or answers with an error, it returns an empty list, so the menu page
// simply hides the Popular dishes row instead of showing an error for a nice-to-have section.

export interface PopularDish {
  id: string;     // menu item id
  name: string;
  bowls: number;  // bowls ordered in the period
  orders: number; // number of orders that included it
}

export async function fetchPopularDishes(days = 90, limit = 8): Promise<PopularDish[]> {
  try {
    const res = await fetch(`/api/popular-dishes?days=${encodeURIComponent(days)}&limit=${encodeURIComponent(limit)}`);
    if (!res.ok) return [];
    const json: any = await res.json();
    if (!json?.ok || !Array.isArray(json.dishes)) return [];
    return json.dishes
      .filter((d: any) => d && typeof d.id === 'string' && typeof d.name === 'string')
      .map((d: any) => ({
        id: d.id,
        name: d.name,
        bowls: Number(d.bowls) || 0,
        orders: Number(d.orders) || 0,
      }));
  } catch {
    return [];
  }
}

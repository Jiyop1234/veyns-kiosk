// Browser helper for GET /api/popular-dishes (Step 19, B4; B4a adds fetchRatedDishes).
// fetchPopularDishes: the most-ordered dishes (completed orders only, totals only). Not used by a screen at the moment.
// fetchRatedDishes: the dishes rated 4 stars and above by published reviews (the Home page "Popular dishes" section).
// Both are open to everyone, so no login token is needed.
// Neither one throws: if the server is unreachable or answers with an error, they return an empty list, so the page
// simply hides the Popular dishes section instead of showing an error for a nice-to-have section.

export interface PopularDish {
  id: string;     // menu item id
  name: string;
  bowls: number;  // bowls ordered in the period
  orders: number; // number of orders that included it
}

export interface RatedDish {
  id: string;      // menu item id
  name: string;
  average: number; // average stars of the published reviews, 0 to 5
  reviews: number; // number of published reviews that include it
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

export async function fetchRatedDishes(limit = 4): Promise<RatedDish[]> {
  try {
    const res = await fetch(`/api/popular-dishes?mode=rated&limit=${encodeURIComponent(limit)}`);
    if (!res.ok) return [];
    const json: any = await res.json();
    if (!json?.ok || !Array.isArray(json.dishes)) return [];
    return json.dishes
      .filter((d: any) => d && typeof d.id === 'string' && typeof d.name === 'string' && Number.isFinite(Number(d.average)))
      .map((d: any) => ({
        id: d.id,
        name: d.name,
        average: Number(d.average),
        reviews: Number(d.reviews) || 0,
      }));
  } catch {
    return [];
  }
}

// The list of every route the gateway serves. A route that is not listed here does not exist.
// Step 4C moves the three old api/ functions in here, one at a time.
import { getServiceClient } from '../db/client.js';
import type { RouteDef } from '../gateway/types.js';
import { adminCreateCustomerRoute } from './adminCreateCustomer.js';
import { adminInventoryRoutes } from './adminInventory.js';
import { adminLedgerRoutes } from './adminLedger.js';
import { adminPromoRoutes } from './adminPromo.js';
import { adminUsersRoutes } from './adminUsers.js';
import { adminMenuRoutes } from './adminMenu.js';
import { adminMenuPhotoRoutes } from './adminMenuPhoto.js';
import { adminFeedbackRoutes } from './adminFeedback.js';
import { adminSlotCapacityRoutes } from './adminSlotCapacity.js';
import { deleteMyAccountRoute } from './deleteMyAccount.js';
import { favoriteRoute } from './favorites.js';
import { feedbackRoute } from './feedback.js';
import { healthRoutes } from './health.js';
import { claimLoyaltyRewardRoute, claimPlatinumDiscountRoute } from './loyaltyClaims.js';
import { myOrdersRoute } from './myOrders.js';
import { myProfileRoute } from './myProfile.js';
import { orderGeocodeRoute } from './orderGeocode.js';
import { placeOrderRoute } from './placeOrder.js';
import { popularDishesRoute } from './popularDishes.js';
import { topRatedDishesRoute } from './topRatedDishes.js';

export const routes: RouteDef[] = [
  ...healthRoutes,
  adminCreateCustomerRoute(getServiceClient), // 4C-1
  orderGeocodeRoute(getServiceClient),        // 4C-3
  myProfileRoute(getServiceClient),           // 5D
  placeOrderRoute(getServiceClient),          // 5E-2
  myOrdersRoute(getServiceClient),            // 5E-3
  feedbackRoute(getServiceClient),            // 5F-2
  deleteMyAccountRoute(getServiceClient),     // 30C
  claimLoyaltyRewardRoute(getServiceClient),  // 5G-3
  claimPlatinumDiscountRoute(getServiceClient), // 5G-3
  popularDishesRoute(getServiceClient),       // 19-B3a
  topRatedDishesRoute(getServiceClient),      // 19-B4a
  favoriteRoute(getServiceClient),            // 19-B3b
  ...adminLedgerRoutes(getServiceClient),     // 6B-3
  ...adminInventoryRoutes(getServiceClient),  // 6C-2
  ...adminSlotCapacityRoutes(getServiceClient), // 6D-2
  ...adminPromoRoutes(getServiceClient),      // 6E-2
  ...adminUsersRoutes(getServiceClient),      // 6G-2
  ...adminMenuRoutes(getServiceClient),       // 6H-2
  ...adminMenuPhotoRoutes(getServiceClient),  // 6H-S
  ...adminFeedbackRoutes(getServiceClient),   // 6J
];

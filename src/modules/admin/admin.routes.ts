import { Router } from "express";
import { requireAuth } from "../../common/require-auth.js";
import { requireRole } from "../../common/require-role.js";
import { Role } from "../../generated/prisma/enums.js";
import { getBookingsOfDay, getOrders } from "./admin.controller.js";

export const adminRouter = Router();

// On the whole router, so every admin endpoint added here is protected by default.
adminRouter.use(requireAuth, requireRole(Role.Admin));

adminRouter.get("/bookings", getBookingsOfDay);
adminRouter.get("/orders", getOrders);

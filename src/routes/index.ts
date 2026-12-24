import { Router } from "express";
import { productsRouter } from "../modules/products/products.routes.js";
import { ordersRouter } from "../modules/orders/orders.routes.js";
import { bookingsRouter } from "../modules/bookings/bookings.routes.js";
import { authRouter } from "../modules/auth/auth.routes.js";
import { adminRouter } from "../modules/admin/admin.routes.js";
import { usersRouter } from "../modules/users/users.routes.js";

export const mainRouter = Router();

mainRouter.use("/products", productsRouter);
mainRouter.use("/orders", ordersRouter);
mainRouter.use("/bookings", bookingsRouter);
mainRouter.use("/auth", authRouter);
mainRouter.use("/admin", adminRouter);
mainRouter.use("/users", usersRouter);

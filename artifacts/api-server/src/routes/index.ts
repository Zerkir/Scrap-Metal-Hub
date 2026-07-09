import { Router, type IRouter } from "express";
import healthRouter from "./health";
import usersRouter from "./users";
import listingsRouter from "./listings";
import demandsRouter from "./demands";
import allocationsRouter from "./allocations";
import adminRouter from "./admin";
import adminAuthRouter from "./admin-auth";
import pricesRouter from "./prices";
import priceAdminRouter from "./price-admin";
import marketRouter from "./market";

const router: IRouter = Router();

router.use(healthRouter);
router.use(usersRouter);
router.use(listingsRouter);
router.use(demandsRouter);
router.use(allocationsRouter);
router.use(adminAuthRouter);
router.use(adminRouter);
router.use(pricesRouter);
router.use(priceAdminRouter);
router.use(marketRouter);

export default router;

import { Router, type IRouter } from "express";
import healthRouter from "./health";
import exercisesRouter from "./exercises";
import programsRouter from "./programs";
import workoutsRouter from "./workouts";
import nutritionRouter from "./nutrition";
import bodyMetricsRouter from "./body-metrics";
import dashboardRouter from "./dashboard";
import profileRouter from "./profile";
import authRouter from "./auth";
import adminRouter from "./admin";
import { requireAppAccess } from "../middlewares/access";
import bodyPhotosRouter from "./body-photos";
import publicStorageRouter from "./storage-public";
import dataPortabilityRouter from "./data-portability";
import gymProfilesRouter from "./gym-profiles";

const router: IRouter = Router();

router.use(healthRouter);
router.use(publicStorageRouter);
router.use(authRouter);
router.use(requireAppAccess);
router.use(adminRouter);
router.use(bodyPhotosRouter);
router.use(dashboardRouter);
router.use(exercisesRouter);
router.use(programsRouter);
router.use(workoutsRouter);
router.use(nutritionRouter);
router.use(bodyMetricsRouter);
router.use(profileRouter);
router.use(dataPortabilityRouter);
router.use(gymProfilesRouter);

export default router;

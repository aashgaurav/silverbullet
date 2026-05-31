import { Router, type IRouter } from "express";
import healthRouter from "./health";
import exercisesRouter from "./exercises";
import programsRouter from "./programs";
import workoutsRouter from "./workouts";
import nutritionRouter from "./nutrition";
import bodyMetricsRouter from "./body-metrics";
import dashboardRouter from "./dashboard";
import profileRouter from "./profile";

const router: IRouter = Router();

router.use(healthRouter);
router.use(dashboardRouter);
router.use(exercisesRouter);
router.use(programsRouter);
router.use(workoutsRouter);
router.use(nutritionRouter);
router.use(bodyMetricsRouter);
router.use(profileRouter);

export default router;

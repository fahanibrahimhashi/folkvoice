import { Router, type IRouter } from "express";
import healthRouter from "./health";
import voiceRouter from "./voice";
import authRouter from "./auth";
import storytellerRouter from "./storyteller";
import videoRouter from "./video";
import mediaRouter from "./media";
import storyRouter from "./story";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(voiceRouter);
router.use(storytellerRouter);
router.use(videoRouter);
router.use(mediaRouter);
router.use(storyRouter);

export default router;

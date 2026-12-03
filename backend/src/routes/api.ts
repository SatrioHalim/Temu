import express from "express";
import authController from "../controller/auth.controller";
import authMiddleware from "../middlewares/auth.middleware";

const router = express.Router();

router.post("/auth/register", authController.register);
router.post("/auth/login", authController.login);
router.get("/auth/me", authMiddleware, authController.me);
router.post("/auth/activation", authController.activation);
// kirim ulang email aktivasi
router.post("/auth/resend-activation", authController.resendActivation);

export default router;

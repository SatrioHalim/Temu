import { Request, Response } from "express";
import * as Yup from "yup";
import UserModel, { sendActivationEmail } from "../models/user.model";
import { encrypt } from "../utils/encryption";
import { generateToken } from "../utils/jwt";
import { IReqUser } from "../middlewares/auth.middleware";

type TRegister = {
  fullname: string;
  username: string;
  email: string;
  password: string;
  confirmPassword: string;
};

type TLogin = {
  identifier: string;
  password: string;
};

// jeda minimal antar kirim ulang email aktivasi (60 detik)
const RESEND_COOLDOWN_MS = 60 * 1000;

const registerValidateSchema = Yup.object({
  fullname: Yup.string().required("Fullname is required"),
  username: Yup.string().required("Username is required"),
  email: Yup.string()
    .email("Invalid email format")
    .required("Email is required"),
  password: Yup.string()
    .min(6, "Password must be at least 6 characters")
    .required("Password is required")
    .test(
      "at-least-one-uppercase-letter",
      "Contains at least one uppercase letter",
      (value) => {
        if (!value) return false;
        const regex = /^(?=.*[A-Z])/;
        return regex.test(value);
      },
    )
    .test(
      "at-least-one-number-letter",
      "Contains at least one number",
      (value) => {
        if (!value) return false;
        const regex = /^(?=.*\d)/;
        return regex.test(value);
      },
    ),
  confirmPassword: Yup.string()
    .oneOf([Yup.ref("password"), ""], "Passwords must match")
    .required("Confirm Password is required"),
});

export default {
  register: async (req: Request, res: Response) => {
    /**
     * #swagger.requestBody = {
      required: true,
      schema: {$ref: "#/components/schemas/RegisterRequest"}
     }
     #swagger.tags = ["Auth"] 
     */
    const { fullname, username, email, password, confirmPassword } =
      req.body as unknown as TRegister;

    try {
      await registerValidateSchema.validate({
        fullname,
        username,
        email,
        password,
        confirmPassword,
      });

      const result = await UserModel.create({
        fullname,
        username,
        email,
        password,
      });

      res.status(200).json({
        message: "Successfully registered",
        data: result,
      });
    } catch (error) {
      const err = error as unknown as Error;
      res.status(400).json({
        message: err.message,
        data: null,
      });
    }
  },
  login: async (req: Request, res: Response) => {
    /**
     #swagger.requestBody = {
      required: true,
      schema: {$ref: "#/components/schemas/LoginRequest"}
     }
      #swagger.tags = ["Auth"]
     */
    try {
      // ambil data user based by identifier -> email or username
      const { identifier, password } = req.body as unknown as TLogin;
      const userByIdentifier = await UserModel.findOne({
        $or: [
          {
            email: identifier,
          },
          {
            username: identifier,
          },
        ],
        isActive: true,
      });

      if (!userByIdentifier) {
        return res.status(403).json({
          message: "User not found",
          data: null,
        });
      }

      // validasi password
      const validatePassword: boolean =
        encrypt(password) === userByIdentifier.password;

      if (!validatePassword) {
        return res.status(403).json({
          message: "Invalid password",
          data: null,
        });
      }

      const token = generateToken({
        id: userByIdentifier._id,
        role: userByIdentifier.role,
      });

      console.log("User logged in:", userByIdentifier.username);

      return res.status(200).json({
        message: "Login successful",
        data: token,
      });
    } catch (error) {
      const err = error as unknown as Error;
      res.status(400).json({
        message: err.message,
        data: null,
      });
    }
  },
  me: async (req: IReqUser, res: Response) => {
    /**
     #swagger.security = [{
      "bearerAuth": []
     }]
      #swagger.tags = ["Auth"]
     */
    try {
      const user = req.user;
      const result = await UserModel.findById(user?.id);

      res.status(200).json({
        message: "Success get user profile",
        data: result,
      });
    } catch (error) {
      const err = error as unknown as Error;
      res.status(400).json({
        message: err.message,
        data: null,
      });
    }
  },
  activation: async (req: Request, res: Response) => {
    /**
     #swagger.tags = ["Auth"]
     #swagger.requestBody = {
     required: true,
     schema: {$ref: '#/components/schemas/ActivationRequest'} 
     }
     */
    try {
      const { code } = req.body as { code: string };

      // tanpa ini, code undefined bisa bikin filter kosong dan user lain ikut aktif
      if (typeof code !== "string" || !code) {
        return res.status(400).json({
          message: "Activation code is required",
          data: null,
        });
      }

      const user = await UserModel.findOneAndUpdate(
        {
          activationCode: code,
        },
        {
          isActive: true,
        },
        {
          new: true,
        },
      );

      // null artinya tidak ada user dengan kode tersebut
      if (!user) {
        return res.status(400).json({
          message: "Invalid activation code",
          data: null,
        });
      }

      res.status(200).json({
        message: "Account activated successfully",
        data: user,
      });
    } catch (error) {
      const err = error as unknown as Error;
      res.status(400).json({
        message: err.message,
        data: null,
      });
    }
  },
  resendActivation: async (req: Request, res: Response) => {
    /**
     #swagger.tags = ["Auth"]
     #swagger.requestBody = {
     required: true,
     schema: {$ref: '#/components/schemas/ResendActivationRequest'}
     }
     */
    try {
      const { email } = req.body as { email: string };

      if (typeof email !== "string" || !email) {
        return res.status(400).json({
          message: "Email is required",
          data: null,
        });
      }

      // cari user yang belum aktif dan sudah lewat jeda, sekaligus catat waktu kirim
      // cek + update dalam satu query supaya request bersamaan tidak kirim email dobel
      const user = await UserModel.findOneAndUpdate(
        {
          email,
          isActive: false,
          $or: [
            // null mencakup user lama yang belum punya field ini
            { activationEmailSentAt: null },
            {
              activationEmailSentAt: {
                $lte: new Date(Date.now() - RESEND_COOLDOWN_MS),
              },
            },
          ],
        },
        { activationEmailSentAt: new Date() },
        { new: true },
      );

      // sengaja tanpa await, supaya lama response tidak membocorkan email terdaftar
      if (user) {
        sendActivationEmail(user).catch((error) =>
          console.error("Error resending email:", error),
        );
      }

      // response selalu sama, email terdaftar atau tidak
      res.status(200).json({
        message:
          "If the account exists and is not active, an activation email will be sent. Please wait 60 seconds before retrying",
        data: null,
      });
    } catch (error) {
      const err = error as unknown as Error;
      res.status(400).json({
        message: err.message,
        data: null,
      });
    }
  },
};

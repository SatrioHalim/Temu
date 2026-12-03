import mongoose from "mongoose";
import { encrypt } from "../utils/encryption";
import { renderMailHTML, sendMail } from "../utils/mail/mail";

export interface User {
  fullname: string;
  username: string;
  email: string;
  password: string;
  role: string;
  profilePicture: string;
  isActive: boolean;
  activationCode: string;
  activationEmailSentAt?: Date;
  createdAt?: string;
}

const Schema = mongoose.Schema;

const UserSchema = new Schema<User>(
  {
    fullname: {
      type: Schema.Types.String,
      required: true,
    },
    username: {
      type: Schema.Types.String,
      required: true,
      unique: true,
    },
    email: {
      type: Schema.Types.String,
      required: true,
      unique: true,
    },
    password: {
      type: Schema.Types.String,
      required: true,
    },
    role: {
      type: Schema.Types.String,
      enum: ["admin", "user"],
      default: "user",
    },
    profilePicture: {
      type: Schema.Types.String,
      default: "user.jpg",
    },
    isActive: {
      type: Schema.Types.Boolean,
      default: false,
    },
    activationCode: {
      type: Schema.Types.String,
    },
    // waktu terakhir email aktivasi diminta, untuk jeda resend
    activationEmailSentAt: {
      type: Schema.Types.Date,
    },
  },
  {
    timestamps: true,
  },
);

UserSchema.pre("save", function (next) {
  // hash hanya kalau password berubah, biar hash lama tidak di-hash lagi
  if (this.isModified("password")) this.password = encrypt(this.password);

  // kode aktivasi cukup dibuat sekali, saat user baru daftar
  if (this.isNew) {
    this.activationCode = encrypt(this.id);
    this.activationEmailSentAt = new Date();
  }

  // di post("save") isNew sudah false, jadi dititip dulu di $locals
  this.$locals.wasNew = this.isNew;
  next();
});

// dipakai saat register dan resend activation
export const sendActivationEmail = async (user: User) => {
  console.log("Send email to user:", user.email);

  const contentMail = await renderMailHTML("registration-success.ejs", {
    username: user.username,
    fullName: user.fullname,
    email: user.email,
    createdAt: user.createdAt,
    activationLink: `${process.env.CLIENT_HOST}/auth/activation?code=${user.activationCode}`,
  });

  await sendMail({
    from: process.env.EMAIL_SENDER_BREVO || "",
    to: user.email,
    subject: "Aktivasi Akun Anda di Temu",
    html: contentMail,
  });
};

UserSchema.post("save", async function (doc, next) {
  // update user lama (misal edit profil) tidak perlu kirim email aktivasi
  if (!doc.$locals.wasNew) return next();

  try {
    await sendActivationEmail(doc);
  } catch (error) {
    // register tetap sukses, user bisa minta kirim ulang lewat resend-activation
    console.error("Error sending email:", error);
  } finally {
    next();
  }
});

UserSchema.methods.toJSON = function () {
  const user = this.toObject();
  // data krendetial jangan sampai ikut ke response API
  delete user.password;
  delete user.activationCode;
  delete user.activationEmailSentAt;
  return user;
};

const UserModel = mongoose.model("User", UserSchema);

export default UserModel;
